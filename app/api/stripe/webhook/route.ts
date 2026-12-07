import type Stripe from "stripe";
import { NextResponse } from "next/server";
import { completeStripePayment } from "../../../../lib/stripe-checkout";
import {
  getStripe,
  getStripeConfigurationError,
  getStripeWebhookSecret,
  getStripeWebhookSecretEnvName,
  getStripeMode,
} from "../../../../lib/stripe";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const webhookSecret = getStripeWebhookSecret();
  const stripeConfigurationError = getStripeConfigurationError();
  if (stripeConfigurationError || !webhookSecret) {
    return NextResponse.json({
      error: stripeConfigurationError
        ? `Stripe is not ready: ${stripeConfigurationError}`
        : `Stripe webhooks are not configured for ${getStripeMode()} mode. Add ${getStripeWebhookSecretEnvName()}.`,
    }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing Stripe signature." }, { status: 400 });
  }

  const payload = await request.text();
  let event: Stripe.Event;

  try {
    event = getStripe().webhooks.constructEvent(payload, signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  if (event.livemode !== (getStripeMode() === "live")) {
    return NextResponse.json({ error: "Stripe webhook mode does not match app configuration." }, { status: 503 });
  }

  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object as Stripe.Checkout.Session;

    if (session.payment_status === "paid" && session.id) {
      const result = await completeStripePayment(session.id);
      if (!result.ok && result.status >= 500) {
        // Returning a 5xx lets Stripe retry the event.
        return NextResponse.json({ received: true, error: result.error }, { status: 500 });
      }
    }
  }

  return NextResponse.json({ received: true });
}
