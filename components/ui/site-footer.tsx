import Link from "next/link";

type SiteFooterProps = {
  savedCount?: number;
};

export function SiteFooter({ savedCount }: SiteFooterProps) {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-5 px-5 py-8 text-xs text-muted sm:px-8 md:flex-row md:items-center md:justify-between">
        <Link
          href="/"
          className="font-display text-lg font-bold tracking-[-0.04em] text-forest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-2"
        >
          AeroDrift<span className="text-coral">.</span>
        </Link>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/#flight-search" className="transition hover:text-ink">
            Search flights
          </Link>
          <Link href="/#destinations" className="transition hover:text-ink">
            Destinations
          </Link>
          <Link href="/itineraries" className="transition hover:text-ink">
            Plan a trip
          </Link>
          <Link href="/Account/bookings" className="transition hover:text-ink">
            Bookings
          </Link>
        </nav>

        <p className="tabular-nums">
          {typeof savedCount === "number"
            ? `${savedCount} saved ${savedCount === 1 ? "place" : "places"}`
            : "© 2026 AeroDrift"}
        </p>
      </div>
    </footer>
  );
}
