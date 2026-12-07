import type { SavedTraveler } from "@prisma/client";
import type {
  BaggagePreference,
  SavedTravelerRecord,
  SeatPreference,
  TravelerGender,
  TravelerTitle,
} from "./traveler-records";

export function toSavedTravelerRecord(traveler: SavedTraveler): SavedTravelerRecord {
  return {
    id: traveler.id,
    label: traveler.label || "",
    title: (traveler.title === "ms" ? "ms" : "mr") as TravelerTitle,
    givenName: traveler.givenName,
    familyName: traveler.familyName,
    gender: (traveler.gender === "f" ? "f" : "m") as TravelerGender,
    dateOfBirth: traveler.dateOfBirth,
    nationality: traveler.nationality,
    countryOfResidence: traveler.countryOfResidence,
    email: traveler.email,
    phone: traveler.phone,
    passportNumber: traveler.passportNumber,
    passportExpiry: traveler.passportExpiry,
    passportIssuingCountry: traveler.passportIssuingCountry,
    knownTravelerNumber: traveler.knownTravelerNumber || "",
    seatPreference: (traveler.seatPreference || "no-preference") as SeatPreference,
    baggagePreference: (traveler.baggagePreference || "no-preference") as BaggagePreference,
    loyaltyProgram: traveler.loyaltyProgram || "",
    loyaltyNumber: traveler.loyaltyNumber || "",
    isDefault: traveler.isDefault,
    source: "account",
  };
}
