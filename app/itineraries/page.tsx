import type { Metadata } from "next";
import { SiteFooter } from "../../components/ui/site-footer";
import { SiteHeader } from "../../components/ui/site-header";
import { ItineraryPlannerPage } from "../../components/travel/itinerary-planner-page";

export const metadata: Metadata = {
  title: "Plan an itinerary | AeroDrift",
  description: "Explore trip inspiration and build a personal day-by-day travel itinerary.",
};

export default function ItinerariesPage() {
  return (
    <>
      <SiteHeader active="itineraries" />
      <main className="flex-1">
        <ItineraryPlannerPage />
      </main>
      <SiteFooter />
    </>
  );
}
