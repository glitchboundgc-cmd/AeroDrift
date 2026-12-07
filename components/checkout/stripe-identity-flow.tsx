"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SiteFooter } from "../ui/site-footer";
import { SiteHeader } from "../ui/site-header";
import { PlaneLoader } from "../ui/plane-loader";

type VerificationState = "checking" | "processing" | "retry" | "next" | "complete" | "failed" | "error";

type StatusResult = {
  status?: string;
  complete?: boolean;
  passengerIndex?: number;
  nextPassengerIndex?: number;
  passengerCount?: number;
  error?: string;
};

async function readJson(response: Response) {
  return await response.json() as StatusResult & { verificationUrl?: string; url?: string };
}

export function StripeIdentityFlow({
  reference,
  initialPassengerIndex,
}: {
  reference: string;
  initialPassengerIndex: number;
}) {
  const [state, setState] = useState<VerificationState>("checking");
  const [passengerIndex, setPassengerIndex] = useState(initialPassengerIndex);
  const [passengerCount, setPassengerCount] = useState(0);
  const [error, setError] = useState("");
  const [isStarting, setIsStarting] = useState(false);
  const [isContinuing, setIsContinuing] = useState(false);
  const [pollVersion, setPollVersion] = useState(0);

  useEffect(() => {
    if (!reference || !Number.isInteger(initialPassengerIndex) || initialPassengerIndex < 0) {
      setState("failed");
      setError("This verification link is incomplete. Restart checkout.");
      return;
    }

    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;
    const controller = new AbortController();

    const checkStatus = async () => {
      try {
        const response = await fetch(`/api/stripe/identity/status?_=${Date.now()}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ reference, passengerIndex: initialPassengerIndex }),
          signal: controller.signal,
        });
        const result = await readJson(response);
        if (cancelled) return;

        if (!response.ok) {
          setState(result.status === "failed" ? "failed" : "error");
          setError(result.error || "Verification status could not be checked.");
          return;
        }

        setPassengerCount(result.passengerCount || 0);
        if (result.status === "processing") {
          setState("processing");
          attempts += 1;
          if (attempts < 24) timer = window.setTimeout(checkStatus, 2500);
          return;
        }
        if (result.status === "needs_retry") {
          setPassengerIndex(result.passengerIndex ?? initialPassengerIndex);
          setState("retry");
          setError(result.error || "Please try verifying this passport again.");
          return;
        }
        if (result.status === "failed") {
          setState("failed");
          setError(result.error || "Identity verification could not be completed.");
          return;
        }
        if (result.status === "error") {
          setState("error");
          setError(result.error || "Verification status could not be checked.");
          return;
        }
        if (result.status === "verified" && result.complete) {
          setState("complete");
          setError("");
          return;
        }
        if (result.status === "verified" && Number.isInteger(result.nextPassengerIndex)) {
          setPassengerIndex(result.nextPassengerIndex!);
          setState("next");
          setError("");
          return;
        }

        setState("error");
        setError("The verification service returned an unexpected status. Try again.");
      } catch (requestError) {
        if (cancelled || (requestError instanceof Error && requestError.name === "AbortError")) return;
        setState("error");
        setError("Verification status could not be checked. Try again.");
      }
    };

    void checkStatus();
    return () => {
      cancelled = true;
      controller.abort();
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [reference, initialPassengerIndex, pollVersion]);

  const startPassengerVerification = useCallback(async () => {
    setError("");
    setIsStarting(true);
    try {
      const response = await fetch("/api/stripe/identity/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ reference, passengerIndex }),
      });
      const result = await readJson(response);
      if (!response.ok || !result.verificationUrl) {
        throw new Error(result.error || "Stripe could not start passport verification.");
      }
      window.location.assign(result.verificationUrl);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Stripe could not start passport verification.");
      setIsStarting(false);
    }
  }, [passengerIndex, reference]);

  const continueToPayment = useCallback(async () => {
    setError("");
    setIsContinuing(true);
    try {
      const response = await fetch("/api/stripe/create-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ verificationReference: reference }),
      });
      const result = await readJson(response);
      if (!response.ok || !result.url) {
        throw new Error(result.error || "Stripe Checkout could not be started.");
      }
      window.location.assign(result.url);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Stripe Checkout could not be started.");
      setIsContinuing(false);
    }
  }, [reference]);

  const heading = state === "complete"
    ? "Identity verified"
    : state === "next"
      ? "Traveler verified"
      : state === "retry"
        ? "Verification needs another try"
        : state === "failed"
          ? "Verification could not be completed"
          : "Verify your passport";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <SiteHeader />
      <main className="mx-auto flex min-h-[65vh] max-w-3xl items-center px-5 py-12 sm:px-8">
        <section className="w-full rounded-2xl border border-line bg-paper p-6 shadow-sm sm:p-9">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-forest">
            {state === "complete" || state === "next"
              ? <CheckCircle2 aria-hidden="true" size={24} />
              : state === "checking" || state === "processing" || isStarting || isContinuing
                ? <PlaneLoader size={26} decorative />
                : <ShieldCheck aria-hidden="true" size={24} />}
          </div>
          <p className="eyebrow mt-5">Secure traveler verification</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-[-0.05em] text-ink">{heading}</h1>
          <p className="mt-3 text-sm leading-6 text-muted">
            {state === "checking" && "Checking the secure verification result from Stripe…"}
            {state === "processing" && `Stripe is still reviewing traveler ${passengerIndex + 1}'s passport. This page will check again automatically.`}
            {state === "retry" && `Traveler ${passengerIndex + 1} could not be verified. No payment has been taken.`}
            {state === "next" && `Traveler ${passengerIndex + 1} is verified. ${passengerCount - passengerIndex - 1} traveler${passengerCount - passengerIndex - 1 === 1 ? "" : "s"} remain.`}
            {state === "complete" && "Every traveler’s passport details matched the booking. You can now continue to secure payment."}
            {state === "failed" && (error || "No payment has been taken. Restart checkout or contact support.")}
            {state === "error" && (error || "The verification service could not be reached.")}
          </p>

          {(state === "next" || state === "retry") && (
            <button type="button" onClick={startPassengerVerification} disabled={isStarting} className="btn-primary mt-6">
              {isStarting && <PlaneLoader size={20} decorative />}
              {state === "next" ? `Verify traveler ${passengerIndex + 1}` : "Try passport verification again"}
              {!isStarting && <ArrowRight aria-hidden="true" size={15} />}
            </button>
          )}

          {state === "complete" && (
            <button type="button" onClick={continueToPayment} disabled={isContinuing} className="btn-primary mt-6">
              {isContinuing && <PlaneLoader size={20} decorative />}
              Continue to payment
              {!isContinuing && <ArrowRight aria-hidden="true" size={15} />}
            </button>
          )}

          {(state === "error" || state === "processing") && (
            <button
              type="button"
              onClick={() => setPollVersion((value) => value + 1)}
              className="btn-secondary mt-6"
            >
              Check verification again
            </button>
          )}

          {error && state !== "failed" && (
            <p role="alert" className="mt-4 rounded-lg border border-danger/25 bg-[#fbeeea] px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <p className="mt-7 border-t border-line pt-4 text-xs leading-5 text-muted">
            Stripe processes the passport check. AeroDrift does not receive or store passport images from Stripe. Passport details used for the airline booking remain encrypted in the pending checkout.
          </p>
          {state === "failed" && (
            <Link href="/" className="mt-5 inline-block text-sm font-semibold text-forest underline underline-offset-4">
              Return to flights
            </Link>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
