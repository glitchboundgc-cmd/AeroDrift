import type { Booking } from "@prisma/client";
import { toBookingView } from "./bookings";
import { sendTicketEmail, type EmailProvider } from "./email";
import { buildTicketPdf } from "./ticket-pdf";
import type { TicketBag, TicketPassenger, TicketPdfData, TicketSeat } from "./ticket-types";
import { getTicketExpiryDate } from "./ticket-validity";

type TicketDraft = {
  passengers: Array<{
    title?: string;
    given_name: string;
    family_name: string;
    email: string;
  }>;
  flight?: {
    airline?: string;
    route?: string;
    departure?: string;
    arrival?: string;
    departureAt?: string;
    arrivalAt?: string;
  };
  departureDate?: string;
  amount?: number;
  currency?: string;
  paymentProvider?: string;
  ancillarySnapshot?: unknown;
};

export type TicketDeliveryFailure = {
  email: string;
  error: string;
};

export type TicketDeliveryResult = {
  delivered: boolean;
  provider: EmailProvider | null;
  recipientCount: number;
  deliveredCount: number;
  failedCount: number;
  failures: TicketDeliveryFailure[];
  error?: string;
};

const formatDate = (value?: string) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
};

function readSeats(value: unknown): TicketSeat[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const seats = (value as { seats?: unknown }).seats;
  if (!Array.isArray(seats)) return [];

  return seats
    .filter((seat): seat is Record<string, unknown> => Boolean(seat) && typeof seat === "object")
    .filter((seat) => typeof seat.designator === "string" && seat.designator.trim().length > 0)
    .map((seat) => ({
      designator: String(seat.designator),
      ...(typeof seat.passengerIndex === "number" ? { passengerIndex: seat.passengerIndex } : {}),
    }));
}

function readBags(value: unknown): TicketBag[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const bags = (value as { bags?: unknown }).bags;
  if (!Array.isArray(bags)) return [];

  return bags
    .filter((bag): bag is Record<string, unknown> => Boolean(bag) && typeof bag === "object")
    .filter((bag) => typeof bag.name === "string" && bag.name.trim().length > 0)
    .map((bag) => ({
      name: String(bag.name),
      ...(typeof bag.quantity === "number" ? { quantity: bag.quantity } : {}),
    }));
}

export function ticketDataFromDraft(
  draft: TicketDraft,
  orderId: string,
  bookingReference: string,
): TicketPdfData {
  return {
    bookingReference,
    orderId,
    airline: draft.flight?.airline,
    route: draft.flight?.route,
    departureDate: draft.departureDate,
    departureTime: draft.flight?.departure,
    arrivalTime: draft.flight?.arrival,
    departureAt: draft.flight?.departureAt,
    arrivalAt: draft.flight?.arrivalAt,
    passengers: draft.passengers.map((passenger) => ({
      name: `${passenger.title === "ms" ? "Ms" : "Mr"} ${passenger.given_name} ${passenger.family_name}`.trim(),
      email: passenger.email,
    })),
    seats: readSeats(draft.ancillarySnapshot),
    bags: readBags(draft.ancillarySnapshot),
    amount: draft.amount,
    currency: draft.currency || "USD",
    paymentProvider: draft.paymentProvider,
    issuedAt: new Date().toISOString().slice(0, 10),
    expiresAt: getTicketExpiryDate(draft.departureDate),
  };
}

export function ticketDataFromBooking(
  booking: Booking,
  passengersOverride?: TicketPassenger[],
): TicketPdfData {
  const view = toBookingView(booking);
  const passengers = passengersOverride?.length
    ? passengersOverride
    : view.passengers.length > 0
      ? view.passengers
      : [{ name: booking.passengerName || "Traveler" }];

  return {
    bookingReference: booking.bookingReference,
    orderId: booking.orderId,
    airline: booking.airline || undefined,
    route: booking.route || undefined,
    departureDate: booking.departureDate || undefined,
    departureTime: booking.departureTime || undefined,
    arrivalTime: booking.arrivalTime || undefined,
    departureAt: booking.departureAt || undefined,
    arrivalAt: booking.arrivalAt || undefined,
    passengers,
    seats: view.services?.seats.map((seat) => ({
      designator: seat.designator,
      ...(typeof seat.passengerIndex === "number" ? { passengerIndex: seat.passengerIndex } : {}),
    })),
    bags: view.services?.bags.map((bag) => ({ name: bag.name, quantity: bag.quantity })),
    amount: booking.amount ?? undefined,
    currency: booking.currency,
    paymentProvider: booking.paymentProvider || undefined,
    issuedAt: booking.createdAt.toISOString().slice(0, 10),
    expiresAt: getTicketExpiryDate(booking.departureDate),
  };
}

export async function deliverTicketEmail(ticket: TicketPdfData): Promise<TicketDeliveryResult> {
  const recipients = new Map<string, string>();

  for (const passenger of ticket.passengers) {
    const email = passenger.email?.trim().toLowerCase() || "";
    if (!email) continue;
    if (!recipients.has(email)) {
      recipients.set(email, passenger.name || "Traveler");
    }
  }

  if (recipients.size === 0) {
    return {
      delivered: false,
      provider: null,
      recipientCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      failures: [],
      error: "No passenger email addresses are available.",
    };
  }

  let pdf: Uint8Array;
  try {
    pdf = await buildTicketPdf(ticket);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The ticket PDF could not be generated.";
    console.error("[ticket] Could not build the ticket PDF.", error);
    return {
      delivered: false,
      provider: null,
      recipientCount: recipients.size,
      deliveredCount: 0,
      failedCount: recipients.size,
      failures: Array.from(recipients.keys()).map((email) => ({ email, error: message })),
      error: message,
    };
  }

  const failures: TicketDeliveryFailure[] = [];
  let provider: EmailProvider | null = null;
  let deliveredCount = 0;

  for (const [email, passengerName] of recipients) {
    const result = await sendTicketEmail({
      to: email,
      passengerName,
      bookingReference: ticket.bookingReference,
      route: ticket.route || "Flight booking",
      departureDate: formatDate(ticket.departureDate),
      expiresAt: formatDate(ticket.expiresAt),
      pdfBytes: pdf,
    });

    provider = provider || result.provider;
    if (result.delivered) {
      deliveredCount += 1;
    } else {
      failures.push({ email, error: result.error || "Ticket email delivery failed." });
    }
  }

  const failedCount = failures.length;
  if (failedCount > 0) {
    console.warn(`[ticket] ${failedCount} of ${recipients.size} passenger email(s) failed.`, failures);
  }
  if (deliveredCount > 0) {
    console.info(`[ticket] Ticket email delivered to ${deliveredCount}/${recipients.size} passenger(s) via ${provider}.`);
  }

  return {
    delivered: failedCount === 0,
    provider,
    recipientCount: recipients.size,
    deliveredCount,
    failedCount,
    failures,
    ...(failedCount > 0
      ? {
          error: deliveredCount > 0
            ? `Ticket sent to ${deliveredCount} of ${recipients.size} passengers.`
            : failures[0]?.error || "Ticket email delivery failed.",
        }
      : {}),
  };
}
