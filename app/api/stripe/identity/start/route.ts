import { NextResponse } from "next/server";
import { decryptCheckoutDraft, encryptCheckoutDraft } from "../../../../../lib/account-security";
import { getAccountSession } from "../../../../../lib/account-session";
import type { DuffelOrderDraft } from "../../../../../lib/duffel-order";
import { prisma } from "../../../../../lib/prisma";
import { getRequestOrigin } from "../../../../../lib/password-reset";
import {
  assertStripeLiveAccountReady,
  priceStripeDraft,
} from "../../../../../lib/stripe-checkout";
import {
  createStripeIdentitySession,
  parseStripeIdentityDraft,
  type StripeIdentityDraft,
} from "../../../../../lib/stripe-identity";
import {
  getStripeConfigurationError,
  getStripeMode,
} from "../../../../../lib/stripe";
import { validateDuffelOrderDraft } from "../../../../../lib/duffel-order-validation";

const isReference = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

function isPassengerIndex(value: unknown): value is number {
  return Number.isInteger(value) && typeof value === "number" && value >= 0 && value < 10;
}

function accountOwnsDraft(ownerEmail: string | undefined, accountEmail: string) {
  return !!ownerEmail && ownerEmail.trim().toLowerCase() === accountEmail.trim().toLowerCase();
}

function encryptedDraft(paymentDraft: string) {
  if (!paymentDraft.startsWith("v1.")) {
    throw new Error("Stored identity verification details are not encrypted.");
  }
  return parseStripeIdentityDraft(decryptCheckoutDraft(paymentDraft));
}

async function createForExistingPayment(
  reference: string,
  passengerIndex: number,
  accountEmail: string,
  origin: string,
) {
  const payment = await prisma.checkoutPayment.findUnique({ where: { reference } });
  if (!payment || payment.provider !== "stripe") {
    return NextResponse.json({ error: "Identity verification booking was not found." }, { status: 404 });
  }
  if (!["identity_pending", "identity_verified"].includes(payment.status)) {
    return NextResponse.json({ error: "This identity verification cannot be continued. Restart checkout." }, { status: 409 });
  }

  let draft: StripeIdentityDraft;
  try {
    draft = encryptedDraft(payment.draftJson);
  } catch {
    return NextResponse.json({ error: "Stored identity verification details could not be read." }, { status: 500 });
  }

  if (!accountOwnsDraft(draft.ownerEmail, accountEmail)) {
    return NextResponse.json({ error: "This identity verification belongs to another account." }, { status: 403 });
  }

  if (payment.status === "identity_verified") {
    return NextResponse.json({ error: "All travelers are already verified. Continue to payment." }, { status: 409 });
  }

  const checks = draft.identityVerification?.checks;
  const expectedIndex = checks?.findIndex((check) => check.status !== "verified") ?? -1;
  if (!checks || passengerIndex !== expectedIndex) {
    return NextResponse.json({ error: "Travelers must be verified one at a time." }, { status: 409 });
  }

  const check = checks[passengerIndex];
  if (check.status === "pending" && check.sessionId) {
    return NextResponse.json({ error: "This traveler already has an active verification. Return to the verification page to continue." }, { status: 409 });
  }
  if (check.attempts >= 3) {
    await prisma.checkoutPayment.update({
      where: { id: payment.id },
      data: { status: "failed", error: "Stripe Identity verification attempt limit reached." },
    });
    return NextResponse.json({ error: "Identity verification could not be completed. Restart checkout or contact support." }, { status: 409 });
  }

  const verification = await createStripeIdentitySession(reference, passengerIndex, origin);
  checks[passengerIndex] = {
    sessionId: verification.sessionId,
    status: "pending",
    attempts: check.attempts + 1,
  };
  await prisma.checkoutPayment.update({
    where: { id: payment.id },
    data: { draftJson: encryptCheckoutDraft(JSON.stringify(draft)), error: null },
  });

  return NextResponse.json({
    reference,
    passengerIndex,
    verificationUrl: verification.verificationUrl,
  });
}

export async function POST(request: Request) {
  const account = await getAccountSession();
  if (!account?.email) {
    return NextResponse.json({ error: "Sign in to verify travelers." }, { status: 401 });
  }

  if (getStripeMode() !== "live") {
    return NextResponse.json({ error: "Identity verification is only required for live checkout." }, { status: 409 });
  }

  const stripeConfigurationError = getStripeConfigurationError();
  if (stripeConfigurationError) {
    return NextResponse.json({ error: `Stripe is not ready: ${stripeConfigurationError}` }, { status: 503 });
  }

  const token = process.env.DUFFEL_ACCESS_TOKEN;
  if (!token) {
    return NextResponse.json({ error: "Duffel is not configured." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Identity verification details could not be read." }, { status: 400 });
  }

  const bodyRecord = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const origin = getRequestOrigin(request);

  try {
    await assertStripeLiveAccountReady();
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Stripe live payments are not ready.",
    }, { status: 503 });
  }

  if (isReference(bodyRecord.reference) && isPassengerIndex(bodyRecord.passengerIndex)) {
    try {
      return await createForExistingPayment(bodyRecord.reference, bodyRecord.passengerIndex, account.email, origin);
    } catch (error) {
      console.error("[stripe-identity] Could not create a verification session.", error instanceof Error ? error.message : "Unknown Stripe error.");
      return NextResponse.json({ error: "Stripe could not start passport verification. Try again." }, { status: 502 });
    }
  }

  const draft = bodyRecord.draft as DuffelOrderDraft | undefined;
  const validationError = validateDuffelOrderDraft(draft);
  if (validationError) return NextResponse.json({ error: validationError }, { status: 400 });
  const validatedDraft = draft as DuffelOrderDraft;

  try {
    const priced = await priceStripeDraft(validatedDraft, token);
    if (
      typeof validatedDraft.amount === "number"
      && Number.isFinite(validatedDraft.amount)
      && Math.abs(validatedDraft.amount - priced.amount) > 0.01
    ) {
      return NextResponse.json({ error: "The fare total changed. Review the trip and try again." }, { status: 409 });
    }

    const reference = crypto.randomUUID();
    const identityDraft: StripeIdentityDraft = {
      ...validatedDraft,
      amount: priced.amount,
      currency: priced.currency,
      paymentProvider: "stripe",
      ownerEmail: account.email,
      identityVerification: {
        checks: validatedDraft.passengers.map(() => ({ sessionId: null, status: "pending", attempts: 0 })),
      },
    };
    const payment = await prisma.checkoutPayment.create({
      data: {
        reference,
        provider: "stripe",
        amount: priced.amount,
        currency: priced.currency,
        status: "identity_pending",
        draftJson: encryptCheckoutDraft(JSON.stringify(identityDraft)),
      },
    });

    try {
      const verification = await createStripeIdentitySession(reference, 0, origin);
      identityDraft.identityVerification!.checks[0] = {
        sessionId: verification.sessionId,
        status: "pending",
        attempts: 1,
      };
      await prisma.checkoutPayment.update({
        where: { id: payment.id },
        data: { draftJson: encryptCheckoutDraft(JSON.stringify(identityDraft)) },
      });

      return NextResponse.json({
        reference,
        passengerIndex: 0,
        verificationUrl: verification.verificationUrl,
      });
    } catch (error) {
      await prisma.checkoutPayment.update({
        where: { id: payment.id },
        data: {
          status: "failed",
          error: error instanceof Error ? error.message : "Stripe identity verification could not be started.",
        },
      });
      throw error;
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Stripe identity verification could not be started.";
    const status = /no longer available|changed|quantity/i.test(message) ? 409 : 502;
    if (status === 502) {
      console.error("[stripe-identity] Initial verification could not be started.", message);
    }
    return NextResponse.json({
      error: status === 409 ? message : "Stripe could not start passport verification. Try again.",
    }, { status });
  }
}
