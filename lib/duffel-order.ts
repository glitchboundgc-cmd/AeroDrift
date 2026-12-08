import { duffelHeaders } from "./duffel";
import { ensureAccountUser, getAccountSession } from "./account-session";
import { prisma } from "./prisma";
import { deliverTicketEmail, ticketDataFromDraft } from "./ticket-delivery";
import { validateDuffelOrderDraft } from "./duffel-order-validation";
import { flightClock, flightDate, scheduleFromProvider, type FlightSchedule } from "./flight-times";

export type DuffelOrderPassenger = {
  id?: string;
  title: "mr" | "ms";
  given_name: string;
  family_name: string;
  gender: "m" | "f";
  born_on: string;
  email: string;
  phone_number: string;
  identity_document?: {
    type?: string;
    number?: string;
    expires_on?: string;
    issuing_country_code?: string;
  };
};

export type DuffelOrderDraft = {
  offerId: string;
  passengers: DuffelOrderPassenger[];
  amount: number;
  currency?: string;
  departureDate?: string;
  flight?: {
    airline?: string;
    route?: string;
    departure?: string;
    arrival?: string;
    departureAt?: string;
    arrivalAt?: string;
    destinationCountry?: string;
  };
  requirements?: unknown;
  billingAddress?: unknown;
  services?: Array<{ id: string; quantity?: number }>;
  ancillarySnapshot?: unknown;
  paymentProvider?: string;
  paymentReference?: string;
  paymentStatus?: string;
  /** Set server-side for Stripe so webhook completions can still save the booking. */
  ownerEmail?: string;
};

export type DuffelOrderResult =
  | {
      ok: true;
      data: Record<string, unknown>;
      documents: unknown[];
      orderId: string;
      bookingReference: string;
      schedule: FlightSchedule | null;
    }
  | { ok: false; status: number; error: string; uncertain?: boolean };

const safeJson = (value: unknown) => {
  if (!value || typeof value !== "object") return null;
  try {
    const json = JSON.stringify(value);
    return json.length <= 8000 ? json : null;
  } catch {
    return null;
  }
};

const withoutPassportNumber = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutPassportNumber);
  if (!value || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !["passportNumber", "passportExpiry", "passportIssuingCountry"].includes(key)),
  );
};

export async function createDuffelOrder(
  draft: DuffelOrderDraft,
  token: string,
): Promise<DuffelOrderResult> {
  const validationError = validateDuffelOrderDraft(draft);
  if (validationError) return { ok: false, status: 400, error: validationError };

  const currency = draft.currency || "USD";
  const services = (Array.isArray(draft.services) ? draft.services : []).map((service) => ({
    id: service.id,
    quantity: Math.max(1, Math.min(12, service.quantity ?? 1)),
  }));

  let offerPassengerIds: string[];
  let refreshedSchedule: FlightSchedule | null = null;
  try {
    const offerResponse = await fetch(`https://api.duffel.com/air/offers/${encodeURIComponent(draft.offerId)}`, {
      headers: duffelHeaders(token),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!offerResponse.ok) {
      return { ok: false, status: 409, error: "The flight offer could not be refreshed. Search again before booking." };
    }
    const offerData = await offerResponse.json();
    refreshedSchedule = scheduleFromProvider(offerData.data);
    const passengers = offerData.data?.passengers;
    if (
      !Array.isArray(passengers)
      || passengers.length !== draft.passengers.length
      || passengers.some((passenger: { id?: unknown }) => typeof passenger?.id !== "string" || !passenger.id)
    ) {
      return { ok: false, status: 409, error: "The flight offer no longer matches the traveler list. Search again before booking." };
    }
    offerPassengerIds = passengers.map((passenger: { id: string }) => passenger.id);
  } catch (error) {
    console.error("[duffel] Offer could not be refreshed before order creation.", error);
    return { ok: false, status: 409, error: "The flight offer could not be refreshed. Search again before booking." };
  }

  const duffelPassengers = draft.passengers.map((traveler, index) => ({
    id: offerPassengerIds[index],
    title: traveler.title,
    given_name: traveler.given_name,
    family_name: traveler.family_name,
    gender: traveler.gender,
    born_on: traveler.born_on,
    email: traveler.email,
    phone_number: traveler.phone_number,
    ...(traveler.identity_document
      ? {
          identity_documents: [{
            type: "passport",
            unique_identifier: (traveler.identity_document.number || "").toUpperCase(),
            expires_on: traveler.identity_document.expires_on,
            issuing_country_code: (traveler.identity_document.issuing_country_code || "").toUpperCase(),
          }],
        }
      : {}),
  }));

  let response: Response;
  let data: {
    data?: Record<string, unknown> & {
      id?: unknown;
      booking_reference?: unknown;
      documents?: unknown[];
    };
    errors?: Array<{ message?: string }>;
    message?: string;
  };
  try {
    response = await fetch("https://api.duffel.com/air/orders", {
      method: "POST",
      headers: duffelHeaders(token),
      body: JSON.stringify({
        data: {
          selected_offers: [draft.offerId],
          passengers: duffelPassengers,
          ...(services.length > 0 ? { services } : {}),
          payments: [{ type: "balance", amount: draft.amount.toFixed(2), currency }],
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    data = await response.json();
  } catch (error) {
    const message = "Duffel may have received the booking request, but its response could not be confirmed. The payment is kept pending to prevent a duplicate booking. Contact support before trying again.";
    console.error("[duffel] Order submission result is uncertain.", error);
    return { ok: false, status: 202, error: message, uncertain: true };
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    const message = "Duffel's order response could not be read. The payment is kept pending to prevent a duplicate booking. Contact support before trying again.";
    console.error("[duffel] Order response was not a JSON object.", { offerId: draft.offerId });
    return { ok: false, status: 202, error: message, uncertain: true };
  }

  if (!response.ok) {
    const providerMessage = data.errors?.[0]?.message || data.message || "Duffel could not create the booking.";
    if (response.status >= 500) {
      const message = `Duffel returned an uncertain order result: ${providerMessage} The payment is kept pending to prevent a duplicate booking. Contact support before trying again.`;
      console.error("[duffel] Provider returned an uncertain order result.", { status: response.status, offerId: draft.offerId });
      return { ok: false, status: 202, error: message, uncertain: true };
    }
    return { ok: false, status: 502, error: `Duffel: ${providerMessage}` };
  }

  if (!data.data || typeof data.data !== "object" || Array.isArray(data.data)) {
    const message = "Duffel accepted the request without returning an order reference. The payment is kept pending to prevent a duplicate booking. Contact support before trying again.";
    console.error("[duffel] Order response did not include an order reference.", { offerId: draft.offerId });
    return { ok: false, status: 202, error: message, uncertain: true };
  }

  const orderId = typeof data.data?.id === "string" ? data.data.id : "";
  if (!orderId) {
    const message = "Duffel accepted the request without returning an order reference. The payment is kept pending to prevent a duplicate booking. Contact support before trying again.";
    console.error("[duffel] Order response did not include an order ID.", { offerId: draft.offerId });
    return { ok: false, status: 202, error: message, uncertain: true };
  }

  let documents: unknown[] = Array.isArray(data.data?.documents) ? data.data.documents : [];
  try {
    const documentsResponse = await fetch(`https://api.duffel.com/air/orders/${encodeURIComponent(orderId)}/documents`, {
      headers: duffelHeaders(token),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (documentsResponse.ok) {
      const documentsData = await documentsResponse.json();
      if (Array.isArray(documentsData.data)) documents = documentsData.data;
    }
  } catch (error) {
    console.error("[duffel] Documents could not be fetched for the confirmed order.", error);
  }

  const bookingReference = typeof data.data?.booking_reference === "string"
    ? data.data.booking_reference
    : orderId;
  const confirmedSchedule = scheduleFromProvider(data.data) || refreshedSchedule;
  const confirmedDepartureDate = flightDate(confirmedSchedule?.departureAt) || draft.departureDate || null;
  const confirmedDepartureTime = flightClock(confirmedSchedule?.departureAt) || draft.flight?.departure || null;
  const confirmedArrivalTime = flightClock(confirmedSchedule?.arrivalAt) || draft.flight?.arrival || null;

  // A storage failure must never turn a successful airline order into a failed request.
  try {
    const ownerEmail = typeof draft.ownerEmail === "string" ? draft.ownerEmail.trim().toLowerCase() : "";
    const session = ownerEmail ? null : await getAccountSession();

    if (orderId) {
      const user = ownerEmail
        ? await prisma.user.findUnique({ where: { email: ownerEmail } })
        : session ? await ensureAccountUser(session) : null;

      if (user) {
        const passengerName = draft.passengers
        .map((passenger) => `${passenger.given_name} ${passenger.family_name}`.trim())
        .filter(Boolean)
        .join(", ")
        .slice(0, 240);
      const record = {
        bookingReference,
        airline: typeof draft.flight?.airline === "string" ? draft.flight.airline : null,
        route: typeof draft.flight?.route === "string" ? draft.flight.route : null,
        departureDate: typeof confirmedDepartureDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(confirmedDepartureDate)
          ? confirmedDepartureDate
          : null,
        departureTime: confirmedDepartureTime,
        arrivalTime: confirmedArrivalTime,
        departureAt: confirmedSchedule?.departureAt || null,
        arrivalAt: confirmedSchedule?.arrivalAt || null,
        departureTimezone: confirmedSchedule?.departureTimezone || null,
        passengerName: passengerName || null,
        passengersJson: safeJson(draft.passengers.map((passenger) => ({
          title: passenger.title,
          given_name: passenger.given_name,
          family_name: passenger.family_name,
          email: passenger.email.trim().toLowerCase(),
        }))),
        amount: Number(draft.amount.toFixed(2)),
        currency,
        documentsJson: JSON.stringify(documents),
        requirementsJson: safeJson(withoutPassportNumber(draft.requirements)),
        billingAddressJson: null,
        servicesJson: safeJson(draft.ancillarySnapshot),
        paymentProvider: typeof draft.paymentProvider === "string" ? draft.paymentProvider.slice(0, 40) : null,
        paymentReference: typeof draft.paymentReference === "string" ? draft.paymentReference.slice(0, 120) : null,
        paymentStatus: typeof draft.paymentStatus === "string" ? draft.paymentStatus.slice(0, 40) : null,
      };

        await prisma.booking.upsert({
          where: { orderId },
          update: record,
          create: { ...record, orderId, userId: user.id },
        });
      }
    }
  } catch (storageError) {
    console.error("[duffel] Booking was created but could not be saved locally.", storageError);
  }

  // Email delivery is best-effort. The airline order must remain successful if email is down.
  if (orderId) {
    try {
      const ticket = ticketDataFromDraft({
        ...draft,
        departureDate: confirmedDepartureDate || undefined,
        flight: {
          ...draft.flight,
          departure: confirmedDepartureTime || undefined,
          arrival: confirmedArrivalTime || undefined,
          departureAt: confirmedSchedule?.departureAt,
          arrivalAt: confirmedSchedule?.arrivalAt,
        },
      }, orderId, bookingReference);
      await deliverTicketEmail(ticket);
    } catch (ticketError) {
      console.error("[duffel] Ticket email could not be sent.", ticketError);
    }
  }

  return {
    ok: true,
    data: data.data || {},
    documents,
    orderId,
    bookingReference,
    schedule: confirmedSchedule,
  };
}
