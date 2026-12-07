import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ArrowUpRight, ChevronRight, FileText, SlidersHorizontal, Users } from "lucide-react";
import { AccountShell } from "../../components/account/account-shell";
import { getAccountSession } from "../../lib/account-session";
import {
  bookingDateLabel,
  formatBookingAmount,
  routeLabel,
  splitRoute,
  toBookingView,
  todayIsoDate,
} from "../../lib/bookings";
import { prisma } from "../../lib/prisma";
import { getCountryName } from "../../lib/profile-options";
import { toSavedTravelerRecord } from "../../lib/traveler-records-server";

async function loadOverview(email: string) {
  return prisma.user.findUnique({
    where: { email },
    include: {
      profile: true,
      savedTravelers: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
      bookings: { orderBy: [{ createdAt: "desc" }], take: 50 },
    },
  });
}

export default async function AccountOverviewPage() {
  const session = await getAccountSession();
  if (!session) {
    redirect(`/Login?callbackUrl=${encodeURIComponent("/Account")}`);
  }

  let user: Awaited<ReturnType<typeof loadOverview>> = null;
  let loadFailed = false;

  try {
    user = await loadOverview(session.email);
  } catch {
    loadFailed = true;
  }

  const bookings = (user?.bookings || []).map(toBookingView);
  const today = todayIsoDate();
  const upcoming = bookings
    .filter((booking) => booking.departureDate && booking.departureDate >= today)
    .sort((left, right) => (left.departureDate || "").localeCompare(right.departureDate || ""));
  const nextBooking = upcoming[0] || null;
  const recentBookings = bookings.slice(0, 3);
  const travelers = (user?.savedTravelers || []).map(toSavedTravelerRecord);
  const nextRoute = nextBooking ? splitRoute(nextBooking.route) : null;
  const firstName = session.name?.trim().split(/\s+/)[0] || "there";

  return (
    <AccountShell
      active="overview"
      name={session.name}
      email={session.email}
      image={session.image}
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Account</p>
          <h1 className="mt-2 font-display text-[38px] font-bold leading-none tracking-[-0.055em] text-ink sm:text-[42px]">
            My account
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
            Hi {firstName} — your next trip, bookings, and traveler details in one place.
          </p>
        </div>
        <span className="tag">
          {bookings.length} {bookings.length === 1 ? "booking" : "bookings"}
        </span>
      </div>

      {loadFailed ? (
        <p role="alert" className="mt-6 rounded-xl border border-danger/25 bg-[#fbeeea] px-4 py-3 text-sm text-danger">
          Account details could not be loaded. Check the database connection and refresh.
        </p>
      ) : (
        <>
          {nextBooking && nextRoute ? (
            <section aria-labelledby="next-booking-title" className="mt-6 overflow-hidden rounded-2xl bg-forest text-white shadow-[0_16px_45px_rgba(23,55,44,0.14)]">
              <div className="flex flex-wrap items-start justify-between gap-4 px-5 pb-4 pt-5 sm:px-6">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold">Next trip</p>
                  <h2 id="next-booking-title" className="mt-2 font-display text-[30px] font-bold leading-none tracking-[-0.05em] text-white sm:text-[34px]">
                    {nextRoute.from}
                    <span className="mx-2 text-gold">→</span>
                    {nextRoute.to}
                  </h2>
                  <p className="mt-2 text-xs text-white/65">
                    {nextBooking.airline || "Airline"} · {bookingDateLabel(nextBooking.departureDate)}
                  </p>
                </div>
                <span className="tag tag-forest normal-case tracking-[0.12em]">
                  {nextBooking.bookingReference}
                </span>
              </div>

              <dl className="grid gap-4 border-t border-white/15 px-5 py-4 sm:grid-cols-3 sm:px-6">
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Departure</dt>
                  <dd className="mt-1 text-sm font-semibold text-white">
                    {nextBooking.departureTime || "See documents"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Arrival</dt>
                  <dd className="mt-1 text-sm font-semibold text-white">
                    {nextBooking.arrivalTime || "See documents"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Passenger</dt>
                  <dd className="mt-1 truncate text-sm font-semibold text-white">
                    {nextBooking.passengerName || session.name || "Traveler"}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-white/15 px-5 py-4 sm:px-6">
                <Link
                  href={`/Account/bookings/${nextBooking.id}`}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-gold px-4 text-xs font-bold text-forest transition hover:bg-[#f7d6a7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-forest"
                >
                  View booking
                  <ArrowRight aria-hidden="true" size={14} />
                </Link>
                {nextBooking.officialDocumentUrl && (
                  <a
                    href={nextBooking.officialDocumentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-white/75 underline-offset-4 transition hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-forest"
                  >
                    Open ticket
                    <ArrowUpRight aria-hidden="true" size={13} />
                  </a>
                )}
              </div>
            </section>
          ) : (
            <section className="mt-6 rounded-2xl border border-line bg-paper p-5 sm:p-6">
              <p className="eyebrow">Next trip</p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-[-0.04em] text-ink">No upcoming bookings</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-muted">
                Search a route to book a flight. Confirmed bookings and their documents appear here.
              </p>
              <Link
                href="/"
                className="btn-primary mt-4"
              >
                Search flights
                <ArrowRight aria-hidden="true" size={14} />
              </Link>
            </section>
          )}

          <section aria-labelledby="recent-bookings-title" className="mt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="recent-bookings-title" className="font-display text-2xl font-bold tracking-[-0.045em] text-ink">
                Recent bookings
              </h2>
              <Link
                href="/Account/bookings"
                className="btn-quiet text-xs"
              >
                All bookings
                <ArrowRight aria-hidden="true" size={13} />
              </Link>
            </div>

            {recentBookings.length > 0 ? (
              <ul className="mt-3 divide-y divide-line border-y border-line">
                {recentBookings.map((booking) => {
                  const isUpcoming = Boolean(booking.departureDate && booking.departureDate >= today);
                  const amountLabel = booking.amount !== null && booking.amount > 0
                    ? formatBookingAmount(booking.amount, booking.currency)
                    : null;

                  return (
                    <li key={booking.id}>
                      <Link
                        href={`/Account/bookings/${booking.id}`}
                        className="grid gap-x-4 gap-y-2 py-4 transition hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-forest sm:grid-cols-[minmax(0,1fr)_150px_100px_16px] sm:items-center"
                      >
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-bold text-ink">{routeLabel(booking.route)}</span>
                            <span className="tag px-2 py-0.5">{isUpcoming ? "Upcoming" : "Past"}</span>
                          </span>
                          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                            <span>{booking.airline || "Airline"}</span>
                            {booking.passengerName && <span className="truncate">{booking.passengerName}</span>}
                          </span>
                        </span>
                        <span className="text-xs text-muted">{bookingDateLabel(booking.departureDate)}</span>
                        <span className="text-sm font-semibold tabular-nums text-ink sm:text-right">
                          {amountLabel || "—"}
                        </span>
                        <ChevronRight aria-hidden="true" size={15} className="hidden text-muted sm:block" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 rounded-xl bg-surface-muted px-4 py-4 text-sm text-muted">
                No bookings yet. Confirmed flights will appear here.
              </p>
            )}
          </section>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <Link
              href="/Account/travelers"
              className="group panel p-4 transition hover:border-line-strong hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-mint text-forest">
                  <Users aria-hidden="true" size={16} />
                </span>
                <ArrowUpRight aria-hidden="true" size={15} className="text-muted transition group-hover:text-forest" />
              </div>
              <p className="mt-3 text-sm font-bold text-ink">Saved travelers</p>
              <p className="mt-1 text-xs leading-5 text-muted">
                {travelers.length} {travelers.length === 1 ? "record" : "records"} for faster checkout.
              </p>
            </Link>
            <Link
              href="/Account/preferences"
              className="group panel p-4 transition hover:border-line-strong hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-mint text-forest">
                  <SlidersHorizontal aria-hidden="true" size={16} />
                </span>
                <ArrowUpRight aria-hidden="true" size={15} className="text-muted transition group-hover:text-forest" />
              </div>
              <p className="mt-3 text-sm font-bold text-ink">Preferences</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs leading-5 text-muted">
                <FileText aria-hidden="true" size={12} />
                {getCountryName(user?.profile?.homeCountryCode) || "Set your home country and travel style"}
              </p>
            </Link>
          </div>
        </>
      )}
    </AccountShell>
  );
}
