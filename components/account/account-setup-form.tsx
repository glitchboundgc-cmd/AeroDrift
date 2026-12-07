"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AccountIdentity, AccountSetupResponse, TravelerProfileValues } from "../../lib/account-profile";
import { normalizePhone } from "../../lib/account-profile";
import { COUNTRY_OPTIONS, TRAVEL_STYLES, type TravelStyle } from "../../lib/profile-options";
import { DestinationCombobox } from "./destination-combobox";
import { PlaneLoader } from "../ui/plane-loader";
import { ErrorSummary } from "./error-summary";
import { FieldLabel } from "./field-label";
import { InlineFieldError } from "./inline-field-error";
import { IdentitySummary } from "./identity-summary";
import { AccountSignOutButton } from "./account-sign-out-button";
import { SetupRouteSection } from "./setup-route-section";
import { TravelStyleOption } from "./travel-style-option";

type AccountSetupFormProps = {
  identity: AccountIdentity;
  initialValues: TravelerProfileValues;
  callbackUrl: string;
  loadNotice?: string;
  layout?: "page" | "embedded";
};

type FieldErrors = Record<string, string>;

function validate(values: TravelerProfileValues): FieldErrors {
  const errors: FieldErrors = {};
  const phone = normalizePhone(values.phone);

  if (!values.homeCountryCode) errors.homeCountryCode = "Choose your home country.";
  if (!/^\+\d{10,15}$/.test(phone)) errors.phone = "Enter a valid phone number, including country code.";
  if (values.favoriteDestinations.length > 8) errors.favoriteDestinations = "Choose no more than 8 destinations.";
  if (values.favoriteDestinations.some((destination) => destination.length > 80)) errors.favoriteDestinations = "Each destination must be 80 characters or fewer.";
  if (values.travelStyles.length === 0) errors.travelStyles = "Choose at least one travel style.";

  return errors;
}

export function AccountSetupForm({ identity, initialValues, callbackUrl, loadNotice, layout = "page" }: AccountSetupFormProps) {
  const isEmbedded = layout === "embedded";
  const router = useRouter();
  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<TravelerProfileValues>({
    phone: initialValues.phone,
    homeCountryCode: initialValues.homeCountryCode,
    favoriteDestinations: [...initialValues.favoriteDestinations],
    travelStyles: [...initialValues.travelStyles],
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [status, setStatus] = useState("");

  const updateValues = (nextValues: Partial<TravelerProfileValues>) => {
    setValues((current) => ({ ...current, ...nextValues }));
    setErrors((current) => {
      const next = { ...current };
      Object.keys(nextValues).forEach((key) => delete next[key]);
      return next;
    });
  };

  const toggleTravelStyle = (style: TravelStyle) => {
    const travelStyles = values.travelStyles.includes(style)
      ? values.travelStyles.filter((item) => item !== style)
      : [...values.travelStyles, style];
    updateValues({ travelStyles });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationErrors = validate(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setStatus("Please check the highlighted fields.");
      window.setTimeout(() => errorSummaryRef.current?.focus(), 0);
      return;
    }

    setIsSaving(true);
    setStatus("Saving profile…");

    try {
      const response = await fetch("/api/account/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          phone: normalizePhone(values.phone),
        }),
      });
      const result = await response.json() as AccountSetupResponse;

      if (!response.ok || !result.ok) {
        const nextErrors = result.ok ? {} : result.fieldErrors || { form: result.error };
        setErrors(nextErrors);
        setStatus(result.ok ? "We couldn’t save your profile. Your entries are still here—please try again." : result.error);
        window.setTimeout(() => errorSummaryRef.current?.focus(), 0);
        return;
      }

      setStatus("Profile saved. Continuing…");
      router.replace(callbackUrl);
    } catch {
      setStatus("We couldn’t save your profile. Your entries are still here—please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className={isEmbedded ? "text-[#1d2928]" : "min-h-screen bg-[#dce9de] text-[#1d2928]"}>
      {!isEmbedded && (
        <header className="flex min-h-16 items-center justify-between border-b border-[#c8d4ca]/80 px-5 sm:px-8">
          <Link href="/" className="font-display text-xl font-bold tracking-[-0.04em] text-[#245943] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2">AeroDrift.</Link>
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">Account setup</span>
            <AccountSignOutButton />
          </div>
        </header>
      )}

      <div className={isEmbedded ? "" : "mx-auto grid w-full max-w-[1120px] gap-8 px-5 py-8 sm:px-8 md:py-12 lg:grid-cols-[280px_minmax(0,720px)] lg:gap-10"}>
        {!isEmbedded && (
          <aside className="lg:sticky lg:top-8 lg:self-start">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e76f51]">Your travel profile</p>
            <h1 className="mt-3 font-display text-[32px] font-bold leading-[1.05] tracking-[-0.05em] text-[#1d2928] md:text-[42px]">Set up your traveler profile</h1>
            <p className="mt-5 max-w-[38ch] text-[15px] leading-6 text-[#718078]">Your email is linked to this account. Add a few details about where you&apos;re based and how you like to travel.</p>
            <IdentitySummary identity={identity} />
          </aside>
        )}

        <form id="profile-form" onSubmit={handleSubmit} aria-busy={isSaving} className={isEmbedded ? "" : "rounded-[28px] bg-[#f8f7f1] p-5 shadow-[0_25px_80px_rgba(38,65,51,0.18)] sm:p-8 md:p-10"}>
          <div className="mb-8 flex items-center justify-between gap-4 border-b border-[#c8d4ca] pb-5">
            <div>
              <p className="text-sm font-bold text-[#245943]">A few useful details</p>
              <p className="mt-1 text-xs leading-5 text-[#718078]">You can update these preferences any time.</p>
            </div>
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-[#718078] sm:block">AeroDrift / profile</span>
          </div>

          {loadNotice && (
            <p role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">
              {loadNotice}
            </p>
          )}

          <ErrorSummary ref={errorSummaryRef} errors={errors} />

          <SetupRouteSection number="01" title="Where you’re based">
            <div className="grid gap-5 sm:grid-cols-[1.1fr_1fr]">
              <div>
                <FieldLabel htmlFor="homeCountryCode">Home country</FieldLabel>
                <select
                  id="homeCountryCode"
                  value={values.homeCountryCode}
                  onChange={(event) => updateValues({ homeCountryCode: event.target.value })}
                  aria-invalid={Boolean(errors.homeCountryCode)}
                  aria-describedby={errors.homeCountryCode ? "homeCountryCode-error" : undefined}
                  className={`min-h-12 w-full rounded-xl border bg-white px-3 text-sm text-[#1d2928] outline-none transition focus:border-[#377d62] focus:ring-2 focus:ring-[#377d62]/25 ${errors.homeCountryCode ? "border-red-400" : "border-[#c8d4ca]"}`}
                >
                  <option value="">Choose a country</option>
                  {COUNTRY_OPTIONS.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
                </select>
                <InlineFieldError id="homeCountryCode-error" message={errors.homeCountryCode} />
              </div>
              <div>
                <FieldLabel htmlFor="phone">Phone number</FieldLabel>
                <input
                  id="phone"
                  type="tel"
                  autoComplete="tel"
                  value={values.phone}
                  onChange={(event) => updateValues({ phone: event.target.value })}
                  placeholder="+44 7700 900123"
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? "phone-error" : "phone-help"}
                  className={`min-h-12 w-full rounded-xl border bg-white px-3 text-sm text-[#1d2928] outline-none transition placeholder:text-[#a5b0aa] focus:border-[#377d62] focus:ring-2 focus:ring-[#377d62]/25 ${errors.phone ? "border-red-400" : "border-[#c8d4ca]"}`}
                />
                {!errors.phone && <p id="phone-help" className="mt-2 text-xs leading-5 text-[#718078]">Include your country code.</p>}
                <InlineFieldError id="phone-error" message={errors.phone} />
              </div>
            </div>
          </SetupRouteSection>

          <SetupRouteSection number="02" title="Favorite destinations">
            <FieldLabel htmlFor="destination-combobox">Favorite destinations <span className="ml-2 text-xs font-normal text-[#718078]">Optional</span></FieldLabel>
            <DestinationCombobox id="favoriteDestinations" value={values.favoriteDestinations} onChange={(favoriteDestinations) => updateValues({ favoriteDestinations })} error={errors.favoriteDestinations} />
          </SetupRouteSection>

          <SetupRouteSection number="03" title="How you like to travel" isLast>
            <fieldset>
              <legend className="text-sm leading-6 text-[#718078]">Select any that fit.</legend>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {TRAVEL_STYLES.map((style) => (
                  <TravelStyleOption
                    key={style.id}
                    style={style}
                    checked={values.travelStyles.includes(style.id)}
                    onChange={() => toggleTravelStyle(style.id)}
                  />
                ))}
              </div>
              <InlineFieldError id="travelStyles-error" message={errors.travelStyles} />
            </fieldset>
          </SetupRouteSection>

          <div className="mt-8 border-t border-[#c8d4ca] pt-8">
            {errors.form && <p role="alert" className="mb-4 text-sm font-semibold text-[#a34637]">{errors.form}</p>}
            <p className={isEmbedded ? "mb-3 text-xs font-semibold text-[#245943]" : "sr-only"} aria-live="polite">{status}</p>
            <button type="submit" disabled={isSaving} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#e76f51] px-5 text-sm font-bold text-white transition-colors hover:bg-[#d85f43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70 max-sm:w-full">
              {isSaving && <PlaneLoader size={22} decorative />}
              {isSaving ? "Saving profile…" : isEmbedded ? "Save preferences" : "Save and continue"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
