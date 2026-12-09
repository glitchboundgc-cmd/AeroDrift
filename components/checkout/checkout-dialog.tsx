"use client";

import { ArrowRight, Check, CheckCircle2, CircleAlert, CreditCard, Pencil, ShieldCheck, X } from "lucide-react";
import type { BagAncillary, PassengerAncillaries } from "../../lib/duffel-ancillaries";
import type { Flight } from "../../lib/flight-types";
import { usePresence } from "../ui/use-presence";
import { SearchableCountrySelect } from "../ui/searchable-country-select";
import { SeatAndBagSelector } from "../travel/seat-and-bag-selector";
import { PlaneLoader } from "../ui/plane-loader";

export type CheckoutBilling = {
  line1: string;
  line2: string;
  city: string;
  postalCode: string;
  country: string;
};

export type CheckoutPaymentMethod = {
  id: string;
  provider: string;
  label: string;
  detail: string;
};

type CheckoutPassenger = {
  title?: string;
  given_name: string;
  family_name: string;
  email: string;
};

type CheckoutDialogProps = {
  open: boolean;
  flight: Flight;
  dateLabel: string;
  passengers: CheckoutPassenger[];
  documentReady: boolean;
  passengerLabels: string[];
  ancillaryStatus: "idle" | "loading" | "ready" | "error";
  ancillaryPassengers: PassengerAncillaries[];
  bagOptions: BagAncillary[];
  selectedSeatIds: Record<number, string>;
  selectedBagQuantities: Record<string, number>;
  ancillaryMessage: string;
  onSeatChange: (index: number, id: string) => void;
  onBagQuantityChange: (id: string, quantity: number) => void;
  baseFare: number;
  ancillaryTotal: number;
  orderTotal: number;
  currency: string;
  selectedSeatDesignators: string[];
  selectedBagCount: number;
  billing: CheckoutBilling;
  onBillingChange: (billing: CheckoutBilling) => void;
  billingError: string;
  paymentMethods: CheckoutPaymentMethod[];
  selectedPaymentMethod: string;
  onSelectPaymentMethod: (id: string) => void;
  locationStatus: string;
  paymentRegion: string;
  paymentNotice: string;
  checkoutError: string;
  isPaying: boolean;
  actionLabel: string;
  onClose: () => void;
  onContinue: () => void;
  onEditPassengers: () => void;
};

const formatMoney = (amount: number, currency = "USD") => {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

const fieldClass = "field-control mt-1.5";

const displayRoute = (value: string) => value.replace(/\s*->\s*/g, " → ");

export function CheckoutDialog({
  open,
  flight,
  dateLabel,
  passengers,
  documentReady,
  passengerLabels,
  ancillaryStatus,
  ancillaryPassengers,
  bagOptions,
  selectedSeatIds,
  selectedBagQuantities,
  ancillaryMessage,
  onSeatChange,
  onBagQuantityChange,
  baseFare,
  ancillaryTotal,
  orderTotal,
  currency,
  selectedSeatDesignators,
  selectedBagCount,
  billing,
  onBillingChange,
  billingError,
  paymentMethods,
  selectedPaymentMethod,
  onSelectPaymentMethod,
  locationStatus,
  paymentRegion,
  paymentNotice,
  checkoutError,
  isPaying,
  actionLabel,
  onClose,
  onContinue,
  onEditPassengers,
}: CheckoutDialogProps) {
  const presence = usePresence(open);
  const billingAddressReady = Boolean(
    billing.line1.trim()
    && billing.city.trim()
    && billing.postalCode.trim()
    && /^[A-Z]{2}$/i.test(billing.country),
  );
  const paymentMethodReady = paymentMethods.some((method) => method.id === selectedPaymentMethod);
  const canContinue = documentReady && billingAddressReady && paymentMethodReady && !isPaying;

  if (!presence.mounted) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-title"
      data-state={presence.state}
      className="dialog-overlay fixed inset-0 z-[60] overflow-y-auto bg-forest-deep/55 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        data-state={presence.state}
        className="dialog-panel mx-auto my-3 w-full max-w-6xl overflow-hidden rounded-2xl border border-line bg-canvas shadow-[0_30px_100px_rgba(11,32,25,0.28)] sm:my-6"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line bg-paper px-5 py-5 sm:px-7">
          <div className="min-w-0">
            <p className="eyebrow">Checkout</p>
            <h2 id="checkout-title" className="mt-1.5 font-display text-3xl font-bold tracking-[-0.05em] text-ink sm:text-[34px]">
              Review and payment
            </h2>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span className="font-semibold text-ink">{flight.airline}</span>
              <span aria-hidden="true">·</span>
              <span>{displayRoute(flight.route)}</span>
              <span aria-hidden="true">·</span>
              <span>{dateLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{passengers.length} {passengers.length === 1 ? "traveler" : "travelers"}</span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Close checkout"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
          >
            <X aria-hidden="true" size={19} />
          </button>
        </header>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-7 px-5 py-6 sm:px-7">
            <section aria-labelledby="traveler-details-title">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="eyebrow">Step 1</p>
                  <h3 id="traveler-details-title" className="mt-1 font-display text-xl font-bold tracking-[-0.04em] text-ink">
                    Traveler details
                  </h3>
                </div>
                <button type="button" onClick={onEditPassengers} className="btn-quiet text-xs">
                  <Pencil aria-hidden="true" size={13} />
                  Edit
                </button>
              </div>

              <ul className="mt-3 divide-y divide-line border-y border-line">
                {passengers.map((passenger, index) => (
                  <li key={`${passenger.given_name}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">
                        {passenger.title === "ms" ? "Ms" : "Mr"} {passenger.given_name} {passenger.family_name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted">{passenger.email}</span>
                    </span>
                    <span className={`flex items-center gap-1.5 text-[11px] font-semibold ${documentReady ? "text-success" : "text-danger"}`}>
                      {documentReady
                        ? <CheckCircle2 aria-hidden="true" size={14} />
                        : <CircleAlert aria-hidden="true" size={14} />}
                      {documentReady ? "Checks passed" : "Review required"}
                    </span>
                  </li>
                ))}
              </ul>
              <p id="traveler-validation-status" role="status" aria-live="polite" className={`mt-3 text-xs leading-5 ${documentReady ? "text-success" : "text-danger"}`}>
                {documentReady
                  ? `All ${passengers.length} traveler${passengers.length === 1 ? "" : "s"} passed required completeness, format, and expiry checks.`
                  : "Traveler details are checked as you edit. Complete all required details before continuing to payment."}
              </p>
            </section>

            <section aria-labelledby="seats-bags-title" className="border-t border-line pt-6">
              <p className="eyebrow">Step 2</p>
              <h3 id="seats-bags-title" className="mt-1 font-display text-xl font-bold tracking-[-0.04em] text-ink">
                Seats and bags
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted">
                Optional paid seats and extra bags. One seat can only be assigned to one traveler.
              </p>
              <SeatAndBagSelector
                passengerLabels={passengerLabels}
                status={ancillaryStatus}
                passengers={ancillaryPassengers}
                bags={bagOptions}
                selectedSeatIds={selectedSeatIds}
                selectedBagQuantities={selectedBagQuantities}
                message={ancillaryMessage}
                onSeatChange={onSeatChange}
                onBagQuantityChange={onBagQuantityChange}
              />
            </section>

            <section aria-labelledby="billing-title" className="border-t border-line pt-6">
              <p className="eyebrow">Step 3</p>
              <h3 id="billing-title" className="mt-1 font-display text-xl font-bold tracking-[-0.04em] text-ink">
                Billing address
              </h3>
              <p className="mt-1 text-xs leading-5 text-muted">
                Use a real billing address. Card and wallet details are entered and validated by the payment provider; AeroDrift never stores them.
              </p>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="text-[11px] font-bold text-ink">Address line 1</span>
                  <input
                    value={billing.line1}
                    onChange={(event) => onBillingChange({ ...billing, line1: event.target.value })}
                    className={fieldClass}
                    autoComplete="address-line1"
                    required
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="text-[11px] font-bold text-ink">
                    Address line 2 <span className="font-normal text-muted">Optional</span>
                  </span>
                  <input
                    value={billing.line2}
                    onChange={(event) => onBillingChange({ ...billing, line2: event.target.value })}
                    className={fieldClass}
                    autoComplete="address-line2"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-bold text-ink">City</span>
                  <input
                    value={billing.city}
                    onChange={(event) => onBillingChange({ ...billing, city: event.target.value })}
                    className={fieldClass}
                    autoComplete="address-level2"
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-bold text-ink">Postal code</span>
                  <input
                    value={billing.postalCode}
                    onChange={(event) => onBillingChange({ ...billing, postalCode: event.target.value })}
                    className={fieldClass}
                    autoComplete="postal-code"
                    required
                  />
                </label>
                <label htmlFor="checkout-billing-country" className="block sm:col-span-2">
                  <span className="text-[11px] font-bold text-ink">Country</span>
                  <SearchableCountrySelect
                    id="checkout-billing-country"
                    label="Billing country"
                    value={billing.country}
                    onChange={(country) => onBillingChange({ ...billing, country })}
                    required
                    className={fieldClass}
                  />
                </label>
              </div>
              {billingError && <p role="alert" className="mt-2 text-xs font-semibold text-danger">{billingError}</p>}
            </section>
          </div>

          <aside className="border-t border-line bg-paper px-5 py-6 sm:px-6 lg:border-l lg:border-t-0">
            <p className="eyebrow">Your trip</p>
            <div className="mt-3 flex items-center gap-3">
              <span className="font-mono text-sm font-semibold tracking-[0.08em] text-ink">{displayRoute(flight.route)}</span>
            </div>
            <p className="mt-1 text-xs text-muted">{dateLabel} · {passengers.length} {passengers.length === 1 ? "traveler" : "travelers"}</p>

            <dl className="mt-5 space-y-2.5 border-y border-line py-4 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">Fare</dt>
                <dd className="font-semibold tabular-nums text-ink">{formatMoney(baseFare, currency)}</dd>
              </div>
              {ancillaryTotal > 0 && (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted">Seats and bags</dt>
                  <dd className="font-semibold tabular-nums text-ink">+{formatMoney(ancillaryTotal, currency)}</dd>
                </div>
              )}
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">Seats</dt>
                <dd className="text-right text-ink">{selectedSeatDesignators.length > 0 ? selectedSeatDesignators.join(", ") : "Airline assigned"}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">Extra bags</dt>
                <dd className="text-right text-ink">{selectedBagCount > 0 ? selectedBagCount : "None"}</dd>
              </div>
            </dl>

            <div className="flex items-end justify-between gap-3 pt-4">
              <div>
                <p className="eyebrow">Total due</p>
                <p className="mt-1 font-display text-[32px] font-bold leading-none tracking-[-0.06em] text-ink">
                  {formatMoney(orderTotal, currency)}
                </p>
              </div>
              <span className="text-right text-[10px] leading-4 text-muted">Taxes<br />included</span>
            </div>

            <div className="mt-5 border-t border-line pt-4">
              <div className="flex items-center gap-2">
                <CreditCard aria-hidden="true" size={15} className="text-forest" />
                <p className="text-xs font-bold text-ink">Payment method</p>
              </div>
              <p className="mt-1 text-[11px] leading-4 text-muted">{locationStatus} for {paymentRegion}</p>

              <div className="mt-3 space-y-2">
                {paymentMethods.map((method) => {
                  const isSelected = selectedPaymentMethod === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelectPaymentMethod(method.id)}
                      className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition ${
                        isSelected ? "border-forest bg-surface-muted" : "border-line bg-surface hover:border-line-strong"
                      }`}
                    >
                      <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${isSelected ? "border-forest" : "border-line-strong"}`}>
                        {isSelected && <span className="h-2 w-2 rounded-full bg-forest" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-ink">{method.provider}</span>
                        <span className="mt-0.5 block text-[10px] leading-4 text-muted">{method.label} · {method.detail}</span>
                      </span>
                      {isSelected && <Check aria-hidden="true" size={14} className="ml-auto mt-0.5 shrink-0 text-forest" />}
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 flex items-start gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 text-[10px] leading-4 text-muted">
                <ShieldCheck aria-hidden="true" size={14} className="mt-0.5 shrink-0 text-forest" />
                Enter passport details exactly as shown on a valid, unexpired document. Form checks can catch missing or malformed details, but do not authenticate a passport. Live Stripe card checkout may also require Stripe Identity verification.
              </p>
            </div>

            {checkoutError && (
              <p role="alert" className="mt-3 rounded-lg border border-danger/25 bg-[#fbeeea] px-3 py-2 text-[11px] leading-4 text-danger">
                {checkoutError}
              </p>
            )}

            <p className="mt-3 text-[10px] leading-4 text-muted">{paymentNotice}</p>
            {!documentReady && (
              <p role="alert" className="mt-3 rounded-lg border border-danger/25 bg-[#fbeeea] px-3 py-2 text-[11px] leading-4 text-danger">
                Review traveler names, contact information, and passport details before continuing to payment.
              </p>
            )}
            {!billingAddressReady && (
              <p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-4 text-amber-900">
                Complete the billing address, city, postal code, and country. Payment stays unavailable until these fields are valid.
              </p>
            )}

            <button
              type="button"
              disabled={!canContinue}
              aria-describedby="traveler-validation-status"
              onClick={onContinue}
              className="btn-primary mt-4 w-full disabled:cursor-not-allowed disabled:opacity-50 disabled:grayscale"
            >
              {isPaying && <PlaneLoader size={22} decorative />}
              {actionLabel}
              {!isPaying && <ArrowRight aria-hidden="true" size={14} />}
            </button>

            <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-muted">
              <ShieldCheck aria-hidden="true" size={13} className="text-forest" />
              Secure checkout · No card details stored by AeroDrift
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
