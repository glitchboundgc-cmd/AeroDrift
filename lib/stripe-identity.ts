import type Stripe from "stripe";
import type { DuffelOrderDraft } from "./duffel-order";
import { getStripe } from "./stripe";
import type { VerifiedPassport } from "./stripe-identity-validation";

export type IdentityCheck = {
  sessionId: string | null;
  status: "pending" | "verified" | "needs_retry";
  attempts: number;
};

export type StripeIdentityState = {
  checks: IdentityCheck[];
};

export type StripeIdentityDraft = DuffelOrderDraft & {
  identityVerification?: StripeIdentityState;
};

export function parseStripeIdentityDraft(value: string): StripeIdentityDraft {
  const parsed: unknown = JSON.parse(value);
  if (
    !parsed
    || typeof parsed !== "object"
    || Array.isArray(parsed)
    || !("passengers" in parsed)
    || !Array.isArray(parsed.passengers)
    || !("identityVerification" in parsed)
    || !parsed.identityVerification
    || typeof parsed.identityVerification !== "object"
    || !("checks" in parsed.identityVerification)
    || !Array.isArray(parsed.identityVerification.checks)
    || parsed.identityVerification.checks.length !== parsed.passengers.length
  ) {
    throw new Error("Stored identity verification details are invalid.");
  }

  for (const check of parsed.identityVerification.checks) {
    if (
      !check
      || typeof check !== "object"
      || !("sessionId" in check)
      || !(check.sessionId === null || typeof check.sessionId === "string")
      || !("status" in check)
      || !(["pending", "verified", "needs_retry"] as unknown[]).includes(check.status)
      || !("attempts" in check)
      || !Number.isInteger(check.attempts)
      || (check.attempts as number) < 0
    ) {
      throw new Error("Stored identity verification details are invalid.");
    }
  }

  return parsed as StripeIdentityDraft;
}

export function removeStripeIdentityState(draft: StripeIdentityDraft): DuffelOrderDraft {
  const cleanDraft = { ...draft };
  delete cleanDraft.identityVerification;
  return cleanDraft;
}

export function getVerifiedPassport(report: Stripe.Identity.VerificationReport): VerifiedPassport | null {
  if (report.type !== "document" || report.document?.status !== "verified") return null;

  const document = report.document;
  return {
    status: document.status,
    type: document.type,
    number: document.number,
    first_name: document.first_name,
    last_name: document.last_name,
    issuing_country: document.issuing_country,
    dob: document.dob,
    expiration_date: document.expiration_date,
  };
}

export async function createStripeIdentitySession(
  reference: string,
  passengerIndex: number,
  origin: string,
) {
  const stripe = getStripe();
  const returnUrl = new URL("/checkout/identity", origin);
  returnUrl.searchParams.set("reference", reference);
  returnUrl.searchParams.set("passenger", String(passengerIndex));

  const session = await stripe.identity.verificationSessions.create({
    type: "document",
    options: {
      document: {
        allowed_types: ["passport"],
        require_id_number: true,
      },
    },
    client_reference_id: `${reference}:${passengerIndex}`,
    metadata: {
      checkout_reference: reference,
      passenger_index: String(passengerIndex),
    },
    return_url: returnUrl.toString(),
  });

  if (!session.url) {
    throw new Error("Stripe did not return an identity verification URL.");
  }

  return { sessionId: session.id, verificationUrl: session.url };
}
