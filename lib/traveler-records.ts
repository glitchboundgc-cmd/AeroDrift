import { COUNTRY_CODES } from "./profile-options";

export const MAX_SAVED_TRAVELERS = 5;
export const SAVED_TRAVELER_STORAGE_KEY = "aerodrift.saved-travelers";
export const LEGACY_SAVED_TRAVELER_STORAGE_KEY = "swift-travel.saved-travelers";

export type TravelerTitle = "mr" | "ms";
export type TravelerGender = "m" | "f";

export const SEAT_PREFERENCES = [
  { id: "no-preference", label: "No preference" },
  { id: "window", label: "Window seat" },
  { id: "aisle", label: "Aisle seat" },
  { id: "extra-legroom", label: "Extra legroom" },
] as const;

export type SeatPreference = (typeof SEAT_PREFERENCES)[number]["id"];

export const SEAT_PREFERENCE_IDS = new Set<string>(SEAT_PREFERENCES.map((option) => option.id));

export const BAGGAGE_PREFERENCES = [
  { id: "no-preference", label: "No preference" },
  { id: "carry-on-only", label: "Carry-on only" },
  { id: "checked-bag", label: "Checked bag" },
] as const;

export type BaggagePreference = (typeof BAGGAGE_PREFERENCES)[number]["id"];

export const BAGGAGE_PREFERENCE_IDS = new Set<string>(BAGGAGE_PREFERENCES.map((option) => option.id));

export type BookingRequirements = {
  nationality: string;
  countryOfResidence: string;
  passportNumber: string;
  passportExpiry: string;
  passportIssuingCountry: string;
  knownTravelerNumber: string;
  seatPreference: SeatPreference;
  baggagePreference: BaggagePreference;
  loyaltyProgram: string;
  loyaltyNumber: string;
};

export type SavedTravelerInput = BookingRequirements & {
  label: string;
  title: TravelerTitle;
  givenName: string;
  familyName: string;
  gender: TravelerGender;
  dateOfBirth: string;
  email: string;
  phone: string;
  isDefault: boolean;
};

export type SavedTravelerRecord = SavedTravelerInput & {
  id: string;
  source: "account" | "device";
};

export type TravelerFieldErrors = Partial<Record<keyof SavedTravelerInput | "form", string>>;

export const EMPTY_BOOKING_REQUIREMENTS: BookingRequirements = {
  nationality: "",
  countryOfResidence: "",
  passportNumber: "",
  passportExpiry: "",
  passportIssuingCountry: "",
  knownTravelerNumber: "",
  seatPreference: "no-preference",
  baggagePreference: "no-preference",
  loyaltyProgram: "",
  loyaltyNumber: "",
};

export const EMPTY_SAVED_TRAVELER: SavedTravelerInput = {
  ...EMPTY_BOOKING_REQUIREMENTS,
  label: "",
  title: "mr",
  givenName: "",
  familyName: "",
  gender: "m",
  dateOfBirth: "",
  email: "",
  phone: "",
  isDefault: false,
};

const NAME_PATTERN = /^[A-Za-z][A-Za-z '\u002d]*$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSPORT_PATTERN = /^[A-Z0-9]{5,20}$/;
const KNOWN_TRAVELER_PATTERN = /^[A-Z0-9]{5,20}$/;
const LOYALTY_PROGRAM_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 '\u002d&.]{1,59}$/;
const LOYALTY_NUMBER_PATTERN = /^[A-Za-z0-9]{3,30}$/;

const cleanText = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";

const cleanCode = (value: unknown) =>
  typeof value === "string" ? value.trim().toUpperCase().slice(0, 2) : "";

export function normalizeTravelerPhone(value: string) {
  return value.replace(/[()\s.\u002d]/g, "");
}

function parseIsoDate(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return null;

  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return parsed;
}

function endOfTodayUtc() {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - 1;
}

export function validateSavedTraveler(
  value: unknown,
): { ok: true; value: SavedTravelerInput } | { ok: false; fieldErrors: TravelerFieldErrors } {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, fieldErrors: { form: "Traveler details could not be read." } };
  }

  const record = value as Record<string, unknown>;
  const fieldErrors: TravelerFieldErrors = {};

  const label = cleanText(record.label, 40);
  const title = record.title === "ms" ? "ms" : record.title === "mr" ? "mr" : null;
  const gender = record.gender === "f" ? "f" : record.gender === "m" ? "m" : null;
  const givenName = cleanText(record.givenName, 50);
  const familyName = cleanText(record.familyName, 50);
  const dateOfBirth = cleanText(record.dateOfBirth, 10);
  const nationality = cleanCode(record.nationality);
  const countryOfResidence = cleanCode(record.countryOfResidence);
  const email = cleanText(record.email, 120).toLowerCase();
  const phone = normalizeTravelerPhone(cleanText(record.phone, 30));
  const passportNumber = cleanText(record.passportNumber, 20).replace(/\s/g, "").toUpperCase();
  const passportExpiry = cleanText(record.passportExpiry, 10);
  const passportIssuingCountry = cleanCode(record.passportIssuingCountry);
  const knownTravelerNumber = cleanText(record.knownTravelerNumber, 20).replace(/\s/g, "").toUpperCase();
  const seatPreference = typeof record.seatPreference === "string" && SEAT_PREFERENCE_IDS.has(record.seatPreference)
    ? record.seatPreference as SeatPreference
    : "no-preference";
  const baggagePreference = typeof record.baggagePreference === "string" && BAGGAGE_PREFERENCE_IDS.has(record.baggagePreference)
    ? record.baggagePreference as BaggagePreference
    : "no-preference";
  const loyaltyProgram = cleanText(record.loyaltyProgram, 60);
  const loyaltyNumber = cleanText(record.loyaltyNumber, 30).replace(/\s/g, "").toUpperCase();
  const isDefault = record.isDefault === true;

  if (!title) fieldErrors.title = "Choose a title.";
  if (!gender) fieldErrors.gender = "Choose a gender.";
  if (!givenName) fieldErrors.givenName = "Enter the given name as it appears on the passport.";
  else if (!NAME_PATTERN.test(givenName)) fieldErrors.givenName = "Use letters, spaces, apostrophes, or hyphens only.";
  if (!familyName) fieldErrors.familyName = "Enter the family name as it appears on the passport.";
  else if (!NAME_PATTERN.test(familyName)) fieldErrors.familyName = "Use letters, spaces, apostrophes, or hyphens only.";

  const birthDate = parseIsoDate(dateOfBirth);
  if (!dateOfBirth) fieldErrors.dateOfBirth = "Enter the date of birth.";
  else if (!birthDate || birthDate.getTime() > endOfTodayUtc()) fieldErrors.dateOfBirth = "Enter a valid past date.";

  if (!nationality) fieldErrors.nationality = "Choose a nationality.";
  else if (!COUNTRY_CODES.has(nationality)) fieldErrors.nationality = "Choose a valid country.";
  if (!countryOfResidence) fieldErrors.countryOfResidence = "Choose a country of residence.";
  else if (!COUNTRY_CODES.has(countryOfResidence)) fieldErrors.countryOfResidence = "Choose a valid country.";

  if (!email) fieldErrors.email = "Enter an email address for the ticket.";
  else if (!EMAIL_PATTERN.test(email)) fieldErrors.email = "Enter a valid email address.";
  if (!phone) fieldErrors.phone = "Enter a phone number with the country code.";
  else if (!/^\+\d{10,15}$/.test(phone)) fieldErrors.phone = "Include the country code (for example +256701234567).";

  if (!passportNumber) fieldErrors.passportNumber = "Enter the passport number.";
  else if (!PASSPORT_PATTERN.test(passportNumber)) fieldErrors.passportNumber = "Use 5 to 20 letters or numbers.";

  const expiryDate = parseIsoDate(passportExpiry);
  if (!passportExpiry) fieldErrors.passportExpiry = "Enter the passport expiry date.";
  else if (!expiryDate || expiryDate.getTime() < endOfTodayUtc()) fieldErrors.passportExpiry = "The passport must not be expired.";

  if (!passportIssuingCountry) fieldErrors.passportIssuingCountry = "Choose the issuing country.";
  else if (!COUNTRY_CODES.has(passportIssuingCountry)) fieldErrors.passportIssuingCountry = "Choose a valid country.";

  if (knownTravelerNumber && !KNOWN_TRAVELER_PATTERN.test(knownTravelerNumber)) {
    fieldErrors.knownTravelerNumber = "Use 5 to 20 letters or numbers.";
  }

  if (loyaltyProgram || loyaltyNumber) {
    if (!loyaltyProgram) fieldErrors.loyaltyProgram = "Add the program name or remove the number.";
    else if (!LOYALTY_PROGRAM_PATTERN.test(loyaltyProgram)) fieldErrors.loyaltyProgram = "Use letters, numbers, spaces, or - & .";
    if (!loyaltyNumber) fieldErrors.loyaltyNumber = "Add the membership number or remove the program.";
    else if (!LOYALTY_NUMBER_PATTERN.test(loyaltyNumber)) fieldErrors.loyaltyNumber = "Use 3 to 30 letters or numbers.";
  }

  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  return {
    ok: true,
    value: {
      label,
      title: title as TravelerTitle,
      givenName,
      familyName,
      gender: gender as TravelerGender,
      dateOfBirth,
      nationality,
      countryOfResidence,
      email,
      phone,
      passportNumber,
      passportExpiry,
      passportIssuingCountry,
      knownTravelerNumber,
      seatPreference,
      baggagePreference,
      loyaltyProgram,
      loyaltyNumber,
      isDefault,
    },
  };
}

export function travelerDisplayName(traveler: Pick<SavedTravelerInput, "label" | "givenName" | "familyName">) {
  const label = traveler.label.trim();
  return label || `${traveler.givenName} ${traveler.familyName}`.trim();
}

export function fromPassenger(
  passenger: {
    title: string;
    given_name: string;
    family_name: string;
    gender: string;
    born_on: string;
    email: string;
    phone_number: string;
  },
  requirements: BookingRequirements,
  options?: { label?: string; isDefault?: boolean },
): SavedTravelerInput {
  return {
    label: options?.label?.trim().slice(0, 40) || "",
    title: passenger.title === "ms" ? "ms" : "mr",
    givenName: passenger.given_name.trim(),
    familyName: passenger.family_name.trim(),
    gender: passenger.gender === "f" ? "f" : "m",
    dateOfBirth: passenger.born_on,
    nationality: requirements.nationality,
    countryOfResidence: requirements.countryOfResidence,
    email: passenger.email.trim().toLowerCase(),
    phone: normalizeTravelerPhone(passenger.phone_number),
    passportNumber: requirements.passportNumber.trim().toUpperCase(),
    passportExpiry: requirements.passportExpiry,
    passportIssuingCountry: requirements.passportIssuingCountry,
    knownTravelerNumber: requirements.knownTravelerNumber.trim().toUpperCase(),
    seatPreference: requirements.seatPreference,
    baggagePreference: requirements.baggagePreference,
    loyaltyProgram: requirements.loyaltyProgram.trim(),
    loyaltyNumber: requirements.loyaltyNumber.trim().toUpperCase(),
    isDefault: options?.isDefault ?? false,
  };
}

export function toPassenger(traveler: SavedTravelerInput) {
  return {
    title: traveler.title,
    given_name: traveler.givenName,
    family_name: traveler.familyName,
    gender: traveler.gender,
    born_on: traveler.dateOfBirth,
    email: traveler.email,
    phone_number: traveler.phone,
  };
}

export function buildIdentityDocument(requirements: BookingRequirements) {
  const number = requirements.passportNumber.trim().replace(/\s/g, "").toUpperCase();
  if (!number || !requirements.passportExpiry || !requirements.passportIssuingCountry) return null;

  return {
    type: "passport" as const,
    number,
    expires_on: requirements.passportExpiry,
    issuing_country_code: requirements.passportIssuingCountry,
  };
}
