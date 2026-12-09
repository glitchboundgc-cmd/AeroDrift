import Link from "next/link";
import { CalendarDays, LayoutDashboard, MessageSquareText, Settings2, SlidersHorizontal, Users } from "lucide-react";
import type { ReactNode } from "react";
import { getInitials } from "../../lib/account-profile";
import { AccountSignOutButton } from "./account-sign-out-button";
import { NotificationBell } from "../ui/notification-bell";

export type AccountSection = "overview" | "travelers" | "bookings" | "messages" | "preferences";

type AccountShellProps = {
  active: AccountSection;
  name: string | null;
  email: string;
  image: string | null;
  children: ReactNode;
};

const navItems = [
  { id: "overview", href: "/Account", label: "Overview", Icon: LayoutDashboard },
  { id: "travelers", href: "/Account/travelers", label: "Travelers", Icon: Users },
  { id: "bookings", href: "/Account/bookings", label: "Bookings", Icon: CalendarDays },
  { id: "messages", href: "/Account/messages", label: "Messages", Icon: MessageSquareText },
  { id: "preferences", href: "/Account/preferences", label: "Settings", Icon: SlidersHorizontal },
] as const;

export function AccountShell({ active, name, email, image, children }: AccountShellProps) {
  const initials = getInitials(name, email);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="relative z-50 border-b border-line bg-canvas/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center justify-between gap-6 px-5 sm:px-8">
          <Link
            href="/"
            className="font-display text-[22px] font-bold leading-none tracking-[-0.05em] text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
          >
            AeroDrift<span className="text-coral">.</span>
          </Link>

          <nav aria-label="Primary" className="animate-fade hidden items-center gap-8 text-[13px] font-medium text-muted md:flex">
            <Link href="/" className="transition hover:text-ink">Search flights</Link>
            <Link
              href="/Account/bookings"
              aria-current={active === "bookings" ? "page" : undefined}
              className={active === "bookings" ? "font-bold text-ink" : "transition hover:text-ink"}
            >
              Bookings
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs font-semibold text-muted sm:block">{name || email}</span>
            <NotificationBell />
            <Link href="/Account/preferences" aria-label="Settings" title="Settings" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest">
              <Settings2 aria-hidden="true" size={18} />
            </Link>
            <AccountSignOutButton />
          </div>
        </div>
      </header>

      <div className="mx-auto grid w-full max-w-[1240px] gap-8 px-5 pb-28 pt-8 sm:px-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 lg:pb-14">
        <aside className="hidden lg:block">
          <div className="flex items-start gap-3">
            {image ? (
              <img
                src={image}
                alt=""
                width={44}
                height={44}
                referrerPolicy="no-referrer"
                className="h-11 w-11 shrink-0 rounded-full border border-line object-cover"
              />
            ) : (
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-forest font-mono text-[11px] font-bold text-white">
                {initials}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">{name || "Traveler"}</p>
              <p className="truncate text-[11px] leading-5 text-muted" title={email}>{email}</p>
            </div>
          </div>

          <nav aria-label="Account sections" className="mt-8 space-y-0.5">
            {navItems.map(({ id, href, label, Icon }) => {
              const isActive = id === active;

              return (
                <Link
                  key={id}
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-10 items-center gap-2.5 rounded-lg border-l-2 px-3 text-[13px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest ${
                    isActive
                      ? "border-forest bg-mint/60 font-bold text-forest"
                      : "border-transparent font-medium text-muted hover:bg-surface-muted hover:text-ink"
                  }`}
                >
                  <Icon aria-hidden="true" size={15} strokeWidth={1.9} />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-8 border-t border-line pt-5">
            <p className="eyebrow">Account</p>
            <p className="mt-2 text-[11px] leading-5 text-muted">
              Saved travelers and preferences are used to fill future bookings.
            </p>
          </div>
        </aside>

        <div className="animate-rise min-w-0">{children}</div>
      </div>

      <nav
        aria-label="Account sections"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur lg:hidden"
      >
        <div className="flex items-stretch">
          {navItems.map(({ id, href, label, Icon }) => {
            const isActive = id === active;

            return (
              <Link
                key={id}
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-forest ${
                  isActive ? "text-forest" : "text-muted"
                }`}
              >
                <Icon aria-hidden="true" size={19} strokeWidth={isActive ? 2.3 : 1.9} />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
