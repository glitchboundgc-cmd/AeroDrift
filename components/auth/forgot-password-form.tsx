"use client";

import Link from "next/link";
import { useState } from "react";
import { PlaneLoader } from "../ui/plane-loader";

type ForgotPasswordFormProps = {
  initialEmail?: string;
  mode?: "setup" | "reset";
};

const inputClass = "field-control";

export function ForgotPasswordForm({ initialEmail = "", mode = "reset" }: ForgotPasswordFormProps) {
  const isPasswordSetup = mode === "setup";
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [devResetUrl, setDevResetUrl] = useState("");
  const [emailDelivered, setEmailDelivered] = useState(false);
  const [emailProvider, setEmailProvider] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError("Enter your email address.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch(`/api/auth/password/forgot?_=${Date.now()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ email: normalizedEmail }),
      });
      const result = await response.json() as {
        ok?: boolean;
        devResetUrl?: string;
        emailDelivered?: boolean;
        emailProvider?: string | null;
        error?: string;
      };

      if (!response.ok) {
        setError(result.error || "A reset link could not be created.");
        return;
      }

      setSubmitted(true);
      setDevResetUrl(result.devResetUrl || "");
      setEmailDelivered(result.emailDelivered === true);
      setEmailProvider(result.emailProvider || "");
    } catch {
      setError("A reset link could not be created. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="mt-6">
        <p role="status" className="rounded-xl border border-line bg-mint px-4 py-3 text-sm leading-6 text-forest">
          {emailDelivered
            ? "Check your inbox for a one-time password link. It expires in 30 minutes."
            : "If an account exists for this email, you’ll receive a one-time link to set or reset its password shortly."}
        </p>

        {emailDelivered && (
          <p className="mt-3 text-xs leading-5 text-[#718078]">
            The email was sent{emailProvider ? ` with ${emailProvider === "sendgrid" ? "SendGrid" : "Resend"}` : ""}.
            If it does not arrive, check the spam folder or request another link.
          </p>
        )}

        {devResetUrl && (
          <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-surface p-4">
            <p className="eyebrow">Development only</p>
            <Link
              href={devResetUrl.replace(/^https?:\/\/[^/]+/, "")}
              className="mt-2 block break-all text-sm font-bold text-forest underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
            >
              Open the password link
            </Link>
            <p className="mt-2 text-xs leading-5 text-[#718078]">
              {emailDelivered
                ? "The same link was emailed. This copy is shown only in development."
                : "Email delivery is not configured, so the link is shown here and logged on the server."}
            </p>
          </div>
        )}

        <div className="mt-6 border-t border-[#dfe6db] pt-5 text-sm">
          <Link
            href={`/Login?email=${encodeURIComponent(email)}`}
            className="font-bold text-[#245943] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6" noValidate>
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700">
          {error}
        </p>
      )}

      <label htmlFor="forgot-email" className="mb-2 block text-sm font-bold text-[#1d2928]">
        Email
      </label>
      <input
        id="forgot-email"
        type="email"
        autoComplete="email"
        inputMode="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        className={inputClass}
      />

      <button type="submit" disabled={isSubmitting} className="btn-primary mt-6 w-full">
        {isSubmitting && <PlaneLoader size={22} decorative />}
        {isSubmitting ? "Sending link…" : isPasswordSetup ? "Send password link" : "Send reset link"}
      </button>

      <p className="mt-5 text-center text-sm">
        <Link
          href={`/Login?email=${encodeURIComponent(email)}`}
          className="font-bold text-[#245943] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
        >
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
