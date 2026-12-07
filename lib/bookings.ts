import type { Booking } from "@prisma/client";
import { getOfficialDocumentUrl, parseBookingDocuments, type BookingDocument } from "./booking-documents";
import { BAGGAGE_PREFERENCES, SEAT_PREFERENCES } from "./traveler-records";

export type BookingRequirementsView = {
  nationality: string;
  countryOfResidence: string;
  seatPreference: string;
  baggagePreference: string;
};

export type BookingSeatView = {
  designator: string;
  position: string;
  amount: number;
  currency: string;
  passengerIndex?: number;
};

export type BookingBagView = {
  name: string;
  amount: number;
  currency: string;
  quantity: number;
};

export type BookingServicesView = {
  seat: BookingSeatView | null;
  seats: BookingSeatView[];
  bags: BookingBagView[];
};

export type BookingPassengerView = {
  name: string;
  email?: string;
};

export type BookingView = {
  id: string;
  orderId: string;
  bookingReference: string;
  airline: string | null;
  route: string | null;
  departureDate: string | null;
  departureTime: string | null;
  arrivalTime: string | null;
  passengerName: string | null;
  passengers: BookingPassengerView[];
  amount: number | null;
  currency: string;
  createdAt: string;
  documents: BookingDocument[];
  officialDocumentUrl: string | null;
  requirements: BookingRequirementsView | null;
  services: BookingServicesView | null;
  paymentProvider: string | null;
};

function parseBookingServices(value: string | null | undefined): BookingServicesView | null {
  if (!value) return null;

  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    const seatRecords = Array.isArray(record.seats)
      ? record.seats
        .filter((seat): seat is Record<string, unknown> => Boolean(seat) && typeof seat === "object" && !Array.isArray(seat))
      : [];
    const singleSeat = record.seat && typeof record.seat === "object" && !Array.isArray(record.seat)
      ? record.seat as Record<string, unknown>
      : null;
    const seats: BookingSeatView[] = (seatRecords.length > 0 ? seatRecords : singleSeat ? [singleSeat] : [])
      .filter((seat) => typeof seat.designator === "string")
      .map((seat) => ({
        designator: seat.designator as string,
        position: typeof seat.position === "string" ? seat.position : "middle",
        amount: typeof seat.amount === "number" ? seat.amount : 0,
        currency: typeof seat.currency === "string" ? seat.currency : "USD",
        ...(typeof seat.passengerIndex === "number" ? { passengerIndex: seat.passengerIndex } : {}),
      }));
    const bags: BookingBagView[] = Array.isArray(record.bags)
      ? record.bags
        .filter((bag): bag is Record<string, unknown> => Boolean(bag) && typeof bag === "object" && !Array.isArray(bag))
        .map((bag) => ({
          name: typeof bag.name === "string" ? bag.name : "Baggage",
          amount: typeof bag.amount === "number" ? bag.amount : 0,
          currency: typeof bag.currency === "string" ? bag.currency : "USD",
          quantity: typeof bag.quantity === "number" && bag.quantity > 0 ? bag.quantity : 1,
        }))
      : [];

    return {
      seat: seats[0] || null,
      seats,
      bags,
    };
  } catch {
    return null;
  }
}

export function formatBookingAmount(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(amount);
  } catch {
    return `${currency || "USD"} ${amount.toFixed(2)}`;
  }
}

export function paymentProviderLabel(value: string | null) {
  if (!value) return "Not recorded";
  const labels: Record<string, string> = {
    paypal: "PayPal",
    stripe: "Stripe",
    flutterwave: "Flutterwave",
    paystack: "Paystack",
    razorpay: "Razorpay",
    payu: "PayU",
    klarna: "Klarna",
    grabpay: "GrabPay",
    checkout: "Checkout.com",
    applepay: "Apple Pay",
  };

  return labels[value] || value.charAt(0).toUpperCase() + value.slice(1);
}

function parseBookingRequirements(value: string | null | undefined): BookingRequirementsView | null {
  if (!value) return null;

  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;

    return {
      nationality: typeof record.nationality === "string" ? record.nationality : "",
      countryOfResidence: typeof record.countryOfResidence === "string" ? record.countryOfResidence : "",
      seatPreference: typeof record.seatPreference === "string" ? record.seatPreference : "no-preference",
      baggagePreference: typeof record.baggagePreference === "string" ? record.baggagePreference : "no-preference",
    };
  } catch {
    return null;
  }
}

export function seatPreferenceLabel(value: string) {
  return SEAT_PREFERENCES.find((option) => option.id === value)?.label || "No preference";
}

export function baggagePreferenceLabel(value: string) {
  return BAGGAGE_PREFERENCES.find((option) => option.id === value)?.label || "No preference";
}

function parseBookingPassengers(value: string | null | undefined, fallbackName: string | null): BookingPassengerView[] {
  if (value) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) {
        const passengers = parsed
          .filter((passenger): passenger is Record<string, unknown> => Boolean(passenger) && typeof passenger === "object")
          .map((passenger) => {
            const title = passenger.title === "ms" ? "Ms" : passenger.title === "mr" ? "Mr" : "";
            const givenName = typeof passenger.given_name === "string" ? passenger.given_name.trim() : "";
            const familyName = typeof passenger.family_name === "string" ? passenger.family_name.trim() : "";
            const explicitName = typeof passenger.name === "string" ? passenger.name.trim() : "";
            const name = explicitName || [title, givenName, familyName].filter(Boolean).join(" ").trim();
            const email = typeof passenger.email === "string" ? passenger.email.trim().toLowerCase() : "";

            return { name, ...(email ? { email } : {}) };
          })
          .filter((passenger) => passenger.name);

        if (passengers.length > 0) return passengers;
      }
    } catch {
      // Fall through to the stored display name.
    }
  }

  return (fallbackName || "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name) => ({ name }));
}

export function toBookingView(booking: Booking): BookingView {
  const documents = parseBookingDocuments(booking.documentsJson);

  return {
    id: booking.id,
    orderId: booking.orderId,
    bookingReference: booking.bookingReference,
    airline: booking.airline,
    route: booking.route,
    departureDate: booking.departureDate,
    departureTime: booking.departureTime,
    arrivalTime: booking.arrivalTime,
    passengerName: booking.passengerName,
    passengers: parseBookingPassengers(booking.passengersJson, booking.passengerName),
    amount: booking.amount,
    currency: booking.currency,
    createdAt: booking.createdAt.toISOString(),
    documents,
    officialDocumentUrl: getOfficialDocumentUrl(documents),
    requirements: parseBookingRequirements(booking.requirementsJson),
    services: parseBookingServices(booking.servicesJson),
    paymentProvider: booking.paymentProvider,
  };
}

export function bookingDateLabel(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Date unavailable";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function routeLabel(route: string | null) {
  return route ? route.replace(/\s*->\s*/g, " → ") : "Flight booking";
}

export function splitRoute(route: string | null) {
  if (!route) return { from: "Departure airport", to: "Arrival airport" };
  const parts = route.split("->").map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return { from: route, to: "" };
  return { from: parts[0], to: parts[parts.length - 1] };
}

export function todayIsoDate() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}`;
}
