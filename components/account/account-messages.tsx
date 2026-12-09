"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, CircleAlert, Clock3, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import {
  readBookingMessages,
  saveBookingMessage,
  type BookingMessage,
  type BookingMessageStatus,
} from "../../lib/booking-messages";

const statusDetails: Record<BookingMessageStatus, { label: string; title: string; body: string; Icon: typeof CheckCircle2; color: string }> = {
  success: {
    label: "Confirmed",
    title: "Flight booking confirmed",
    body: "Your flight booking was successful. View Bookings for the full itinerary and ticket.",
    Icon: CheckCircle2,
    color: "text-success",
  },
  failed: {
    label: "Unsuccessful",
    title: "Flight booking was not completed",
    body: "Your flight booking could not be completed. Review the details below and check Bookings for any confirmed order.",
    Icon: XCircle,
    color: "text-danger",
  },
  attention: {
    label: "Needs attention",
    title: "Booking status needs checking",
    body: "We could not confirm the airline order yet. Check Bookings or contact support before trying again.",
    Icon: CircleAlert,
    color: "text-coral-deep",
  },
  cancelled: {
    label: "Cancelled",
    title: "Checkout cancelled",
    body: "Checkout was cancelled before the flight booking was confirmed.",
    Icon: Clock3,
    color: "text-muted",
  },
};

const isBookingMessageStatus = (value: string | null): value is BookingMessageStatus =>
  value === "success" || value === "failed" || value === "attention" || value === "cancelled";

const formatTimestamp = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
};

export function AccountMessages({
  initialOutcome,
  messageId,
  scope,
}: {
  initialOutcome: string;
  messageId: string;
  scope: string;
}) {
  const [messages, setMessages] = useState<BookingMessage[]>([]);
  const [loadError, setLoadError] = useState("");
  const [isLoaded, setIsLoaded] = useState(false);
  const outcome = isBookingMessageStatus(initialOutcome) ? initialOutcome : null;

  useEffect(() => {
    try {
      if (outcome && messageId) {
        const details = statusDetails[outcome];
        saveBookingMessage({
          id: messageId,
          status: outcome,
          title: details.title,
          body: details.body,
          createdAt: new Date().toISOString(),
        }, scope);
      }
      setMessages(readBookingMessages(scope));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Booking messages could not be loaded.");
    } finally {
      setIsLoaded(true);
    }
  }, [messageId, outcome, scope]);

  const messagesContainOutcome = outcome && messages.some((message) => message.id === messageId);

  return (
    <section aria-labelledby="messages-title">
      <p className="eyebrow">Account</p>
      <h1 id="messages-title" className="mt-2 font-display text-3xl font-bold tracking-[-0.05em] text-ink md:text-4xl">
        Messages
      </h1>
      <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
        Updates about your flight bookings and checkout status.
      </p>

      {loadError && (
        <p role="alert" className="mt-5 rounded-xl border border-danger/25 bg-[#fbeeea] px-4 py-3 text-sm text-danger">
          {loadError}
        </p>
      )}

      {!messagesContainOutcome && outcome && (
        <MessageCard
          message={{
            id: messageId || outcome,
            status: outcome,
            title: statusDetails[outcome].title,
            body: statusDetails[outcome].body,
            createdAt: new Date().toISOString(),
          }}
        />
      )}

      {isLoaded && messages.length === 0 && !outcome ? (
        <div className="mt-6 rounded-2xl border border-dashed border-line-strong bg-paper px-5 py-8 text-center">
          <p className="text-sm font-semibold text-ink">No messages yet</p>
          <p className="mt-1 text-sm leading-6 text-muted">
            Booking success, failure, and checkout updates will appear here.
          </p>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {messages.map((message) => (
            <li key={message.id}>
              <MessageCard message={message} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MessageCard({ message }: { message: BookingMessage }) {
  const details = statusDetails[message.status];
  const Icon = details.Icon;

  return (
    <article className="panel-white mt-3 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 shrink-0 ${details.color}`}>
          <Icon aria-hidden="true" size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink">{message.title}</h2>
            <span className={`tag ${details.color}`}>{details.label}</span>
          </div>
          <p className="mt-1 text-sm leading-6 text-muted">{message.body}</p>
          {message.route && <p className="mt-2 text-xs font-semibold text-ink">{message.route}</p>}
          {message.reference && (
            <p className="mt-1 text-xs text-muted">Reference: {message.reference}</p>
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <time className="text-[11px] text-muted" dateTime={message.createdAt}>
              {formatTimestamp(message.createdAt)}
            </time>
            <Link href="/Account/bookings" className="inline-flex items-center gap-1 text-xs font-bold text-forest hover:underline">
              View bookings
              <ArrowRight aria-hidden="true" size={13} />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
