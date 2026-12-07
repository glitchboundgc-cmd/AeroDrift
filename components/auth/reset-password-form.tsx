"use client";

import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "../../lib/password-policy";
import { PlaneLoader } from "../ui/plane-loader";

type ResetPasswordFormProps = {
  token: string;
};

const inputClass = "field-control";

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [successEmail, setSuccessEmail] = useState("");
  const [autoSignInFailed, setAutoSignInFailed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!token) {
    return (
      <div className="mt-6">
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm leading-6 text-red-700">
          This reset link is missing its token.
        </p>
        <Link
          href="/Forgot-password"
          className="mt-5 inline-block text-sm font-bold text-[#245943] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
        >
          Request a new reset link
        </Link>
      </div>
    );
  }

  if (successEmail) {
    return (
      <div className="mt-6">
        <p role="status" className="rounded-xl border border-[#c8d4ca] bg-[#eef5ed] px-4 py-3 text-sm leading-6 text-[#245943]">
          Your password has been updated.
        </p>
        {autoSignInFailed && (
          <p role="alert" className="mt-3 rounded-xl border border-line bg-surface p-3 text-sm leading-6 text-muted">
            We couldn’t sign you in automatically. Continue to sign in with your new password.
          </p>
        )}
        <Link
          href={`/Login?email=${encodeURIComponent(successEmail)}`}
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#e76f51] px-4 text-sm font-bold text-white transition hover:bg-[#d85f43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62] focus-visible:ring-offset-2"
        >
          Continue to sign in
        </Link>
      </div>
    );
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`Use at least ${PASSWORD_MIN_LENGTH} characters for the password.`);
      return;
    }
    if (password.length > PASSWORD_MAX_LENGTH) {
      setError(`Use ${PASSWORD_MAX_LENGTH} characters or fewer for the password.`);
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      let response: Response;
      try {
        response = await fetch(`/api/auth/password/reset?_=${Date.now()}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ token, password, confirmPassword }),
        });
      } catch {
        setError("Password could not be reset. Check your connection and try again.");
        return;
      }

      const result = await response.json() as { ok?: boolean; email?: string; error?: string };

      if (!response.ok || !result.ok || !result.email) {
        setError(result.error || "Password could not be reset.");
        return;
      }

      window.history.replaceState(null, "", window.location.pathname);

      try {
        const signInResult = await signIn("credentials", {
          email: result.email,
          password,
          callbackUrl: "/",
          redirect: false,
        });

        if (signInResult && !signInResult.error) {
          window.location.replace(signInResult.url || "/");
          return;
        }
      } catch {
        // Password reset is already complete; show a manual sign-in fallback.
      }

      setSuccessEmail(result.email);
      setAutoSignInFailed(true);
    } catch {
      setError("Password could not be reset. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-6" noValidate>
      {error && (
        <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700">
          {error}
        </p>
      )}

      <div>
        <label htmlFor="reset-password" className="mb-2 block text-sm font-bold text-[#1d2928]">
          New password
        </label>
        <div className="relative">
          <input
            id="reset-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={`${inputClass} pr-11`}
          />
          <button
            type="button"
            onClick={() => setShowPassword((current) => !current)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#718078] transition hover:bg-[#eef5ed] hover:text-[#1d2928] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
          >
            {showPassword ? <EyeOff aria-hidden="true" size={17} /> : <Eye aria-hidden="true" size={17} />}
          </button>
        </div>
        <p className="mt-2 text-xs leading-5 text-[#718078]">At least {PASSWORD_MIN_LENGTH} characters.</p>
      </div>

      <div className="mt-4">
        <label htmlFor="reset-confirm-password" className="mb-2 block text-sm font-bold text-[#1d2928]">
          Confirm new password
        </label>
        <input
          id="reset-confirm-password"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          className={inputClass}
        />
      </div>

      <button type="submit" disabled={isSubmitting} className="btn-primary mt-6 w-full">
        {isSubmitting && <PlaneLoader size={22} decorative />}
        {isSubmitting ? "Updating password…" : "Update password"}
      </button>

      <p className="mt-5 text-center text-sm">
        <Link
          href="/Forgot-password"
          className="font-bold text-[#245943] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
        >
          Request a new reset link
        </Link>
      </p>
    </form>
  );
}
