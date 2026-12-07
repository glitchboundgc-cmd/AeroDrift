import { NextResponse } from "next/server";
import { decryptCheckoutDraft } from "../../../../lib/account-security";
import { getAccountSession } from "../../../../lib/account-session";
import { createStripeCheckoutSession } from "../../../../lib/stripe-checkout";
import type { DuffelOrderDraft } from "../../../../lib/duffel-order";
import { prisma } from "../../../../lib/prisma";
import { parseStripeIdentityDraft } from "../../../../lib/stripe-identity";
import { validateDuffelOrderDraft } from "../../../../lib/duffel-order-validation";
import { getRequestOrigin } from "../../../../lib/password-reset";
import {
  getStripe,
  getStripeConfigurationError,
  getStripeMode,
  toStripeMinorUnits,
} from "../../../../lib/stripe";
import type { StripeIdentityDraft } from "../../../../lib/stripe-identity";

export async function POST(request: Request) {
  const session = await getAccountSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to book a flight." }, { status: 401 });
  }

  const stripeConfigurationError = getStripeConfigurationError();
  if (stripeConfigurationError) {
    return NextResponse.json({
      error: `Stripe is not ready: ${stripeConfigurationError}`,
    }, { status: 503 });
  }

  const token = process.env.DUFFEL_ACCESS_TOKEN;
  if (!token) {
    return NextResponse.json({ error: "Duffel is not configured." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Checkout details could not be read." }, { status: 400 });
  }

  const bodyRecord = body && typeof body === "object" ? body as Record<string, unknown> : {};

  if (getStripeMode() === "live") {
    const verificationReference = bodyRecord.verificationReference;
    if (typeof verificationReference !== "string") {
      return NextResponse.json({
        error: "Verify every traveler’s passport before continuing to live payment.",
        identityVerificationRequired: true,
      }, { status: 428 });
    }

    const payment = await prisma.checkoutPayment.findUnique({
      where: { reference: verificationReference },
    });
    if (!payment || payment.provider !== "stripe") {
      return NextResponse.json({ error: "Verified checkout was not found. Restart checkout." }, { status: 404 });
    }

    if (payment.status === "pending" && payment.stripeSessionId) {
      try {
        if (!payment.draftJson.startsWith("v1.")) {
          return NextResponse.json({ error: "Verified traveler details are not encrypted." }, { status: 500 });
        }
        const existingDraft = JSON.parse(decryptCheckoutDraft(payment.draftJson)) as DuffelOrderDraft;
        if (existingDraft.ownerEmail?.trim().toLowerCase() !== session.email?.trim().toLowerCase()) {
          return NextResponse.json({ error: "This verified checkout belongs to another account." }, { status: 403 });
        }

        const existingSession = await getStripe().checkout.sessions.retrieve(payment.stripeSessionId);
        const matchesPayment = existingSession.livemode
          && existingSession.client_reference_id === payment.reference
          && existingSession.metadata?.reference === payment.reference
          && existingSession.amount_total === toStripeMinorUnits(payment.amount, payment.currency)
          && existingSession.currency?.toUpperCase() === payment.currency.toUpperCase();
        if (matchesPayment && existingSession.status === "open" && existingSession.payment_status === "unpaid" && existingSession.url) {
          return NextResponse.json({
            url: existingSession.url,
            reference: payment.reference,
            amount: payment.amount,
            currency: payment.currency,
          });
        }
      } catch {
        return NextResponse.json({ error: "The existing Stripe checkout could not be resumed. Contact support before trying again." }, { status: 502 });
      }

      return NextResponse.json({
        error: "This Stripe checkout is no longer open. Restart checkout before creating another payment.",
      }, { status: 409 });
    }

    if (payment.status !== "identity_verified") {
      return NextResponse.json({ error: "Every traveler must pass identity verification before payment." }, { status: 409 });
    }

    let verifiedDraft: StripeIdentityDraft;
    try {
      if (!payment.draftJson.startsWith("v1.")) {
        return NextResponse.json({ error: "Verified traveler details are not encrypted." }, { status: 500 });
      }
      verifiedDraft = parseStripeIdentityDraft(decryptCheckoutDraft(payment.draftJson));
    } catch {
      return NextResponse.json({ error: "Verified traveler details could not be read." }, { status: 500 });
    }

    if (verifiedDraft.ownerEmail?.trim().toLowerCase() !== session.email?.trim().toLowerCase()) {
      return NextResponse.json({ error: "This verified checkout belongs to another account." }, { status: 403 });
    }
    if (
      !verifiedDraft.identityVerification?.checks.length
      || verifiedDraft.identityVerification.checks.length !== verifiedDraft.passengers.length
      || verifiedDraft.identityVerification.checks.some((check) => check.status !== "verified" || !check.sessionId)
    ) {
      return NextResponse.json({ error: "Every traveler must pass identity verification before payment." }, { status: 409 });
    }

    const validationError = validateDuffelOrderDraft(verifiedDraft);
    if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });

    try {
      const result = await createStripeCheckoutSession(
        verifiedDraft,
        token,
        getRequestOrigin(request),
        { id: payment.id, reference: payment.reference },
      );
      return NextResponse.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Stripe Checkout could not be started.";
      const status = /no longer available|changed|quantity/i.test(message) ? 409 : 502;
      return NextResponse.json({ error: message }, { status });
    }
  }

  const draft = bodyRecord.draft as DuffelOrderDraft | undefined;
  const validationError = validateDuffelOrderDraft(draft);
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });

  try {
    const result = await createStripeCheckoutSession(draft as DuffelOrderDraft, token, getRequestOrigin(request));
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Stripe Checkout could not be started.";
    const status = /no longer available|changed|quantity/i.test(message) ? 409 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
