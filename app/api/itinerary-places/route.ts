import { NextResponse } from "next/server";
import { getAccountSession } from "../../../lib/account-session";
import { ItineraryProviderError, searchPlaceSuggestions } from "../../../lib/itinerary-planner";

export const dynamic = "force-dynamic";

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: Request) {
  const session = await getAccountSession();
  if (!session) return privateJson({ error: "Sign in to search places for your day plan." }, 401);

  const searchParams = new URL(request.url).searchParams;
  const destination = searchParams.get("destination")?.trim() || "";
  const query = searchParams.get("q")?.trim() || "";
  if (destination.length < 2 || destination.length > 100 || query.length < 2 || query.length > 80) {
    return privateJson({ error: "Enter a destination and a place search between 2 and 80 characters." }, 400);
  }

  try {
    const places = await searchPlaceSuggestions(destination, query);
    return privateJson({ places, attribution: places.length > 0 ? "Foursquare" : null });
  } catch (error) {
    if (error instanceof ItineraryProviderError) {
      console.warn("[itinerary-places] Place lookup unavailable.", error.status);
      return privateJson({ error: error.message }, error.status);
    }

    console.error("[itinerary-places] Place lookup failed.", error instanceof Error ? error.name : "unknown");
    return privateJson({ error: "Place search could not be completed." }, 502);
  }
}
