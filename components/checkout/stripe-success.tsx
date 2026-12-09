"use client";

import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Mail,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { downloadTicketPdf } from "../../lib/download-ticket-pdf";
import { SiteFooter } from "../ui/site-footer";
import { SiteHeader } from "../ui/site-header";
import { PlaneLoader } from "../ui/plane-loader";
import { getTicketExpiryDate } from "../../lib/ticket-validity";
import { redirectToBookingMessage } from "../../lib/booking-messages";

type ConfirmedPassenger = {
  title: "mr" | "ms";
  given_name: string;
  family_name: string;
  email: string;
};

type ConfirmedBooking = {
  ok: true;
  orderId: string;
  bookingReference: string;
  alreadyCompleted: boolean;
  documents: Array<{ url?: string; download_url?: string }>;
  flight: {
    airline?: string;
    route?: string;
    departure?: string;
    arrival?: string;
    destinationCountry?: string;
  } | null;
  departureDate: string | null;
  amount: number;
  currency: string;
  passengers: ConfirmedPassenger[];
  ancillarySnapshot: {
    seats?: Array<{ designator: string; position: string; passengerIndex: number }>;
    bags?: Array<{ name: string; quantity?: number }>;
  } | null;
};

type LoadState = "loading" | "success" | "error" | "missing";

const formatMoney = (amount: number, currency: string) => {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: currency || "USD" }).format(amount);
  } catch {
    return `${currency || "USD"} ${amount.toFixed(2)}`;
  }
};

const formatDate = (value: string | null) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
};

const fullName = (passenger: ConfirmedPassenger) =>
  `${passenger.title === "ms" ? "Ms" : "Mr"} ${passenger.given_name} ${passenger.family_name}`.trim();

export function StripeSuccess({ sessionId, scope }: { sessionId: string; scope: string }) {
  const [state, setState] = useState<LoadState>(sessionId ? "loading" : "missing");
  const [booking] = useState<ConfirmedBooking | null>(null);
  const [error, setError] = useState("");
  const [isBookingUncertain, setIsBookingUncertain] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const itineraryHref = booking?.flight?.destinationCountry && booking.departureDate
    ? `/itineraries?${new URLSearchParams({
        destination: booking.flight.destinationCountry,
        startDate: booking.departureDate,
        days: "10",
      }).toString()}#itinerary-builder`
    : null;

  useEffect(() => {
    if (!sessionId) return;

    let cancelled = false;
    const controller = new AbortController();

    fetch(`/api/stripe/complete?_=${Date.now()}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ sessionId }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json() as ConfirmedBooking & { error?: string; uncertain?: boolean };
        if (cancelled) return;

        if (!response.ok || !result.ok) {
          if (response.status === 409 && attempt < 5) {
            window.setTimeout(() => {
              if (!cancelled) setAttempt((current) => current + 1);
            }, 2500);
            return;
          }
          const uncertain = result.uncertain === true;
          redirectToBookingMessage({
            status: uncertain ? "attention" : "failed",
            title: uncertain ? "Booking status needs checking" : "Flight booking was not completed",
            body: result.error || "The booking could not be confirmed.",
            reference: sessionId,
            scope,
          });
          return;
        }

        redirectToBookingMessage({
          status: "success",
          title: "Flight booking confirmed",
          body: "Your Stripe payment and flight booking were successful. View Bookings for your ticket.",
          route: result.flight?.route,
          reference: result.bookingReference,
          scope,
        });
      })
      .catch((fetchError: unknown) => {
        if (cancelled || (fetchError instanceof DOMException && fetchError.name === "AbortError")) return;
        redirectToBookingMessage({
          status: "attention",
          title: "Booking confirmation needs checking",
          body: "The confirmation could not be loaded. Check your connection and visit Bookings before trying again.",
          reference: sessionId,
          scope,
        });
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [attempt, scope, sessionId]);

  const retry = useCallback(() => {
    setState("loading");
    setError("");
    setIsBookingUncertain(false);
    setAttempt((current) => current + 1);
  }, []);

  const downloadTicket = async () => {
    if (!booking || isDownloading) return;
    setDownloadError("");
    setIsDownloading(true);

    try {
      await downloadTicketPdf({
        bookingReference: booking.bookingReference,
        orderId: booking.orderId,
        airline: booking.flight?.airline,
        route: booking.flight?.route,
        departureDate: booking.departureDate || undefined,
        departureTime: booking.flight?.departure,
        arrivalTime: booking.flight?.arrival,
        passengers: booking.passengers.map((passenger) => ({
          name: fullName(passenger),
          email: passenger.email,
        })),
        seats: booking.ancillarySnapshot?.seats?.map((seat) => ({
          designator: seat.designator,
          passengerIndex: seat.passengerIndex,
        })),
        bags: booking.ancillarySnapshot?.bags?.map((bag) => ({
          name: bag.name,
          quantity: bag.quantity,
        })),
        amount: booking.amount,
        currency: booking.currency,
        paymentProvider: "stripe",
        issuedAt: new Date().toISOString().slice(0, 10),
        expiresAt: getTicketExpiryDate(booking.departureDate),
      });
    } catch (downloadFailure) {
      setDownloadError(downloadFailure instanceof Error ? downloadFailure.message : "The ticket PDF could not be downloaded.");
    } finally {
      setIsDownloading(false);
    }
  };

  const officialDocumentUrl = booking?.documents.find((document) => document.url || document.download_url);
  const officialUrl = officialDocumentUrl?.url || officialDocumentUrl?.download_url || "";

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <SiteHeader active="bookings" />

      {state === "success" && booking ? (
        <main className="flex-1">
          <div className="mx-auto w-full max-w-[1100px] px-5 py-10 sm:px-8 sm:py-12">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Booking</p>
                <h1 className="mt-2 font-display text-[38px] font-bold leading-none tracking-[-0.055em] text-ink sm:text-[42px]">
                  Booking confirmed
                </h1>
                <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                  Payment received and the airline order is issued. Your documents are saved in this account.
                </p>
              </div>
              <Link href="/Account/bookings" className="btn-secondary">
                My bookings
                <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </div>

            <section className="mt-6 overflow-hidden rounded-2xl bg-forest text-white shadow-[0_16px_45px_rgba(23,55,44,0.16)]">
              <div className="px-5 pb-5 pt-6 sm:px-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="eyebrow text-gold">Booking confirmed</p>
                  <span className="tag tag-forest normal-case tracking-[0.12em]">
                    Ref {booking.bookingReference}
                  </span>
                </div>
                <h2 className="mt-3 font-display text-[34px] font-bold leading-none tracking-[-0.055em] text-white sm:text-[40px]">
                  Your trip is ready.
                </h2>
                <p className="mt-2 text-sm text-white/70">
                  {booking.flight?.airline || "Airline"} · {booking.flight?.route || "Confirmed itinerary"}
                </p>

                <div className="mt-6 grid gap-4 border-t border-white/15 pt-5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Departure</p>
                    <p className="mt-1 font-mono text-2xl font-medium tracking-[-0.04em]">{booking.flight?.departure || "—"}</p>
                    <p className="mt-1 text-[11px] text-white/60">{formatDate(booking.departureDate) || "See itinerary"}</p>
                  </div>
                  <div className="hidden items-center gap-3 sm:flex">
                    <span className="h-px w-10 bg-white/25" />
                    <ArrowRight aria-hidden="true" size={15} className="text-gold" />
                    <span className="h-px w-10 bg-white/25" />
                  </div>
                  <div className="sm:text-right">
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/40">Arrival</p>
                    <p className="mt-1 font-mono text-2xl font-medium tracking-[-0.04em]">{booking.flight?.arrival || "—"}</p>
                    <p className="mt-1 text-[11px] text-white/60">{booking.passengers.length} {booking.passengers.length === 1 ? "traveler" : "travelers"}</p>
                  </div>
                </div>
              </div>
            </section>

            <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
              <div className="space-y-6">
                <section className="panel-white p-5" aria-labelledby="confirmed-travelers">
                  <p className="eyebrow">Travelers</p>
                  <h2 id="confirmed-travelers" className="sr-only">Travelers</h2>
                  <ul className="mt-3 divide-y divide-line border-y border-line">
                    {booking.passengers.map((passenger, index) => (
                      <li key={`${passenger.given_name}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
                        <span className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-mint font-mono text-[10px] font-bold text-forest">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          <span>
                            <span className="block text-sm font-semibold text-ink">{fullName(passenger)}</span>
                            <span className="mt-0.5 block text-xs text-muted">{passenger.email}</span>
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 text-[11px] font-semibold text-success">
                          <CheckCircle2 aria-hidden="true" size={13} />
                          Confirmed
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <div className="grid gap-4 sm:grid-cols-2">
                  <section className="panel-white p-4" aria-labelledby="confirmed-payment">
                    <p className="eyebrow">Payment</p>
                    <h2 id="confirmed-payment" className="mt-1 text-sm font-bold text-ink">Stripe Checkout</h2>
                    <p className="mt-1 text-xs leading-5 text-muted">
                      {formatMoney(booking.amount, booking.currency)} paid. No card details are stored by AeroDrift.
                    </p>
                  </section>
                  <section className="panel-white p-4" aria-labelledby="confirmed-documents">
                    <p className="eyebrow">Documents</p>
                    <h2 id="confirmed-documents" className="mt-1 text-sm font-bold text-ink">
                      {officialUrl ? "Official ticket issued" : "Itinerary in bookings"}
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-muted">
                      {officialUrl ? "Open the airline ticket from the actions panel." : "The airline may issue documents separately."}
                    </p>
                    {getTicketExpiryDate(booking.departureDate) && (
                      <p className="mt-2 text-xs leading-5 text-muted">
                        AeroDrift ticket copy expires at 00:00 local time on {formatDate(getTicketExpiryDate(booking.departureDate) || null)}.
                      </p>
                    )}
                  </section>
                </div>

                <div className="flex items-start gap-2.5 rounded-xl bg-surface-muted px-4 py-3">
                  <Mail aria-hidden="true" size={15} className="mt-0.5 shrink-0 text-forest" />
                  <p className="text-xs leading-5 text-muted">
                    A PDF ticket is emailed to each passenger using the address on the booking.
                    Check the airline&apos;s check-in window before departure.
                  </p>
                </div>
              </div>

              <aside className="panel-white h-fit p-5">
                <p className="eyebrow">Amount paid</p>
                <p className="mt-1 font-display text-[34px] font-bold leading-none tracking-[-0.06em] text-ink">
                  {formatMoney(booking.amount, booking.currency)}
                </p>
                <p className="mt-1 text-[11px] text-muted">
                  {formatDate(booking.departureDate) || "Departure date in itinerary"}
                </p>

                <div className="mt-5 space-y-2 border-t border-line pt-5">
                  {officialUrl && (
                    <a
                      href={officialUrl}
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
                    onClick={() => { void downloadTicket(); }}
                    disabled={isDownloading}
                    className={officialUrl ? "btn-secondary w-full" : "btn-primary w-full"}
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
                </div>

                <p className="mt-4 flex items-start gap-1.5 text-[10px] leading-4 text-muted">
                  <ShieldCheck aria-hidden="true" size={13} className="mt-0.5 shrink-0 text-forest" />
                  Keep the booking reference. Changes and cancellations are handled by the airline.
                </p>
              </aside>
            </div>
          </div>
        </main>
      ) : (
        <main className="flex flex-1 items-center justify-center px-5 py-12">
          <section className="w-full max-w-md rounded-2xl border border-line bg-paper p-6 sm:p-8">
            {state === "missing" && (
              <>
                <p className="eyebrow">Payment confirmation</p>
                <h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.05em] text-ink">Session missing</h1>
                <p className="mt-3 text-sm leading-6 text-muted">
                  This page needs the Stripe session reference from the checkout redirect. Open your bookings to check the order.
                </p>
                <Link href="/Account/bookings" className="btn-primary mt-5 w-full">
                  View bookings
                  <ArrowRight aria-hidden="true" size={14} />
                </Link>
              </>
            )}

            {state === "loading" && (
              <div role="status" aria-live="polite" className="flex flex-col items-center text-center">
                <PlaneLoader size={144} decorative />
                <h1 className="mt-4 font-display text-3xl font-bold tracking-[-0.05em] text-ink">Confirming your payment</h1>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Stripe has your payment. We are creating the airline order now; this usually takes a few seconds.
                </p>
              </div>
            )}

            {state === "error" && (
              <>
                <p className="eyebrow">Payment received</p>
                <div className="mt-3 flex items-start gap-3">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fbeeea] text-danger">
                    <XCircle aria-hidden="true" size={19} />
                  </span>
                  <div>
                    <h1 className="font-display text-[28px] font-bold leading-none tracking-[-0.05em] text-ink">
                      Booking needs another try
                    </h1>
                    <p role="alert" className="mt-3 text-sm leading-6 text-muted">{error}</p>
                  </div>
                </div>
                <p className="mt-4 text-[11px] leading-5 text-muted">
                  {isBookingUncertain
                    ? "The payment is kept pending so we do not create a duplicate airline order. Contact support before trying again."
                    : "The payment reference is kept. Retrying will not charge the card again."}
                </p>
                {!isBookingUncertain && (
                  <button type="button" onClick={retry} className="btn-primary mt-5 w-full">
                    Retry confirmation
                  </button>
                )}
                <Link href="/Account/bookings" className="btn-secondary mt-2 w-full">
                  Open my bookings
                </Link>
              </>
            )}
          </section>
        </main>
      )}

      <SiteFooter />
    </div>
  );
}
