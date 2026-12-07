import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

type AuthFrameProps = {
  eyebrow: string;
  title: string;
  description: string;
  backHref: string;
  backLabel: string;
  children: ReactNode;
};

export function AuthFrame({
  eyebrow,
  title,
  description,
  backHref,
  backLabel,
  children,
}: AuthFrameProps) {
  return (
    <main className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center justify-between gap-5 px-5 sm:px-8">
          <Link
            href="/"
            className="font-display text-[22px] font-bold leading-none tracking-[-0.05em] text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
          >
            AeroDrift<span className="text-coral">.</span>
          </Link>
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
          >
            <ArrowLeft aria-hidden="true" size={14} />
            {backLabel}
          </Link>
        </div>
      </header>

      <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-6 sm:py-14">
        <section className="w-full max-w-[440px]" aria-labelledby="auth-page-title">
          <p className="eyebrow">{eyebrow}</p>
          <h1
            id="auth-page-title"
            className="mt-2 font-display text-[38px] font-bold leading-none tracking-[-0.055em] text-ink sm:text-[42px]"
          >
            {title}
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted">{description}</p>

          <div className="mt-7 rounded-2xl border border-line bg-paper p-5 sm:p-6">
            {children}
          </div>

          <p className="mt-5 text-center text-[11px] leading-5 text-muted">
            By continuing you agree to the booking and passenger details required by the airline.
          </p>
        </section>
      </div>
    </main>
  );
}
