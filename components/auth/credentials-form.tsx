"use client";

import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { PASSWORD_MIN_LENGTH } from "../../lib/password-policy";
import { PlaneLoader } from "../ui/plane-loader";

type CredentialsFormProps = {
  intent: "sign-in" | "create";
  /** Destination handed to NextAuth after a successful email/password sign-in. */
  signInCallbackUrl: string;
  /** Final destination, used when routing to account creation or between methods. */
  finalCallbackUrl: string;
  initialEmail?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const inputClass = "field-control";

export function CredentialsForm({
  intent,
  signInCallbackUrl,
  finalCallbackUrl,
  initialEmail = "",
}: CredentialsFormProps) {
  const router = useRouter();
  const isCreate = intent === "create";
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [accountExists, setAccountExists] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const goToSignIn = `/Login?email=${encodeURIComponent(email)}&callbackUrl=${encodeURIComponent(finalCallbackUrl)}`;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setAccountExists(false);

    const normalizedEmail = email.trim().toLowerCase();

    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      setError("Enter a valid email address.");
      return;
    }

    if (!password) {
      setError("Enter your password.");
      return;
    }

    if (isCreate) {
      if (password.length < PASSWORD_MIN_LENGTH) {
        setError(`Use at least ${PASSWORD_MIN_LENGTH} characters for the password.`);
        return;
      }
      if (password !== confirmPassword) {
        setError("The passwords do not match.");
        return;
      }
    }

    setIsSubmitting(true);

    try {
      if (!isCreate) {
        const checkResponse = await fetch("/api/auth/password/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: normalizedEmail }),
        });
        const check = await checkResponse.json() as { exists?: boolean; hasPassword?: boolean; error?: string };

        if (!checkResponse.ok) {
          setError(check.error || "Sign-in could not be checked. Try again.");
          return;
        }

        if (!check.exists) {
          router.push(`/Signup?email=${encodeURIComponent(normalizedEmail)}&callbackUrl=${encodeURIComponent(finalCallbackUrl)}`);
          return;
        }

        if (!check.hasPassword) {
          router.push(`/Forgot-password?email=${encodeURIComponent(normalizedEmail)}&mode=setup`);
          return;
        }
      } else {
        const signupResponse = await fetch("/api/auth/password/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: normalizedEmail, password }),
        });
        const result = await signupResponse.json() as { ok?: boolean; error?: string };

        if (!signupResponse.ok) {
          if (result.error === "exists") {
            setAccountExists(true);
            setError("An account with this email already exists.");
          } else {
            setError(result.error || "Account could not be created.");
          }
          return;
        }
      }

      const result = await signIn("credentials", {
        email: normalizedEmail,
        password,
        callbackUrl: signInCallbackUrl,
        redirect: false,
      });

      if (!result || result.error) {
        setError(isCreate
          ? "Your account was created, but sign-in failed. Use the sign-in link below."
          : "Incorrect email or password.");
        return;
      }

      window.location.assign(result.url || signInCallbackUrl);
    } catch {
      setError(isCreate
        ? "Account could not be created. Check your connection and try again."
        : "Sign-in could not be completed. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-5" noValidate>
      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-danger/25 bg-[#fbeeea] px-3 py-2 text-xs leading-5 text-danger">
          <p>{error}</p>
          {accountExists && (
            <Link
              href={goToSignIn}
              className="mt-1 inline-block font-bold underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
            >
              Sign in instead
            </Link>
          )}
        </div>
      )}

      <div>
        <label htmlFor="credentials-email" className="mb-1.5 block text-[11px] font-bold text-ink">
          Email
        </label>
        <input
          id="credentials-email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={Boolean(error) && !EMAIL_PATTERN.test(email.trim())}
          className={inputClass}
        />
      </div>

      <div className="mt-4">
        <label htmlFor="credentials-password" className="mb-1.5 block text-[11px] font-bold text-ink">
          Password
        </label>
        <div className="relative">
          <input
            id="credentials-password"
            type={showPassword ? "text" : "password"}
            autoComplete={isCreate ? "new-password" : "current-password"}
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
        {isCreate ? (
          <p className="mt-2 text-xs leading-5 text-[#718078]">At least {PASSWORD_MIN_LENGTH} characters.</p>
        ) : (
          <div className="mt-2 text-right">
            <Link
              href={`/Forgot-password?email=${encodeURIComponent(email)}`}
              className="text-xs font-bold text-[#245943] underline-offset-4 transition hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#377d62]"
            >
              Forgot password?
            </Link>
          </div>
        )}
      </div>

      {isCreate && (
        <div className="mt-4">
          <label htmlFor="credentials-confirm-password" className="mb-1.5 block text-[11px] font-bold text-ink">
            Confirm password
          </label>
          <input
            id="credentials-confirm-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className={inputClass}
          />
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="btn-primary mt-6 w-full"
      >
        {isSubmitting && <PlaneLoader size={22} decorative />}
        {isSubmitting
          ? isCreate ? "Creating account…" : "Signing in…"
          : isCreate ? "Create account" : "Sign in"}
      </button>
    </form>
  );
}
