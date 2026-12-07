import type { BaggagePreference, SavedTravelerInput, SavedTravelerRecord, SeatPreference } from "./traveler-records";
import {
  BAGGAGE_PREFERENCE_IDS,
  LEGACY_SAVED_TRAVELER_STORAGE_KEY,
  MAX_SAVED_TRAVELERS,
  SAVED_TRAVELER_STORAGE_KEY,
  SEAT_PREFERENCE_IDS,
} from "./traveler-records";

const isBrowser = () => typeof window !== "undefined";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const text = (value: unknown) => (typeof value === "string" ? value : "");

function asRecord(value: unknown): SavedTravelerRecord | null {
  if (!isRecord(value) || typeof value.id !== "string") return null;

  return {
    id: value.id,
    label: text(value.label),
    title: value.title === "ms" ? "ms" : "mr",
    givenName: text(value.givenName),
    familyName: text(value.familyName),
    gender: value.gender === "f" ? "f" : "m",
    dateOfBirth: text(value.dateOfBirth),
    nationality: text(value.nationality),
    countryOfResidence: text(value.countryOfResidence),
    email: text(value.email),
    phone: text(value.phone),
    passportNumber: text(value.passportNumber),
    passportExpiry: text(value.passportExpiry),
    passportIssuingCountry: text(value.passportIssuingCountry),
    knownTravelerNumber: text(value.knownTravelerNumber),
    seatPreference: (typeof value.seatPreference === "string" && SEAT_PREFERENCE_IDS.has(value.seatPreference)
      ? value.seatPreference
      : "no-preference") as SeatPreference,
    baggagePreference: (typeof value.baggagePreference === "string" && BAGGAGE_PREFERENCE_IDS.has(value.baggagePreference)
      ? value.baggagePreference
      : "no-preference") as BaggagePreference,
    loyaltyProgram: text(value.loyaltyProgram),
    loyaltyNumber: text(value.loyaltyNumber),
    isDefault: value.isDefault === true,
    source: "device",
  };
}

function parseStoredRecords(raw: string | null) {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(asRecord).filter((record): record is SavedTravelerRecord => Boolean(record)).slice(0, MAX_SAVED_TRAVELERS);
  } catch {
    return [];
  }
}

export function readDeviceTravelers(): SavedTravelerRecord[] {
  if (!isBrowser()) return [];

  const current = parseStoredRecords(window.localStorage.getItem(SAVED_TRAVELER_STORAGE_KEY));
  if (current.length > 0) return current;

  // Carry device-saved travelers across the AeroDrift rename.
  const legacy = parseStoredRecords(window.localStorage.getItem(LEGACY_SAVED_TRAVELER_STORAGE_KEY));
  if (legacy.length > 0) {
    writeDeviceTravelers(legacy);
    window.localStorage.removeItem(LEGACY_SAVED_TRAVELER_STORAGE_KEY);
  }

  return legacy;
}

export function writeDeviceTravelers(travelers: SavedTravelerRecord[]) {
  if (!isBrowser()) return;

  try {
    window.localStorage.setItem(SAVED_TRAVELER_STORAGE_KEY, JSON.stringify(travelers.slice(0, MAX_SAVED_TRAVELERS)));
  } catch {
    // Storage can be unavailable in private mode; the booking still keeps the typed values.
  }
}

export function upsertDeviceTraveler(
  input: SavedTravelerInput,
  existingId?: string,
): { travelers: SavedTravelerRecord[]; traveler: SavedTravelerRecord } {
  const current = readDeviceTravelers();
  const id = existingId && current.some((traveler) => traveler.id === existingId)
    ? existingId
    : `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const isFirst = current.length === 0;
  const makeDefault = input.isDefault || isFirst || !current.some((traveler) => traveler.isDefault);
  const record: SavedTravelerRecord = { ...input, id, isDefault: makeDefault, source: "device" };

  const next = current.some((traveler) => traveler.id === id)
    ? current.map((traveler) => (traveler.id === id ? record : { ...traveler, isDefault: makeDefault ? false : traveler.isDefault }))
    : [...current, record];

  const trimmed = next.slice(0, MAX_SAVED_TRAVELERS);
  writeDeviceTravelers(trimmed);
  return {
    travelers: trimmed,
    traveler: trimmed.find((traveler) => traveler.id === id) || record,
  };
}

export function removeDeviceTraveler(id: string): SavedTravelerRecord[] {
  const next = readDeviceTravelers().filter((traveler) => traveler.id !== id);
  if (next.length > 0 && !next.some((traveler) => traveler.isDefault)) next[0] = { ...next[0], isDefault: true };
  writeDeviceTravelers(next);
  return next;
}
