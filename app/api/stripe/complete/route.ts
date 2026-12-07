import { NextResponse } from "next/server";
import { getAccountSession } from "../../../../lib/account-session";
import { prisma } from "../../../../lib/prisma";
import { completeStripePayment } from "../../../../lib/stripe-checkout";
import { getStripeConfigurationError } from "../../../../lib/stripe";

export async function POST(request: Request) {
  const session = await getAccountSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to complete this booking." }, { status: 401 });
  }

  const stripeConfigurationError = getStripeConfigurationError();
  if (stripeConfigurationError) {
    return NextResponse.json({
      error: `Stripe is not ready: ${stripeConfigurationError}`,
    }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The Stripe session could not be read." }, { status: 400 });
  }

  const sessionId = body && typeof body === "object" && typeof (body as { sessionId?: unknown }).sessionId === "string"
    ? (body as { sessionId: string }).sessionId.trim()
    : "";

  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
    return NextResponse.json({ error: "A valid Stripe Checkout session is required." }, { status: 400 });
  }

  try {
    const result = await completeStripePayment(sessionId);
    if (!result.ok) {
      return NextResponse.json({
        error: result.error,
        ...(result.uncertain ? { uncertain: true } : {}),
      }, { status: result.status });
    }

    let documents: unknown[] = [];
    try {
      const booking = await prisma.booking.findUnique({ where: { orderId: result.orderId } });
      if (booking?.documentsJson) {
        const parsed = JSON.parse(booking.documentsJson);
        documents = Array.isArray(parsed) ? parsed : [];
      }
    } catch {
      documents = [];
    }

    return NextResponse.json({
      ok: true,
      orderId: result.orderId,
      bookingReference: result.bookingReference,
      alreadyCompleted: result.alreadyCompleted,
      documents,
      flight: result.draft.flight || null,
      departureDate: result.draft.departureDate || null,
      amount: result.draft.amount,
      currency: result.draft.currency || "USD",
      passengers: result.draft.passengers.map((passenger) => ({
        title: passenger.title,
        given_name: passenger.given_name,
        family_name: passenger.family_name,
        email: passenger.email,
      })),
      ancillarySnapshot: result.draft.ancillarySnapshot || null,
    });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "The booking could not be completed after payment.",
    }, { status: 502 });
  }
}
