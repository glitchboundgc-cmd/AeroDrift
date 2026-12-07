"use client";

import { UserRound, X } from "lucide-react";
import { useEffect } from "react";
import { FieldLabel } from "../account/field-label";
import { COUNTRY_OPTIONS } from "../../lib/profile-options";
import type { BookingRequirements, SavedTravelerRecord } from "../../lib/traveler-records";
import { PlaneLoader } from "../ui/plane-loader";
import {
  BAGGAGE_PREFERENCES,
  EMPTY_BOOKING_REQUIREMENTS,
  SEAT_PREFERENCES,
} from "../../lib/traveler-records";
import { usePresence } from "../ui/use-presence";
import { SavedTravelerControls } from "./saved-traveler-controls";

export type BookingPassenger = {
  title: "mr" | "ms";
  given_name: string;
  family_name: string;
  gender: "m" | "f";
  born_on: string;
  email: string;
  phone_number: string;
};

type BookingRequirementsDialogProps = {
  open: boolean;
  onClose: () => void;
  onSubmit: () => void;
  passengers: BookingPassenger[];
  requirements: BookingRequirements[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onPassengerChange: (patch: Partial<BookingPassenger>) => void;
  onRequirementsChange: (patch: Partial<BookingRequirements>) => void;
  onCopyFromFirst: () => void;
  savedTravelers: SavedTravelerRecord[];
  selectedTravelerId: string;
  onSelectTraveler: (id: string) => void;
  authenticated: boolean;
  saveDetails: boolean;
  onSaveDetailsChange: (value: boolean) => void;
  notice: string;
  error: string;
  isSubmitting: boolean;
  suggestedAreaCode: string;
};

const EMPTY_PASSENGER: BookingPassenger = {
  title: "mr",
  given_name: "",
  family_name: "",
  gender: "m",
  born_on: "",
  email: "",
  phone_number: "",
};

const inputClass = "field-control";

const travelerTabLabel = (passenger: BookingPassenger | undefined, index: number) => {
  const name = `${passenger?.given_name || ""} ${passenger?.family_name || ""}`.trim();
  return name || `Traveler ${index + 1}`;
};

export function BookingRequirementsDialog({
  open,
  onClose,
  onSubmit,
  passengers,
  requirements,
  activeIndex,
  onActiveIndexChange,
  onPassengerChange,
  onRequirementsChange,
  onCopyFromFirst,
  savedTravelers,
  selectedTravelerId,
  onSelectTraveler,
  authenticated,
  saveDetails,
  onSaveDetailsChange,
  notice,
  error,
  isSubmitting,
  suggestedAreaCode,
}: BookingRequirementsDialogProps) {
  const presence = usePresence(open);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, open]);

  if (!presence.mounted) return null;

  const safeIndex = Math.max(0, Math.min(activeIndex, passengers.length - 1));
  const passenger = passengers[safeIndex] || EMPTY_PASSENGER;
  const requirementsForPassenger = requirements[safeIndex] || EMPTY_BOOKING_REQUIREMENTS;
  const travelerCount = passengers.length;
  const isLead = safeIndex === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-requirements-title"
      data-state={presence.state}
      className="dialog-overlay fixed inset-0 z-[70] flex items-center justify-center bg-[#1d2928]/50 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
        onClick={(event) => event.stopPropagation()}
        data-state={presence.state}
        className="dialog-panel max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-canvas p-5 shadow-2xl sm:p-6"
      >
        <div className="sticky top-0 z-10 -mx-5 -mt-5 flex items-start justify-between gap-4 rounded-t-2xl bg-canvas px-5 pb-4 pt-5 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-6">
          <div>
            <p className="eyebrow text-coral-deep">Booking requirements</p>
            <h2 id="booking-requirements-title" className="mt-1.5 font-display text-3xl font-bold tracking-[-0.05em] text-ink">
              Passenger details
            </h2>
            <p className="mt-1 text-[11px] text-muted">
              {travelerCount === 1 ? "1 traveler" : `${travelerCount} travelers`} · traveler {safeIndex + 1} of {travelerCount}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close passenger details"
            onClick={onClose}
            className="min-h-9 min-w-9 rounded-full text-[#1d2928] transition hover:bg-[#eef5ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
          >
            <X aria-hidden="true" size={20} className="mx-auto" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-5 text-[#718078]">
          These details are sent to the airline. Payment credentials are entered with the payment provider and never stored.
        </p>

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700">
            {error}
          </p>
        )}

        {travelerCount > 1 && (
          <div className="mt-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">Travelers</p>
            <div role="tablist" aria-label="Travelers" className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {passengers.map((item, index) => (
                <button
                  key={index}
                  type="button"
                  role="tab"
                  aria-selected={index === safeIndex}
                  onClick={() => onActiveIndexChange(index)}
                  className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] ${
                    index === safeIndex
                      ? "border-[#377d62] bg-[#eef5ed] text-[#245943]"
                      : "border-[#dbe4da] bg-white text-[#718078] hover:border-[#a8c4ad]"
                  }`}
                >
                  <UserRound aria-hidden="true" size={14} />
                  {travelerTabLabel(item, index)}
                </button>
              ))}
            </div>
            {!isLead && (
              <button
                type="button"
                onClick={onCopyFromFirst}
                className="mt-2 text-xs font-bold text-[#245943] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
              >
                Copy contact and preferences from traveler 1
              </button>
            )}
          </div>
        )}

        <div className="mt-4">
          <SavedTravelerControls
            travelers={savedTravelers}
            selectedId={selectedTravelerId}
            onSelect={onSelectTraveler}
            authenticated={authenticated}
            saveDetails={saveDetails}
            onSaveDetailsChange={onSaveDetailsChange}
            notice={notice}
          />
          {travelerCount > 1 && (
            <p className="mt-2 text-xs leading-5 text-[#718078]">
              Saving applies to traveler 1 only. Other travelers are used for this booking.
            </p>
          )}
        </div>

        <fieldset className="mt-5">
          <legend className="text-sm font-bold text-[#245943]">Ticket identity</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="booking-title">Title</FieldLabel>
              <select
                id="booking-title"
                value={passenger.title}
                onChange={(event) => onPassengerChange({ title: event.target.value as BookingPassenger["title"] })}
                className={inputClass}
              >
                <option value="mr">Mr</option>
                <option value="ms">Ms</option>
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="booking-gender">Gender</FieldLabel>
              <select
                id="booking-gender"
                value={passenger.gender}
                onChange={(event) => onPassengerChange({ gender: event.target.value as BookingPassenger["gender"] })}
                className={inputClass}
              >
                <option value="m">Male</option>
                <option value="f">Female</option>
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="booking-given-name">Legal given name</FieldLabel>
              <input
                id="booking-given-name"
                type="text"
                autoComplete="given-name"
                value={passenger.given_name}
                onChange={(event) => onPassengerChange({ given_name: event.target.value })}
                placeholder="As printed on the passport"
                className={inputClass}
              />
            </div>
            <div>
              <FieldLabel htmlFor="booking-family-name">Legal family name</FieldLabel>
              <input
                id="booking-family-name"
                type="text"
                autoComplete="family-name"
                value={passenger.family_name}
                onChange={(event) => onPassengerChange({ family_name: event.target.value })}
                placeholder="As printed on the passport"
                className={inputClass}
              />
            </div>
            <div>
              <FieldLabel htmlFor="booking-date-of-birth">Date of birth</FieldLabel>
              <input
                id="booking-date-of-birth"
                type="date"
                autoComplete="bday"
                value={passenger.born_on}
                onChange={(event) => onPassengerChange({ born_on: event.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="mt-5 border-t border-[#dfe6db] pt-4">
          <legend className="text-sm font-bold text-[#245943]">Nationality and residence</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="booking-nationality">Nationality</FieldLabel>
              <select
                id="booking-nationality"
                value={requirementsForPassenger.nationality}
                onChange={(event) => onRequirementsChange({ nationality: event.target.value })}
                className={inputClass}
              >
                <option value="">Choose a country</option>
                {COUNTRY_OPTIONS.map((country) => (
                  <option key={country.code} value={country.code}>{country.name}</option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="booking-residence">Country of residence</FieldLabel>
              <select
                id="booking-residence"
                value={requirementsForPassenger.countryOfResidence}
                onChange={(event) => onRequirementsChange({ countryOfResidence: event.target.value })}
                className={inputClass}
              >
                <option value="">Choose a country</option>
                {COUNTRY_OPTIONS.map((country) => (
                  <option key={country.code} value={country.code}>{country.name}</option>
                ))}
              </select>
            </div>
          </div>
        </fieldset>

        <fieldset className="mt-5 border-t border-[#dfe6db] pt-4">
          <legend className="text-sm font-bold text-[#245943]">Contact</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="booking-email">Email</FieldLabel>
              <input
                id="booking-email"
                type="email"
                autoComplete="email"
                value={passenger.email}
                onChange={(event) => onPassengerChange({ email: event.target.value })}
                placeholder="name@example.com"
                className={inputClass}
              />
            </div>
            <div>
              <FieldLabel htmlFor="booking-phone">Phone</FieldLabel>
              <input
                id="booking-phone"
                type="tel"
                autoComplete="tel"
                value={passenger.phone_number}
                onChange={(event) => onPassengerChange({ phone_number: event.target.value })}
                placeholder={`${suggestedAreaCode}701234567`}
                aria-describedby="booking-phone-help"
                className={inputClass}
              />
              <p id="booking-phone-help" className="mt-1.5 text-xs leading-5 text-[#718078]">Include the country code.</p>
            </div>
          </div>
        </fieldset>

        <fieldset className="mt-5 border-t border-[#dfe6db] pt-4">
          <legend className="text-sm font-bold text-[#245943]">Passport and screening</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="booking-passport-number">Passport number</FieldLabel>
              <input
                id="booking-passport-number"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={requirementsForPassenger.passportNumber}
                onChange={(event) => onRequirementsChange({ passportNumber: event.target.value })}
                placeholder="A12345678"
                className={inputClass}
              />
            </div>
            <div>
              <FieldLabel htmlFor="booking-passport-expiry">Passport expiry</FieldLabel>
              <input
                id="booking-passport-expiry"
                type="date"
                value={requirementsForPassenger.passportExpiry}
                onChange={(event) => onRequirementsChange({ passportExpiry: event.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <FieldLabel htmlFor="booking-passport-country">Issuing country</FieldLabel>
              <select
                id="booking-passport-country"
                value={requirementsForPassenger.passportIssuingCountry}
                onChange={(event) => onRequirementsChange({ passportIssuingCountry: event.target.value })}
                className={inputClass}
              >
                <option value="">Choose a country</option>
                {COUNTRY_OPTIONS.map((country) => (
                  <option key={country.code} value={country.code}>{country.name}</option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="booking-ktn">
                Known Traveler Number <span className="ml-1 text-xs font-normal text-[#718078]">Optional</span>
              </FieldLabel>
              <input
                id="booking-ktn"
                type="text"
                autoComplete="off"
                spellCheck={false}
                value={requirementsForPassenger.knownTravelerNumber}
                onChange={(event) => onRequirementsChange({ knownTravelerNumber: event.target.value })}
                placeholder="TSA PreCheck or Global Entry"
                className={inputClass}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="mt-5 border-t border-[#dfe6db] pt-4">
          <legend className="text-sm font-bold text-[#245943]">Travel preferences</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="booking-seat">Seat preference</FieldLabel>
              <select
                id="booking-seat"
                value={requirementsForPassenger.seatPreference}
                onChange={(event) => onRequirementsChange({ seatPreference: event.target.value as BookingRequirements["seatPreference"] })}
                className={inputClass}
              >
                {SEAT_PREFERENCES.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="booking-baggage">Baggage</FieldLabel>
              <select
                id="booking-baggage"
                value={requirementsForPassenger.baggagePreference}
                onChange={(event) => onRequirementsChange({ baggagePreference: event.target.value as BookingRequirements["baggagePreference"] })}
                className={inputClass}
              >
                {BAGGAGE_PREFERENCES.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="booking-loyalty-program">
                Frequent flyer program <span className="ml-1 text-xs font-normal text-[#718078]">Optional</span>
              </FieldLabel>
              <input
                id="booking-loyalty-program"
                type="text"
                value={requirementsForPassenger.loyaltyProgram}
                onChange={(event) => onRequirementsChange({ loyaltyProgram: event.target.value })}
                placeholder="Kenya Airways Asante"
                className={inputClass}
              />
            </div>
            <div>
              <FieldLabel htmlFor="booking-loyalty-number">
                Membership number <span className="ml-1 text-xs font-normal text-[#718078]">Optional</span>
              </FieldLabel>
              <input
                id="booking-loyalty-number"
                type="text"
                autoComplete="off"
                value={requirementsForPassenger.loyaltyNumber}
                onChange={(event) => onRequirementsChange({ loyaltyNumber: event.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#e76f51] px-6 text-sm font-bold text-white transition hover:bg-[#d85f43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
        >
          {isSubmitting && <PlaneLoader size={22} decorative />}
          {isSubmitting ? "Saving details…" : "Continue to payment"}
        </button>
      </form>
    </div>
  );
}
