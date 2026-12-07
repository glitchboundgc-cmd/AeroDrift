import assert from "node:assert/strict";
import { test } from "node:test";
import { verifiedPassportMatchesPassenger } from "../lib/stripe-identity-validation.ts";

const passenger = {
  given_name: "Ana Maria",
  family_name: "O'Neil",
  born_on: "1992-06-14",
  identity_document: {
    number: "ab 123-456",
    expires_on: "2031-09-30",
    issuing_country_code: "GB",
  },
};

const verifiedPassport = {
  status: "verified",
  type: "passport",
  number: "AB123456",
  first_name: "Ana-Maria",
  last_name: "O'Neil",
  issuing_country: "GB",
  dob: { day: 14, month: 6, year: 1992 },
  expiration_date: { day: 30, month: 9, year: 2031 },
};

test("matches a verified passport to the supplied passenger details", () => {
  assert.equal(verifiedPassportMatchesPassenger(passenger, verifiedPassport), true);
});

test("rejects a passport with mismatched identity details", () => {
  assert.equal(
    verifiedPassportMatchesPassenger(passenger, { ...verifiedPassport, number: "AB123457" }),
    false,
  );
  assert.equal(
    verifiedPassportMatchesPassenger(passenger, {
      ...verifiedPassport,
      dob: { day: 15, month: 6, year: 1992 },
    }),
    false,
  );
});

test("fails closed when Stripe omits a required document field", () => {
  assert.equal(
    verifiedPassportMatchesPassenger(passenger, { ...verifiedPassport, expiration_date: null }),
    false,
  );
});
