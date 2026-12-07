"use client";

import { Check, Mail } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { PlaneLoader } from "../ui/plane-loader";

type ResendTicketButtonProps = {
  bookingId: string;
  bookingReference?: string;
  className?: string;
};

type ResendStatus = "idle" | "sending" | "sent" | "error";

type ResendResponse = {
  error?: string;
  warning?: string;
  deliveredCount?: number;
  failedCount?: number;
  recipientCount?: number;
};

export function ResendTicketButton({
  bookingId,
  bookingReference,
  className = "",
}: ResendTicketButtonProps) {
  const [status, setStatus] = useState<ResendStatus>("idle");
  const [message, setMessage] = useState("");
  const resetTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    };
  }, []);

  const scheduleReset = () => {
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => {
      setStatus("idle");
      setMessage("");
    }, 6000);
  };

  const handleResend = async () => {
    if (status === "sending") return;

    setStatus("sending");
    setMessage("");

    try {
      const response = await fetch(`/api/account/bookings/${bookingId}/resend-ticket`, {
        method: "POST",
        cache: "no-store",
      });
      const body = await response.json().catch(() => ({})) as ResendResponse;

      if (!response.ok) {
        throw new Error(body.error || "The ticket could not be emailed.");
      }

      const deliveredCount = typeof body.deliveredCount === "number" ? body.deliveredCount : 0;
      const failedCount = typeof body.failedCount === "number" ? body.failedCount : 0;
      const recipientCount = typeof body.recipientCount === "number" ? body.recipientCount : deliveredCount;

      setStatus("sent");
      setMessage(
        failedCount > 0
          ? `Sent to ${deliveredCount} of ${recipientCount} passengers. ${failedCount} failed.`
          : `Ticket sent to ${deliveredCount} ${deliveredCount === 1 ? "passenger" : "passengers"}.`,
      );
      if (body.warning) {
        console.warn("[ticket] Resend partially failed.", body.warning);
      }
      scheduleReset();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "The ticket could not be emailed.");
    }
  };

  const label = status === "sending" ? "Sending…" : "Resend ticket";

  return (
    <div className={`flex flex-col items-end gap-1 ${className}`}>
      <button
        type="button"
        onClick={() => { void handleResend(); }}
        disabled={status === "sending"}
        aria-label={bookingReference ? `Resend ticket for booking ${bookingReference}` : "Resend ticket"}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#dbe4da] bg-white px-3 text-xs font-bold text-[#245943] transition hover:border-[#377d62] hover:bg-[#eef5ed] disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2"
      >
        {status === "sending" ? (
          <PlaneLoader size={20} decorative />
        ) : status === "sent" ? (
          <Check aria-hidden="true" size={14} className="text-[#377d62]" />
        ) : (
          <Mail aria-hidden="true" size={14} />
        )}
        {label}
      </button>
      {message && (
        <p
          role={status === "error" ? "alert" : "status"}
          className={`max-w-[210px] text-right text-[11px] leading-4 ${
            status === "error" ? "font-semibold text-[#b13c25]" : "text-[#4f6158]"
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
