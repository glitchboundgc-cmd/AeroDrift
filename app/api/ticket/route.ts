import { NextResponse } from "next/server";
import { buildTicketPdf } from "../../../lib/ticket-pdf";
import type { TicketBag, TicketPassenger, TicketPdfData, TicketSeat } from "../../../lib/ticket-types";
import { getTicketExpiryDate } from "../../../lib/ticket-validity";

export const runtime = "nodejs";

const cleanString = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";

const cleanOptionalNumber = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1_000_000
    ? value
    : undefined;

function readPassengers(value: unknown): TicketPassenger[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((passenger): passenger is Record<string, unknown> => Boolean(passenger) && typeof passenger === "object")
    .map((passenger) => ({
      name: cleanString(passenger.name, 160),
      ...(cleanString(passenger.email, 160) ? { email: cleanString(passenger.email, 160) } : {}),
    }))
    .filter((passenger) => passenger.name.length > 0)
    .slice(0, 12);
}

function readSeats(value: unknown): TicketSeat[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((seat): seat is Record<string, unknown> => Boolean(seat) && typeof seat === "object")
    .map((seat) => ({
      designator: cleanString(seat.designator, 8),
      ...(typeof seat.passengerIndex === "number" ? { passengerIndex: seat.passengerIndex } : {}),
    }))
    .filter((seat) => seat.designator.length > 0)
    .slice(0, 24);
}

function readBags(value: unknown): TicketBag[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((bag): bag is Record<string, unknown> => Boolean(bag) && typeof bag === "object")
    .map((bag) => ({
      name: cleanString(bag.name, 80),
      quantity: cleanOptionalNumber(bag.quantity),
    }))
    .filter((bag) => bag.name.length > 0)
    .slice(0, 24);
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Ticket data could not be read." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Ticket data could not be read." }, { status: 400 });
  }

  const bookingReference = cleanString(body.bookingReference, 40);
  const departureDate = cleanString(body.departureDate, 10) || undefined;
  const passengers = readPassengers(body.passengers);
  if (!bookingReference || passengers.length === 0) {
    return NextResponse.json({ error: "A booking reference and passenger are required." }, { status: 400 });
  }

  const ticket: TicketPdfData = {
    bookingReference,
    orderId: cleanString(body.orderId, 80) || undefined,
    airline: cleanString(body.airline, 120) || undefined,
    flightNumber: cleanString(body.flightNumber, 24) || undefined,
    route: cleanString(body.route, 160) || undefined,
    originCity: cleanString(body.originCity, 80) || undefined,
    destinationCity: cleanString(body.destinationCity, 80) || undefined,
    departureDate,
    departureTime: cleanString(body.departureTime, 40) || undefined,
    arrivalTime: cleanString(body.arrivalTime, 40) || undefined,
    terminal: cleanString(body.terminal, 12) || undefined,
    gate: cleanString(body.gate, 12) || undefined,
    boardingTime: cleanString(body.boardingTime, 40) || undefined,
    travelClass: cleanString(body.travelClass, 40) || undefined,
    passengers,
    seats: readSeats(body.seats),
    bags: readBags(body.bags),
    amount: cleanOptionalNumber(body.amount),
    currency: cleanString(body.currency, 3) || "USD",
    paymentProvider: cleanString(body.paymentProvider, 40) || undefined,
    issuedAt: cleanString(body.issuedAt, 10) || undefined,
    expiresAt: getTicketExpiryDate(departureDate),
  };

  try {
    const pdf = await buildTicketPdf(ticket);
    const filename = `aerodrift-${bookingReference.replace(/[^A-Za-z0-9_-]/g, "") || "ticket"}.pdf`;

    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[ticket] PDF generation failed.", error);
    return NextResponse.json({ error: "The ticket PDF could not be generated." }, { status: 500 });
  }
}
