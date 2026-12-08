import type { Metadata } from "next";
import { SiteFooter } from "../../components/ui/site-footer";
import { SiteHeader } from "../../components/ui/site-header";
import { ItineraryPlannerPage } from "../../components/travel/itinerary-planner-page";

export const metadata: Metadata = {
  title: "Plan an itinerary | AeroDrift",
  description: "Explore trip inspiration and build a personal day-by-day travel itinerary.",
};

type ItinerarySearchParams = {
  destination?: string | string[];
  startDate?: string | string[];
  days?: string | string[];
};

function firstValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] || "" : value || "";
}

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export default async function ItinerariesPage({
  searchParams,
}: {
  searchParams: Promise<ItinerarySearchParams>;
}) {
  const query = await searchParams;
  const initialDestination = firstValue(query.destination).trim().slice(0, 100);
  const requestedStartDate = firstValue(query.startDate);
  const initialStartDate = isCalendarDate(requestedStartDate) ? requestedStartDate : "";
  const requestedDayCount = Number(firstValue(query.days));
  const initialDayCount = Number.isInteger(requestedDayCount) && requestedDayCount >= 1 && requestedDayCount <= 14
    ? requestedDayCount
    : 10;

  return (
    <>
      <SiteHeader active="itineraries" />
      <main className="flex-1">
        <ItineraryPlannerPage
          initialDestination={initialDestination}
          initialStartDate={initialStartDate}
          initialDayCount={initialDayCount}
        />
      </main>
      <SiteFooter />
    </>
  );
}
