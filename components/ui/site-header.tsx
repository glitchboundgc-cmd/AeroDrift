"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, Menu, Settings2, X } from "lucide-react";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { NotificationBell } from "./notification-bell";

type SiteHeaderProps = {
  active?: "home" | "search" | "results" | "itineraries" | "bookings" | "account" | "download";
};

const navItems = [
  { id: "home", href: "/", label: "Home" },
  { id: "destinations", href: "/#destinations", label: "Destinations" },
  { id: "itineraries", href: "/itineraries", label: "Plan a trip" },
  { id: "download", href: "/download", label: "Download" },
  { id: "bookings", href: "/Account/bookings", label: "Bookings" },
] as const;

export function SiteHeader({ active = "home" }: SiteHeaderProps) {
  const { status } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const isAuthenticated = status === "authenticated";
  const accountHref = isAuthenticated
    ? "/Account"
    : `/Login?callbackUrl=${encodeURIComponent("/")}`;

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  const activeId = active === "search" || active === "results"
    ? "home"
    : active === "account"
      ? "bookings"
      : active;

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1240px] items-center justify-between gap-6 px-5 sm:px-8">
        <Link
          href="/"
          className="font-display text-[22px] font-bold leading-none tracking-[-0.05em] text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
          aria-label="AeroDrift home"
        >
          AeroDrift<span className="text-coral">.</span>
        </Link>

        <nav aria-label="Primary" className="animate-fade hidden items-center gap-8 text-[13px] font-medium text-muted lg:flex">
          {navItems.map((item) => {
            const isActive = item.id === activeId;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={`relative py-2 transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 ${
                  isActive ? "font-bold text-ink" : ""
                }`}
              >
                {item.label}
                {isActive && (
                  <span aria-hidden="true" className="absolute inset-x-0 -bottom-[1px] h-px bg-forest" />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <NotificationBell />
          <Link href="/Account/preferences" aria-label="Settings" title="Settings" className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest">
            <Settings2 aria-hidden="true" size={18} />
          </Link>
          <Link
            href={accountHref}
            className="hidden h-9 items-center gap-2 rounded-lg bg-forest px-4 text-xs font-bold text-white transition hover:bg-forest-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2 lg:inline-flex"
          >
            {isAuthenticated ? "My account" : "Sign in"}
            <ArrowUpRight aria-hidden="true" size={14} strokeWidth={2.2} />
          </Link>

          <button
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls="site-mobile-menu"
            onClick={() => setMenuOpen((current) => !current)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-ink transition hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest lg:hidden"
          >
            {menuOpen ? <X aria-hidden="true" size={20} /> : <Menu aria-hidden="true" size={20} />}
          </button>
        </div>
      </div>

      {portalReady && menuOpen && createPortal(
        <div className="fixed inset-0 z-[100] lg:hidden">
          <button type="button" aria-label="Close navigation menu" onClick={() => setMenuOpen(false)} className="absolute inset-0 h-full w-full animate-fade bg-ink/35" />
          <aside id="site-mobile-menu" role="dialog" aria-modal="true" aria-label="Navigation menu" className="absolute inset-y-0 right-0 w-[min(22rem,88vw)] animate-menu-slide overflow-y-auto border-l border-line bg-paper px-5 py-5 shadow-2xl">
            <div className="mb-5 flex items-center justify-between border-b border-line pb-4">
              <span className="font-display text-lg font-bold text-ink">Menu</span>
              <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-lg text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest">
                <X aria-hidden="true" size={19} />
              </button>
            </div>
            <nav aria-label="Primary mobile" className="flex flex-col">
              {navItems.map((item, index) => (
                <Link key={item.id} href={item.href} onClick={() => setMenuOpen(false)} style={{ animationDelay: `${index * 45}ms` }}
                  className="flex min-h-12 animate-menu-item items-center justify-between border-b border-line text-sm font-semibold text-ink last:border-b-0">
                  {item.label}<ArrowRight aria-hidden="true" size={15} className="text-muted" />
                </Link>
              ))}
              <Link href="/Account/preferences" onClick={() => setMenuOpen(false)} className="flex min-h-12 items-center gap-2 border-b border-line text-sm font-semibold text-ink">
                <Settings2 aria-hidden="true" size={16} /> Settings
              </Link>
              <Link href={accountHref} onClick={() => setMenuOpen(false)} className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-forest text-xs font-bold text-white">
                {isAuthenticated ? "My account" : "Sign in"}<ArrowUpRight aria-hidden="true" size={14} />
              </Link>
            </nav>
          </aside>
        </div>,
        document.body,
      )}
    </header>
  );
}
