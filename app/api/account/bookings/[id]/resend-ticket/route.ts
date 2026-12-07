import { NextResponse } from "next/server";
import { findAccountUser, getAccountSession } from "../../../../../../lib/account-session";
import { findDuffelOrderPassengers } from "../../../../../../lib/duffel";
import { isEmailConfigured } from "../../../../../../lib/email";
import { prisma } from "../../../../../../lib/prisma";
import { deliverTicketEmail, ticketDataFromBooking } from "../../../../../../lib/ticket-delivery";
import type { TicketPassenger } from "../../../../../../lib/ticket-types";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, { params }: RouteContext) {
  const session = await getAccountSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to resend a ticket." }, { status: 401 });
  }

  if (!isEmailConfigured()) {
    return NextResponse.json({
      error: "Email delivery is not configured. Add RESEND_API_KEY or SENDGRID_API_KEY.",
    }, { status: 503 });
  }

  const { id } = await params;

  try {
    const user = await findAccountUser(session);
    if (!user) {
      return NextResponse.json({ error: "This booking was not found." }, { status: 404 });
    }

    const booking = await prisma.booking.findFirst({
      where: { id, userId: user.id },
    });
    if (!booking) {
      return NextResponse.json({ error: "This booking was not found." }, { status: 404 });
    }

    let passengers: TicketPassenger[] = ticketDataFromBooking(booking).passengers;
    const needsPassengerEmails = passengers.some((passenger) => !passenger.email);

    if (needsPassengerEmails) {
      const token = process.env.DUFFEL_ACCESS_TOKEN;
      if (token) {
        const contacts = await findDuffelOrderPassengers(booking.orderId, token).catch(() => []);
        if (contacts.length > 0) {
          passengers = contacts.map((passenger) => {
            const title = passenger.title === "ms" ? "Ms" : passenger.title === "mr" ? "Mr" : "";
            const name = [title, passenger.given_name, passenger.family_name].filter(Boolean).join(" ").trim();
            return {
              name: name || "Traveler",
              ...(passenger.email ? { email: passenger.email.trim().toLowerCase() } : {}),
            };
          });
        }
      }
    }

    // Legacy bookings may predate passenger contact storage. Fall back to the
    // account email so the owner can still recover a ticket for the lead traveler.
    if (!passengers.some((passenger) => passenger.email)) {
      passengers = passengers.map((passenger, index) => (
        index === 0 ? { ...passenger, email: session.email } : passenger
      ));
    }

    const result = await deliverTicketEmail(ticketDataFromBooking(booking, passengers));

    if (result.recipientCount === 0) {
      return NextResponse.json({
        error: "No passenger email addresses are available for this booking.",
      }, { status: 422 });
    }

    if (result.deliveredCount === 0) {
      return NextResponse.json({
        error: result.error || "The ticket could not be emailed. Try again shortly.",
        recipientCount: result.recipientCount,
        deliveredCount: 0,
        failedCount: result.failedCount,
      }, { status: 502 });
    }

    return NextResponse.json({
      ok: true,
      bookingReference: booking.bookingReference,
      recipientCount: result.recipientCount,
      deliveredCount: result.deliveredCount,
      failedCount: result.failedCount,
      ...(result.failedCount > 0 && result.error ? { warning: result.error } : {}),
    });
  } catch (error) {
    console.error("[ticket] Could not resend a booking ticket.", error);
    return NextResponse.json({
      error: "The ticket could not be emailed. Try again shortly.",
    }, { status: 502 });
  }
}
