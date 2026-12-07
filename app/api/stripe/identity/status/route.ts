import { NextResponse } from "next/server";
import { decryptCheckoutDraft, encryptCheckoutDraft } from "../../../../../lib/account-security";
import { getAccountSession } from "../../../../../lib/account-session";
import { prisma } from "../../../../../lib/prisma";
import { getStripeConfigurationError, getStripe, getStripeMode } from "../../../../../lib/stripe";
import {
  getVerifiedPassport,
  parseStripeIdentityDraft,
  type StripeIdentityDraft,
} from "../../../../../lib/stripe-identity";
import { verifiedPassportMatchesPassenger } from "../../../../../lib/stripe-identity-validation";

const isReference = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

function isPassengerIndex(value: unknown): value is number {
  return Number.isInteger(value) && typeof value === "number" && value >= 0 && value < 10;
}

function accountOwnsDraft(ownerEmail: string | undefined, accountEmail: string) {
  return !!ownerEmail && ownerEmail.trim().toLowerCase() === accountEmail.trim().toLowerCase();
}

function failVerification(draft: StripeIdentityDraft, passengerIndex: number) {
  const checks = draft.identityVerification!.checks;
  checks[passengerIndex] = { ...checks[passengerIndex], status: "needs_retry" };
}

export async function POST(request: Request) {
  const account = await getAccountSession();
  if (!account?.email) {
    return NextResponse.json({ error: "Sign in to continue identity verification." }, { status: 401 });
  }

  if (getStripeMode() !== "live") {
    return NextResponse.json({ error: "Identity verification is only required for live checkout." }, { status: 409 });
  }

  const stripeConfigurationError = getStripeConfigurationError();
  if (stripeConfigurationError) {
    return NextResponse.json({ error: `Stripe is not ready: ${stripeConfigurationError}` }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Identity verification status could not be read." }, { status: 400 });
  }

  const bodyRecord = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const reference = bodyRecord.reference;
  const passengerIndex = bodyRecord.passengerIndex;
  if (!isReference(reference) || !isPassengerIndex(passengerIndex)) {
    return NextResponse.json({ error: "A valid verification reference and traveler number are required." }, { status: 400 });
  }

  const payment = await prisma.checkoutPayment.findUnique({ where: { reference } });
  if (!payment || payment.provider !== "stripe") {
    return NextResponse.json({ error: "Identity verification booking was not found." }, { status: 404 });
  }

  let draft: StripeIdentityDraft;
  try {
    if (!payment.draftJson.startsWith("v1.")) {
      return NextResponse.json({ error: "Stored identity verification details are not encrypted." }, { status: 500 });
    }
    draft = parseStripeIdentityDraft(decryptCheckoutDraft(payment.draftJson));
  } catch {
    return NextResponse.json({ error: "Stored identity verification details could not be read." }, { status: 500 });
  }

  if (!accountOwnsDraft(draft.ownerEmail, account.email)) {
    return NextResponse.json({ error: "This identity verification belongs to another account." }, { status: 403 });
  }

  if (payment.status === "identity_verified") {
    return NextResponse.json({ status: "verified", complete: true, passengerCount: draft.passengers.length });
  }
  if (payment.status !== "identity_pending") {
    return NextResponse.json({
      status: "failed",
      error: "Identity verification could not be completed. Restart checkout or contact support.",
    }, { status: 409 });
  }

  const checks = draft.identityVerification?.checks;
  const currentIndex = checks?.findIndex((check) => check.status !== "verified") ?? -1;
  if (!checks || currentIndex < 0) {
    return NextResponse.json({ error: "Traveler verification progress is incomplete." }, { status: 409 });
  }

  if (passengerIndex !== currentIndex) {
    return NextResponse.json({
      status: "verified",
      complete: false,
      passengerCount: draft.passengers.length,
      nextPassengerIndex: currentIndex,
    });
  }

  const check = checks[currentIndex];
  if (check.status === "needs_retry") {
    return NextResponse.json({
      status: "needs_retry",
      passengerIndex: currentIndex,
      passengerCount: draft.passengers.length,
      error: "Stripe could not verify this passport. Please try again.",
    });
  }
  if (!check.sessionId) {
    return NextResponse.json({ error: "A passport verification session has not been started." }, { status: 409 });
  }

  try {
    const stripe = getStripe();
    const verificationSession = await stripe.identity.verificationSessions.retrieve(check.sessionId, {
      expand: ["last_verification_report"],
    });
    if (
      verificationSession.metadata?.checkout_reference !== reference
      || verificationSession.metadata?.passenger_index !== String(currentIndex)
      || verificationSession.client_reference_id !== `${reference}:${currentIndex}`
      || verificationSession.livemode !== true
    ) {
      await prisma.checkoutPayment.update({
        where: { id: payment.id },
        data: { status: "failed", error: "Stripe Identity session ownership or mode mismatch." },
      });
      return NextResponse.json({
        status: "failed",
        error: "This passport verification could not be matched to the booking. Restart checkout or contact support.",
      }, { status: 409 });
    }

    if (verificationSession.status === "requires_input" || verificationSession.status === "canceled") {
      if (check.attempts >= 3) {
        await prisma.checkoutPayment.update({
          where: { id: payment.id },
          data: { status: "failed", error: "Stripe Identity verification attempt limit reached." },
        });
        return NextResponse.json({
          status: "failed",
          error: "Identity verification could not be completed. Restart checkout or contact support.",
        }, { status: 409 });
      }

      failVerification(draft, currentIndex);
      await prisma.checkoutPayment.update({
        where: { id: payment.id },
        data: { draftJson: encryptCheckoutDraft(JSON.stringify(draft)) },
      });
      return NextResponse.json({
        status: "needs_retry",
        passengerIndex: currentIndex,
        passengerCount: draft.passengers.length,
        error: "Stripe could not verify this passport. Please try again.",
      });
    }

    if (verificationSession.status !== "verified") {
      return NextResponse.json({
        status: "processing",
        passengerIndex: currentIndex,
        passengerCount: draft.passengers.length,
      });
    }

    const reportValue = verificationSession.last_verification_report;
    const report = typeof reportValue === "string"
      ? await stripe.identity.verificationReports.retrieve(reportValue)
      : reportValue;
    if (!report) {
      return NextResponse.json({
        status: "processing",
        passengerIndex: currentIndex,
        passengerCount: draft.passengers.length,
      });
    }

    const verifiedPassport = getVerifiedPassport(report);
    if (
      report.livemode !== true
      || report.verification_session !== verificationSession.id
      || !verifiedPassport
      || !verifiedPassportMatchesPassenger(draft.passengers[currentIndex], verifiedPassport)
    ) {
      await prisma.checkoutPayment.update({
        where: { id: payment.id },
        data: { status: "failed", error: "Verified passport data did not match the booking details." },
      });
      return NextResponse.json({
        status: "failed",
        error: "The verified passport details do not match the traveler information. Review the details and restart checkout.",
      }, { status: 409 });
    }

    checks[currentIndex] = { ...check, status: "verified" };
    const nextPassengerIndex = checks.findIndex((entry) => entry.status !== "verified");
    const complete = nextPassengerIndex < 0;
    await prisma.checkoutPayment.update({
      where: { id: payment.id },
      data: {
        status: complete ? "identity_verified" : "identity_pending",
        draftJson: encryptCheckoutDraft(JSON.stringify(draft)),
        error: null,
      },
    });

    return NextResponse.json({
      status: "verified",
      complete,
      passengerCount: draft.passengers.length,
      ...(complete ? {} : { nextPassengerIndex }),
    });
  } catch (error) {
    console.error("[stripe-identity] Verification status could not be checked.", error instanceof Error ? error.message : "Unknown Stripe error.");
    return NextResponse.json({
      status: "error",
      error: "Stripe verification status could not be checked. Try again.",
    }, { status: 502 });
  }
}
