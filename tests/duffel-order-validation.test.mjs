import assert from "node:assert/strict";
import { test } from "node:test";
import { validateDuffelOrderDraft } from "../lib/duffel-order-validation.ts";

const validDraft = () => ({
  offerId: "off_123abc",
  passengers: [{
    title: "ms",
    given_name: "Amina",
    family_name: "Example",
    gender: "f",
    born_on: "1990-01-01",
    email: "amina@example.com",
    phone_number: "+256700123456",
    identity_document: {
      type: "passport",
      number: "P12345678",
      expires_on: "2099-12-31",
      issuing_country_code: "UG",
    },
  }],
  amount: 125,
  currency: "USD",
  billingAddress: {
    line1: "12 Example Road",
    city: "Kampala",
    postalCode: "10001",
    country: "UG",
  },
});

test("validates complete passenger and billing data before checkout", () => {
  assert.equal(validateDuffelOrderDraft(validDraft()), null);
});

test("rejects incomplete or expired identity documents", () => {
  const missingDocument = validDraft();
  missingDocument.passengers[0].identity_document = undefined;
  assert.match(validateDuffelOrderDraft(missingDocument), /identity, contact, or passport/);

  const expiredDocument = validDraft();
  expiredDocument.passengers[0].identity_document.expires_on = "2000-01-01";
  assert.match(validateDuffelOrderDraft(expiredDocument), /identity, contact, or passport/);
});

test("rejects incomplete billing addresses and malformed ancillary services", () => {
  const missingBilling = validDraft();
  missingBilling.billingAddress.line1 = " ";
  assert.match(validateDuffelOrderDraft(missingBilling), /billing address/);

  const invalidService = validDraft();
  invalidService.services = [{ id: "traveler-1", quantity: 1 }];
  assert.match(validateDuffelOrderDraft(invalidService), /services are invalid/);
});
