import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function ItineraryFeatureCard() {
  return (
    <section aria-labelledby="itinerary-feature-title" className="mx-auto w-full max-w-[1240px] px-5 pt-6 sm:px-8 sm:pt-8">
      <div className="grid overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_12px_35px_rgba(23,55,44,0.06)] md:grid-cols-[1.05fr_0.95fr]">
        <div className="relative min-h-[230px] bg-surface-muted sm:min-h-[300px]">
          <Image
            src="/travel-stories/itinerary-window.jpg"
            alt="A view of a tropical island and turquoise sea from an airplane window."
            fill
            sizes="(max-width: 767px) 100vw, 55vw"
            className="object-cover"
          />
        </div>
        <div className="flex flex-col items-start justify-center p-6 sm:p-9 lg:p-12">
          <p className="eyebrow">Ideas into itineraries</p>
          <h2 id="itinerary-feature-title" className="mt-2 font-display text-3xl font-bold leading-tight tracking-[-0.05em] text-ink">
            Plan your next journey
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-6 text-muted">
            Explore trip inspiration, build a day-by-day plan around your interests, and save it to your account.
          </p>
          <Link href="/itineraries" className="btn-primary mt-5">
            Explore itineraries
            <ArrowRight aria-hidden="true" size={15} />
          </Link>
          <Link href="/Account/bookings" className="mt-3 text-xs font-semibold text-forest underline underline-offset-4">
            Already booked? See your flight bookings
          </Link>
        </div>
      </div>
    </section>
  );
}
