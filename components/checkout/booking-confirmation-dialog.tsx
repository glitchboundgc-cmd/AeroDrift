"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Download, ExternalLink, Mail, X } from "lucide-react";
import { useEffect, useState } from "react";
import { usePresence } from "../ui/use-presence";
import { PlaneLoader } from "../ui/plane-loader";

export type ConfirmationDetails = {
  bookingReference: string;
  orderId: string;
  airline: string;
  route: string;
  departure: string;
  arrival: string;
  passengerName: string;
  email: string;
  documentsAvailable: boolean;
  officialDocumentUrl: string;
  paymentProvider?: string;
  destinationCountry?: string;
  passengers?: { title?: string; given_name: string; family_name: string; email?: string }[];
  amount?: number;
  currency?: string;
  departureDate?: string;
  departureAt?: string;
  arrivalAt?: string;
  ancillarySnapshot?: {
    seats?: Array<{ designator: string; passengerIndex?: number }>;
    bags?: Array<{ name: string; quantity?: number }>;
  } | null;
};

type BookingConfirmationDialogProps = {
  open: boolean;
  confirmation: ConfirmationDetails | null;
  onClose: () => void;
  onDownload: () => void;
  isDownloading?: boolean;
  downloadError?: string;
};

const formatMoney = (amount: number, currency = "USD") => {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

const displayRoute = (value: string) => value.replace(/\s*->\s*/g, " → ");

const displayTime = (value: string) => value.replace(/^Approx\.\s*/i, "~").trim();

const displayDate = (value: string | undefined) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
};

const providerLabel = (value: string | undefined) => {
  if (!value) return "Confirmed";
  const labels: Record<string, string> = {
    applepay: "Apple Pay",
    paypal: "PayPal",
    stripe: "Stripe",
    flutterwave: "Flutterwave",
    paystack: "Paystack",
    razorpay: "Razorpay",
    payu: "PayU",
  };
  return labels[value] || value.charAt(0).toUpperCase() + value.slice(1);
};

export function BookingConfirmationDialog({
  open,
  confirmation: nextConfirmation,
  onClose,
  onDownload,
  isDownloading = false,
  downloadError = "",
}: BookingConfirmationDialogProps) {
  const [lastConfirmation, setLastConfirmation] = useState<ConfirmationDetails | null>(nextConfirmation);
  const presence = usePresence(open);

  // Retain the previous confirmation while the overlay animates out.
  if (nextConfirmation && nextConfirmation !== lastConfirmation) {
    setLastConfirmation(nextConfirmation);
  }
  const confirmation = nextConfirmation ?? lastConfirmation;
  const itineraryHref = confirmation?.destinationCountry && confirmation.departureDate
    ? `/itineraries?${new URLSearchParams({
        destination: confirmation.destinationCountry,
        startDate: confirmation.departureDate,
        days: "10",
      }).toString()}#itinerary-builder`
    : null;

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!presence.mounted || !confirmation) return null;

  const travelers = confirmation.passengers?.length
    ? confirmation.passengers
    : confirmation.passengerName
      ? [{ given_name: confirmation.passengerName, family_name: "", email: confirmation.email }]
      : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmation-title"
      data-state={presence.state}
      className="dialog-overlay fixed inset-0 z-[80] overflow-y-auto bg-forest-deep/55 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        data-state={presence.state}
        className="dialog-panel mx-auto my-3 w-full max-w-5xl overflow-hidden rounded-2xl border border-line bg-canvas shadow-[0_30px_100px_rgba(11,32,25,0.3)] sm:my-6"
        onClick={(event) => event.stopPropagation()}
      >
        <section className="relative bg-forest px-5 pb-7 pt-6 text-white sm:px-8">
          <button
            type="button"
            aria-label="Close confirmation"
            onClick={onClose}
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-lg text-white/75 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            <X aria-hidden="true" size={18} />
          </button>

          <p className="eyebrow text-gold">Booking confirmed</p>
          <div className="mt-3 flex flex-wrap items-start justify-between gap-4 pr-10">
            <div>
              <h2 id="confirmation-title" className="font-display text-[34px] font-bold leading-none tracking-[-0.055em] text-white sm:text-[40px]">
                Your trip is ready.
              </h2>
              <p className="mt-2 text-sm text-white/70">
                {confirmation.airline} · {displayRoute(confirmation.route)}
              </p>
            </div>
            <span className="tag tag-forest normal-case tracking-[0.12em]">
              Ref {confirmation.bookingReference}
            </span>
          </div>

          <div className="mt-6 grid gap-4 border-t border-white/15 pt-5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Departure</p>
              <p className="mt-1 font-mono text-2xl font-medium tracking-[-0.04em]">
                {confirmation.departure ? displayTime(confirmation.departure) : "—"}
              </p>
            </div>
            <div className="hidden items-center gap-3 sm:flex">
              <span className="h-px w-10 bg-white/25" />
              <ArrowRight aria-hidden="true" size={15} className="text-gold" />
              <span className="h-px w-10 bg-white/25" />
            </div>
            <div className="sm:text-right">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Arrival</p>
              <p className="mt-1 font-mono text-2xl font-medium tracking-[-0.04em]">
                {confirmation.arrival ? displayTime(confirmation.arrival) : "—"}
              </p>
            </div>
          </div>
        </section>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="px-5 py-6 sm:px-8">
            <p className="eyebrow">Travelers</p>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {travelers.length > 0 ? travelers.map((traveler, index) => (
                <li key={`${traveler.given_name}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-mint font-mono text-[10px] font-bold text-forest">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold text-ink">
                        {traveler.title === "ms" ? "Ms" : traveler.title === "mr" ? "Mr" : ""} {traveler.given_name} {traveler.family_name}
                      </span>
                      {traveler.email && <span className="mt-0.5 block text-xs text-muted">{traveler.email}</span>}
                    </span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-success">
                    <CheckCircle2 aria-hidden="true" size={13} />
                    Confirmed
                  </span>
                </li>
              )) : (
                <li className="py-3 text-sm text-muted">Traveler details are in the booking record.</li>
              )}
            </ul>

            <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-surface-muted px-4 py-3">
              <Mail aria-hidden="true" size={15} className="mt-0.5 shrink-0 text-forest" />
              <p className="text-xs leading-5 text-muted">
                A PDF ticket is emailed to each passenger using the address on the booking.
                The airline may send an additional confirmation.
              </p>
            </div>

            <dl className="mt-5 grid gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-xl border border-line bg-paper px-4 py-3">
                <dt className="eyebrow">Payment</dt>
                <dd className="mt-1 font-semibold text-ink">
                  {providerLabel(confirmation.paymentProvider)}
                </dd>
              </div>
              <div className="rounded-xl border border-line bg-paper px-4 py-3">
                <dt className="eyebrow">Documents</dt>
                <dd className="mt-1 font-semibold text-ink">
                  {confirmation.officialDocumentUrl ? "Official ticket issued" : "Itinerary in bookings"}
                </dd>
              </div>
            </dl>
          </div>

          <aside className="border-t border-line bg-paper px-5 py-6 sm:px-6 lg:border-l lg:border-t-0">
            <p className="eyebrow">Amount paid</p>
            <p className="mt-1 font-display text-[32px] font-bold leading-none tracking-[-0.06em] text-ink">
              {typeof confirmation.amount === "number"
                ? formatMoney(confirmation.amount, confirmation.currency || "USD")
                : "See booking"}
            </p>
            <p className="mt-1 text-[11px] leading-4 text-muted">
              {displayDate(confirmation.departureDate) ? `Departure ${displayDate(confirmation.departureDate)}` : "Departure date is in the itinerary"}
            </p>

            <div className="mt-5 space-y-2 border-t border-line pt-5">
              {confirmation.officialDocumentUrl && (
                <a
                  href={confirmation.officialDocumentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary w-full"
                >
                  Open airline ticket
                  <ExternalLink aria-hidden="true" size={14} />
                </a>
              )}
              <button
                type="button"
                onClick={onDownload}
                disabled={isDownloading}
                className={confirmation.officialDocumentUrl ? "btn-secondary w-full" : "btn-primary w-full"}
              >
                {isDownloading ? (
                  <PlaneLoader size={22} decorative />
                ) : (
                  <Download aria-hidden="true" size={14} />
                )}
                {isDownloading ? "Preparing PDF…" : "Download ticket (PDF)"}
              </button>
              {downloadError && (
                <p role="alert" className="text-[11px] leading-4 text-danger">{downloadError}</p>
              )}
              <Link href="/Account/bookings" className="btn-secondary w-full">
                View booking
                <ArrowRight aria-hidden="true" size={14} />
              </Link>
              {itineraryHref && (
                <Link href={itineraryHref} className="btn-primary w-full">
                  Plan your itinerary
                  <ArrowRight aria-hidden="true" size={14} />
                </Link>
              )}
              <button type="button" onClick={onClose} className="btn-quiet w-full justify-center text-xs">
                Book another trip
              </button>
            </div>

            <p className="mt-4 text-[10px] leading-4 text-muted">
              Keep the booking reference. Changes and cancellations are handled by the airline.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
