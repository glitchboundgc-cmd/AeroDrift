import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountShell } from "../../../../components/account/account-shell";
import { DownloadItineraryButton } from "../../../../components/account/download-itinerary-button";
import { ResendTicketButton } from "../../../../components/account/resend-ticket-button";
import { getAccountSession } from "../../../../lib/account-session";
import { baggagePreferenceLabel, bookingDateLabel, formatBookingAmount, paymentProviderLabel, seatPreferenceLabel, splitRoute, toBookingView } from "../../../../lib/bookings";
import { prisma } from "../../../../lib/prisma";
import { getTicketExpiryDate } from "../../../../lib/ticket-validity";

type BookingDetailPageProps = {
  params: Promise<{ id: string }>;
};

async function loadBooking(email: string, bookingId: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (!user) return null;

  return prisma.booking.findFirst({ where: { id: bookingId, userId: user.id } });
}

export default async function BookingDetailPage({ params }: BookingDetailPageProps) {
  const session = await getAccountSession();
  if (!session) {
    redirect(`/Login?callbackUrl=${encodeURIComponent("/Account/bookings")}`);
  }

  const { id } = await params;
  let record = null;

  try {
    record = await loadBooking(session.email, id);
  } catch {
    record = null;
  }

  if (!record) {
    return (
      <AccountShell active="bookings" name={session.name} email={session.email} image={session.image}>
        <h1 className="font-display text-3xl font-bold tracking-[-0.05em] text-[#1d2928]">Booking not found</h1>
        <p className="mt-2 max-w-md text-sm leading-6 text-[#718078]">
          This booking is not stored in your account. It may have been made with another Google account.
        </p>
        <Link
          href="/Account/bookings"
          className="mt-5 inline-flex min-h-11 items-center rounded-full border border-[#245943] px-5 text-sm font-bold text-[#245943] transition hover:bg-[#eef5ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
        >
          Back to bookings
        </Link>
      </AccountShell>
    );
  }

  const booking = toBookingView(record);
  const route = splitRoute(booking.route);
  const amountLabel = booking.amount !== null && booking.amount > 0
    ? formatBookingAmount(booking.amount, booking.currency)
    : null;
  const seatLabel = booking.services?.seats.length
    ? booking.services.seats.map((seat) => `${seat.designator} (${seat.position})`).join(", ")
    : booking.requirements && booking.requirements.seatPreference !== "no-preference"
      ? `${seatPreferenceLabel(booking.requirements.seatPreference)} (preference)`
      : "No preference";
  const baggageLabel = booking.services?.bags.length
    ? booking.services.bags.map((bag) => `${bag.name}${bag.quantity > 1 ? ` x ${bag.quantity}` : ""}`).join(", ")
    : booking.requirements && booking.requirements.baggagePreference !== "no-preference"
      ? `${baggagePreferenceLabel(booking.requirements.baggagePreference)} (preference)`
      : "No preference";
  const ticket = {
    bookingReference: booking.bookingReference,
    orderId: booking.orderId,
    airline: booking.airline || undefined,
    route: booking.route || undefined,
    departureDate: booking.departureDate || undefined,
    departureTime: booking.departureTime || undefined,
    arrivalTime: booking.arrivalTime || undefined,
    passengers: booking.passengers.length > 0
      ? booking.passengers
      : [{ name: booking.passengerName || session.name || "Traveler" }],
    seats: booking.services?.seats.map((seat) => ({
      designator: seat.designator,
      ...(typeof seat.passengerIndex === "number" ? { passengerIndex: seat.passengerIndex } : {}),
    })),
    bags: booking.services?.bags.map((bag) => ({ name: bag.name, quantity: bag.quantity })),
    amount: booking.amount ?? undefined,
    currency: booking.currency,
    paymentProvider: booking.paymentProvider || undefined,
    issuedAt: booking.createdAt.slice(0, 10),
    expiresAt: getTicketExpiryDate(booking.departureDate),
  };

  return (
    <AccountShell active="bookings" name={session.name} email={session.email} image={session.image}>
      <Link
        href="/Account/bookings"
        className="text-sm font-bold text-[#245943] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
      >
        Back to bookings
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-[#718078]">{booking.airline || "Airline"}</p>
          <h1 className="mt-1 font-display text-3xl font-bold leading-tight tracking-[-0.05em] text-[#1d2928] md:text-4xl">
            {route.from}
            <span className="text-[#377d62]"> to </span>
            {route.to}
          </h1>
        </div>
        <span className="rounded-full bg-[#eef5ed] px-3 py-1.5 font-mono text-[11px] tracking-[0.12em] text-[#245943]">
          {booking.bookingReference}
        </span>
      </div>

      <dl className="mt-7 divide-y divide-[#dfe6db] border-y border-[#dfe6db]">
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">Departure</dt>
          <dd className="text-sm font-semibold text-[#1d2928]">
            {bookingDateLabel(booking.departureDate)}
            {booking.departureTime && <span className="ml-2 font-normal text-[#718078]">{booking.departureTime}</span>}
          </dd>
        </div>
        {getTicketExpiryDate(booking.departureDate) && (
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">AeroDrift copy expires</dt>
            <dd className="text-sm font-semibold text-[#1d2928]">
              00:00 local time on {bookingDateLabel(getTicketExpiryDate(booking.departureDate) || null)}
            </dd>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">Arrival</dt>
          <dd className="text-sm font-semibold text-[#1d2928]">{booking.arrivalTime || "See booking documents"}</dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">
            {booking.passengerName?.includes(",") ? "Passengers" : "Passenger"}
          </dt>
          <dd className="text-sm font-semibold text-[#1d2928]">{booking.passengerName || session.name || "Traveler"}</dd>
        </div>
        {amountLabel && (
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">Amount paid</dt>
            <dd className="text-sm font-semibold tabular-nums text-[#1d2928]">{amountLabel}</dd>
          </div>
        )}
        {(booking.requirements || booking.services) && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 py-3">
              <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">Seat</dt>
              <dd className="text-sm font-semibold text-[#1d2928]">{seatLabel}</dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 py-3">
              <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">Baggage</dt>
              <dd className="text-sm font-semibold text-[#1d2928]">{baggageLabel}</dd>
            </div>
          </>
        )}
        {booking.paymentProvider && (
          <div className="flex flex-wrap items-center justify-between gap-3 py-3">
            <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">Payment</dt>
            <dd className="text-sm font-semibold text-[#1d2928]">{paymentProviderLabel(booking.paymentProvider)}</dd>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <dt className="text-xs font-bold uppercase tracking-[0.14em] text-[#718078]">Documents</dt>
          <dd className="text-sm font-semibold text-[#1d2928]">
            {booking.officialDocumentUrl ? "Official airline document available" : "PDF ticket available below"}
          </dd>
        </div>
      </dl>

      <div className="mt-6 flex flex-wrap items-center gap-4">
        {booking.officialDocumentUrl ? (
          <a
            href={booking.officialDocumentUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#e76f51] px-5 text-sm font-bold text-white transition hover:bg-[#d85f43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2"
          >
            Open ticket
          </a>
        ) : null}
        <DownloadItineraryButton ticket={ticket} />
        <ResendTicketButton bookingId={booking.id} bookingReference={booking.bookingReference} />
      </div>

      <p className="mt-5 text-xs leading-5 text-[#718078]">
        Bookings are saved when the airline confirms the order. Changes and cancellations are handled by the airline.
      </p>
    </AccountShell>
  );
}
