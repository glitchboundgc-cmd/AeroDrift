"use client";

import Link from "next/link";
import { ChevronRight, FileText, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { BookingView } from "../../lib/bookings";
import { bookingDateLabel, routeLabel, todayIsoDate } from "../../lib/bookings";
import { ResendTicketButton } from "./resend-ticket-button";

type BookingListProps = {
  bookings: BookingView[];
  loadFailed?: boolean;
};

type BookingFilter = "upcoming" | "previous";

export function BookingList({ bookings, loadFailed = false }: BookingListProps) {
  const [filter, setFilter] = useState<BookingFilter>("upcoming");
  const [query, setQuery] = useState("");
  const today = todayIsoDate();

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const matchesQuery = (booking: BookingView) => {
      if (!normalizedQuery) return true;
      return [booking.route, booking.airline, booking.bookingReference, booking.passengerName]
        .filter((value): value is string => Boolean(value))
        .some((value) => value.toLowerCase().includes(normalizedQuery));
    };

    if (filter === "upcoming") {
      return bookings
        .filter((booking) => booking.departureDate && booking.departureDate >= today && matchesQuery(booking))
        .sort((left, right) => (left.departureDate || "").localeCompare(right.departureDate || ""));
    }

    return bookings
      .filter((booking) => (!booking.departureDate || booking.departureDate < today) && matchesQuery(booking))
      .sort((left, right) => (right.departureDate || "").localeCompare(left.departureDate || ""));
  }, [bookings, filter, query, today]);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.05em] text-[#1d2928] md:text-4xl">Bookings</h1>
          <p className="mt-2 text-sm text-[#718078]">
            {bookings.length} {bookings.length === 1 ? "booking" : "bookings"} stored
          </p>
        </div>
      </div>

      {loadFailed && (
        <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Bookings could not be loaded. Check the database connection and refresh.
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Booking period" className="inline-flex rounded-xl border border-[#dbe4da] bg-white p-1">
          {(["upcoming", "previous"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={filter === option}
              onClick={() => setFilter(option)}
              className={`min-h-9 rounded-lg px-3 text-xs font-bold capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] ${
                filter === option ? "bg-[#245943] text-white" : "text-[#718078] hover:bg-[#eef5ed]"
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <label htmlFor="booking-search" className="sr-only">Search bookings</label>
          <Search aria-hidden="true" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#718078]" />
          <input
            id="booking-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Reference or route"
            className="min-h-11 w-full rounded-xl border border-[#dbe4da] bg-white pl-9 pr-3 text-sm text-[#1d2928] outline-none transition placeholder:text-[#a5b0aa] focus:border-[#377d62] focus:ring-2 focus:ring-[#377d62]/25"
          />
        </div>
      </div>

      {filtered.length > 0 ? (
        <ul className="mt-4 divide-y divide-[#dfe6db] border-y border-[#dfe6db]">
          {filtered.map((booking) => (
            <li key={booking.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-4 sm:gap-y-2">
              <Link
                href={`/Account/bookings/${booking.id}`}
                className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg -mx-2 px-2 py-2 transition hover:bg-[#eef5ed] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#377d62] sm:flex-1"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold text-[#1d2928]">{routeLabel(booking.route)}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#718078]">
                    <span>{bookingDateLabel(booking.departureDate)}</span>
                    <span>{booking.airline || "Airline"}</span>
                    {booking.passengers.length > 1 && (
                      <span>{booking.passengers.length} travelers</span>
                    )}
                  </span>
                </span>
                <span className="flex items-center gap-3 text-xs text-[#718078]">
                  <span className="font-mono">{booking.bookingReference}</span>
                  {booking.officialDocumentUrl && (
                    <span title="Document available">
                      <FileText aria-hidden="true" size={15} className="text-[#377d62]" />
                    </span>
                  )}
                  <ChevronRight aria-hidden="true" size={16} />
                </span>
              </Link>
              <ResendTicketButton
                bookingId={booking.id}
                bookingReference={booking.bookingReference}
                className="self-end sm:self-center"
              />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6 rounded-2xl bg-[#eef5ed] p-6">
          <p className="text-sm font-bold text-[#1d2928]">
            {query.trim()
              ? "No bookings match that search"
              : filter === "upcoming"
                ? "No upcoming bookings"
                : "No past bookings"}
          </p>
          <p className="mt-1 max-w-md text-sm leading-6 text-[#718078]">
            {query.trim()
              ? "Try a booking reference, airline, or route."
              : filter === "upcoming"
                ? "Search a route to book a flight. Confirmed flights appear here."
                : "Completed and past flights appear here."}
          </p>
          {!query.trim() && filter === "upcoming" && (
            <Link
              href="/"
              className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#e76f51] px-4 text-sm font-bold text-white transition hover:bg-[#d85f43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2"
            >
              Search trips
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
