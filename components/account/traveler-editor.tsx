"use client";

import { useRef, useState } from "react";
import { COUNTRY_OPTIONS } from "../../lib/profile-options";
import type { SavedTravelerInput, SavedTravelerRecord, TravelerFieldErrors } from "../../lib/traveler-records";
import {
  BAGGAGE_PREFERENCES,
  EMPTY_SAVED_TRAVELER,
  SEAT_PREFERENCES,
  validateSavedTraveler,
} from "../../lib/traveler-records";
import { PlaneLoader } from "../ui/plane-loader";
import { ErrorSummary } from "./error-summary";
import { FieldLabel } from "./field-label";
import { InlineFieldError } from "./inline-field-error";

type TravelerEditorProps = {
  initial: SavedTravelerRecord | null;
  onSaved: (traveler: SavedTravelerRecord) => void;
  onCancel: () => void;
};

type ApiResponse = {
  traveler?: SavedTravelerRecord;
  error?: string;
  fieldErrors?: TravelerFieldErrors;
};

const inputClass = (hasError?: string) =>
  `min-h-12 w-full rounded-xl border bg-white px-3 text-sm text-[#1d2928] outline-none transition placeholder:text-[#a5b0aa] focus:border-[#377d62] focus:ring-2 focus:ring-[#377d62]/25 ${
    hasError ? "border-red-400" : "border-[#c8d4ca]"
  }`;

function toInput(traveler: SavedTravelerRecord | null): SavedTravelerInput {
  if (!traveler) return { ...EMPTY_SAVED_TRAVELER };

  return {
    label: traveler.label,
    title: traveler.title,
    givenName: traveler.givenName,
    familyName: traveler.familyName,
    gender: traveler.gender,
    dateOfBirth: traveler.dateOfBirth,
    nationality: traveler.nationality,
    countryOfResidence: traveler.countryOfResidence,
    email: traveler.email,
    phone: traveler.phone,
    passportNumber: traveler.passportNumber,
    passportExpiry: traveler.passportExpiry,
    passportIssuingCountry: traveler.passportIssuingCountry,
    knownTravelerNumber: traveler.knownTravelerNumber,
    seatPreference: traveler.seatPreference,
    baggagePreference: traveler.baggagePreference,
    loyaltyProgram: traveler.loyaltyProgram,
    loyaltyNumber: traveler.loyaltyNumber,
    isDefault: traveler.isDefault,
  };
}

function CountrySelect({
  id,
  label,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={inputClass(error)}
      >
        <option value="">Choose a country</option>
        {COUNTRY_OPTIONS.map((country) => (
          <option key={country.code} value={country.code}>{country.name}</option>
        ))}
      </select>
      <InlineFieldError id={`${id}-error`} message={error} />
    </div>
  );
}

export function TravelerEditor({ initial, onSaved, onCancel }: TravelerEditorProps) {
  const summaryRef = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<SavedTravelerInput>(() => toInput(initial));
  const [errors, setErrors] = useState<TravelerFieldErrors>({});
  const [status, setStatus] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const updateValues = (patch: Partial<SavedTravelerInput>) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(patch).forEach((key) => delete next[key as keyof TravelerFieldErrors]);
      return next;
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus("");

    const validated = validateSavedTraveler(values);
    if (!validated.ok) {
      setErrors(validated.fieldErrors);
      setStatus("Please check the highlighted fields.");
      window.setTimeout(() => summaryRef.current?.focus(), 0);
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch(
        initial ? `/api/account/travelers/${initial.id}` : "/api/account/travelers",
        {
          method: initial ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(validated.value),
        },
      );
      const result = await response.json() as ApiResponse;

      if (!response.ok || !result.traveler) {
        setErrors(result.fieldErrors || { form: result.error || "Traveler could not be saved." });
        setStatus(result.error || "Traveler could not be saved.");
        window.setTimeout(() => summaryRef.current?.focus(), 0);
        return;
      }

      onSaved(result.traveler);
    } catch {
      setStatus("Traveler could not be saved. Check your connection and try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form
      id="traveler-form"
      onSubmit={handleSubmit}
      aria-busy={isSaving}
      className="mt-6 rounded-2xl border border-[#dbe4da] bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-[-0.04em] text-[#1d2928]">
            {initial ? "Edit traveler" : "Add traveler"}
          </h2>
          <p className="mt-1 text-xs leading-5 text-[#718078]">Changes apply to future bookings.</p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 rounded-full px-3 text-xs font-bold text-[#245943] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
        >
          Cancel
        </button>
      </div>

      <ErrorSummary ref={summaryRef} errors={errors} formId="traveler-form" />

      <fieldset className="mt-5">
        <legend className="text-sm font-bold text-[#245943]">Ticket identity</legend>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FieldLabel htmlFor="label">Label <span className="ml-1 text-xs font-normal text-[#718078]">Optional</span></FieldLabel>
            <input
              id="label"
              type="text"
              aria-invalid={Boolean(errors.label)}
              aria-describedby={errors.label ? "label-error" : undefined}
              value={values.label}
              onChange={(event) => updateValues({ label: event.target.value })}
              placeholder="Myself"
              className={inputClass(errors.label)}
            />
            <InlineFieldError id="label-error" message={errors.label} />
          </div>

          <div>
            <FieldLabel htmlFor="title">Title</FieldLabel>
            <select
              id="title"
              aria-invalid={Boolean(errors.title)}
              aria-describedby={errors.title ? "title-error" : undefined}
              value={values.title}
              onChange={(event) => updateValues({ title: event.target.value as SavedTravelerInput["title"] })}
              className={inputClass(errors.title)}
            >
              <option value="mr">Mr</option>
              <option value="ms">Ms</option>
            </select>
            <InlineFieldError id="title-error" message={errors.title} />
          </div>

          <div>
            <FieldLabel htmlFor="gender">Gender</FieldLabel>
            <select
              id="gender"
              aria-invalid={Boolean(errors.gender)}
              aria-describedby={errors.gender ? "gender-error" : undefined}
              value={values.gender}
              onChange={(event) => updateValues({ gender: event.target.value as SavedTravelerInput["gender"] })}
              className={inputClass(errors.gender)}
            >
              <option value="m">Male</option>
              <option value="f">Female</option>
            </select>
            <InlineFieldError id="gender-error" message={errors.gender} />
          </div>

          <div>
            <FieldLabel htmlFor="givenName">Legal given name</FieldLabel>
            <input
              id="givenName"
              type="text"
              autoComplete="given-name"
              aria-invalid={Boolean(errors.givenName)}
              aria-describedby={errors.givenName ? "givenName-error" : undefined}
              value={values.givenName}
              onChange={(event) => updateValues({ givenName: event.target.value })}
              placeholder="As printed on the passport"
              className={inputClass(errors.givenName)}
            />
            <InlineFieldError id="givenName-error" message={errors.givenName} />
          </div>

          <div>
            <FieldLabel htmlFor="familyName">Legal family name</FieldLabel>
            <input
              id="familyName"
              type="text"
              autoComplete="family-name"
              aria-invalid={Boolean(errors.familyName)}
              aria-describedby={errors.familyName ? "familyName-error" : undefined}
              value={values.familyName}
              onChange={(event) => updateValues({ familyName: event.target.value })}
              placeholder="As printed on the passport"
              className={inputClass(errors.familyName)}
            />
            <InlineFieldError id="familyName-error" message={errors.familyName} />
          </div>

          <div>
            <FieldLabel htmlFor="dateOfBirth">Date of birth</FieldLabel>
            <input
              id="dateOfBirth"
              type="date"
              autoComplete="bday"
              aria-invalid={Boolean(errors.dateOfBirth)}
              aria-describedby={errors.dateOfBirth ? "dateOfBirth-error" : undefined}
              value={values.dateOfBirth}
              onChange={(event) => updateValues({ dateOfBirth: event.target.value })}
              className={inputClass(errors.dateOfBirth)}
            />
            <InlineFieldError id="dateOfBirth-error" message={errors.dateOfBirth} />
          </div>
        </div>
      </fieldset>

      <fieldset className="mt-7 border-t border-[#dfe6db] pt-5">
        <legend className="text-sm font-bold text-[#245943]">Nationality and residence</legend>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <CountrySelect
            id="nationality"
            label="Nationality"
            value={values.nationality}
            error={errors.nationality}
            onChange={(nationality) => updateValues({ nationality })}
          />
          <CountrySelect
            id="countryOfResidence"
            label="Country of residence"
            value={values.countryOfResidence}
            error={errors.countryOfResidence}
            onChange={(countryOfResidence) => updateValues({ countryOfResidence })}
          />
        </div>
      </fieldset>

      <fieldset className="mt-7 border-t border-[#dfe6db] pt-5">
        <legend className="text-sm font-bold text-[#245943]">Passport and screening</legend>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="passportNumber">Passport number</FieldLabel>
            <input
              id="passportNumber"
              type="text"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(errors.passportNumber)}
              aria-describedby={errors.passportNumber ? "passportNumber-error" : undefined}
              value={values.passportNumber}
              onChange={(event) => updateValues({ passportNumber: event.target.value })}
              placeholder="A12345678"
              className={inputClass(errors.passportNumber)}
            />
            <InlineFieldError id="passportNumber-error" message={errors.passportNumber} />
          </div>

          <div>
            <FieldLabel htmlFor="passportExpiry">Passport expiry</FieldLabel>
            <input
              id="passportExpiry"
              type="date"
              aria-invalid={Boolean(errors.passportExpiry)}
              aria-describedby={errors.passportExpiry ? "passportExpiry-error" : undefined}
              value={values.passportExpiry}
              onChange={(event) => updateValues({ passportExpiry: event.target.value })}
              className={inputClass(errors.passportExpiry)}
            />
            <InlineFieldError id="passportExpiry-error" message={errors.passportExpiry} />
          </div>

          <CountrySelect
            id="passportIssuingCountry"
            label="Issuing country"
            value={values.passportIssuingCountry}
            error={errors.passportIssuingCountry}
            onChange={(passportIssuingCountry) => updateValues({ passportIssuingCountry })}
          />

          <div>
            <FieldLabel htmlFor="knownTravelerNumber">Known Traveler Number <span className="ml-1 text-xs font-normal text-[#718078]">Optional</span></FieldLabel>
            <input
              id="knownTravelerNumber"
              type="text"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={Boolean(errors.knownTravelerNumber)}
              aria-describedby={errors.knownTravelerNumber ? "knownTravelerNumber-error" : undefined}
              value={values.knownTravelerNumber}
              onChange={(event) => updateValues({ knownTravelerNumber: event.target.value })}
              placeholder="TSA PreCheck or Global Entry"
              className={inputClass(errors.knownTravelerNumber)}
            />
            <InlineFieldError id="knownTravelerNumber-error" message={errors.knownTravelerNumber} />
          </div>
        </div>
      </fieldset>

      <fieldset className="mt-7 border-t border-[#dfe6db] pt-5">
        <legend className="text-sm font-bold text-[#245943]">Contact</legend>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <input
              id="email"
              type="email"
              autoComplete="email"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "email-error" : undefined}
              value={values.email}
              onChange={(event) => updateValues({ email: event.target.value })}
              placeholder="name@example.com"
              className={inputClass(errors.email)}
            />
            <InlineFieldError id="email-error" message={errors.email} />
          </div>

          <div>
            <FieldLabel htmlFor="phone">Phone</FieldLabel>
            <input
              id="phone"
              type="tel"
              autoComplete="tel"
              aria-invalid={Boolean(errors.phone)}
              value={values.phone}
              onChange={(event) => updateValues({ phone: event.target.value })}
              placeholder="+256701234567"
              aria-describedby={errors.phone ? "phone-error" : "phone-help"}
              className={inputClass(errors.phone)}
            />
            {!errors.phone && <p id="phone-help" className="mt-2 text-xs leading-5 text-[#718078]">Include the country code.</p>}
            <InlineFieldError id="phone-error" message={errors.phone} />
          </div>
        </div>
      </fieldset>

      <fieldset className="mt-7 border-t border-[#dfe6db] pt-5">
        <legend className="text-sm font-bold text-[#245943]">Travel preferences</legend>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="seatPreference">Seat preference</FieldLabel>
            <select
              id="seatPreference"
              value={values.seatPreference}
              onChange={(event) => updateValues({ seatPreference: event.target.value as SavedTravelerInput["seatPreference"] })}
              className={inputClass(errors.seatPreference)}
            >
              {SEAT_PREFERENCES.map((option) => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </select>
            <InlineFieldError id="seatPreference-error" message={errors.seatPreference} />
          </div>

          <div>
            <FieldLabel htmlFor="baggagePreference">Baggage</FieldLabel>
            <select
              id="baggagePreference"
              value={values.baggagePreference}
              onChange={(event) => updateValues({ baggagePreference: event.target.value as SavedTravelerInput["baggagePreference"] })}
              className={inputClass(errors.baggagePreference)}
            >
              {BAGGAGE_PREFERENCES.map((option) => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </select>
            <InlineFieldError id="baggagePreference-error" message={errors.baggagePreference} />
          </div>

          <div>
            <FieldLabel htmlFor="loyaltyProgram">Frequent flyer program <span className="ml-1 text-xs font-normal text-[#718078]">Optional</span></FieldLabel>
            <input
              id="loyaltyProgram"
              type="text"
              aria-invalid={Boolean(errors.loyaltyProgram)}
              aria-describedby={errors.loyaltyProgram ? "loyaltyProgram-error" : undefined}
              value={values.loyaltyProgram}
              onChange={(event) => updateValues({ loyaltyProgram: event.target.value })}
              placeholder="Kenya Airways Asante"
              className={inputClass(errors.loyaltyProgram)}
            />
            <InlineFieldError id="loyaltyProgram-error" message={errors.loyaltyProgram} />
          </div>

          <div>
            <FieldLabel htmlFor="loyaltyNumber">Membership number <span className="ml-1 text-xs font-normal text-[#718078]">Optional</span></FieldLabel>
            <input
              id="loyaltyNumber"
              type="text"
              autoComplete="off"
              aria-invalid={Boolean(errors.loyaltyNumber)}
              aria-describedby={errors.loyaltyNumber ? "loyaltyNumber-error" : undefined}
              value={values.loyaltyNumber}
              onChange={(event) => updateValues({ loyaltyNumber: event.target.value })}
              className={inputClass(errors.loyaltyNumber)}
            />
            <InlineFieldError id="loyaltyNumber-error" message={errors.loyaltyNumber} />
          </div>
        </div>
      </fieldset>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#dfe6db] pt-5">
        <label className="flex items-start gap-2 text-xs leading-5 text-[#718078]">
          <input
            type="checkbox"
            checked={values.isDefault}
            onChange={(event) => updateValues({ isDefault: event.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-[#a8b7aa] text-[#245943] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
          />
          <span>Use as default for booking forms</span>
        </label>

        <p className="sr-only" aria-live="polite">{status}</p>

        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#e76f51] px-5 text-sm font-bold text-white transition-colors hover:bg-[#d85f43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 max-sm:w-full"
        >
          {isSaving && <PlaneLoader size={22} decorative />}
          {isSaving ? "Saving traveler…" : "Save traveler"}
        </button>
      </div>

      {status && <p role="alert" className="mt-3 text-sm font-semibold text-[#a34637]">{status}</p>}
    </form>
  );
}
