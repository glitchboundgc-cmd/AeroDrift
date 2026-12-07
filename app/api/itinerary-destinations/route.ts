import { NextResponse } from "next/server";
import {
  DestinationSearchError,
  searchDestinationOptions,
  searchDestinationPhoto,
} from "../../../lib/itinerary-destination-search";

export const dynamic = "force-dynamic";

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() || "";
  if (query.length < 2 || query.length > 100) {
    return privateJson({ error: "Search for a destination between 2 and 100 characters." }, 400);
  }

  const [optionsResult, photoResult] = await Promise.allSettled([
    searchDestinationOptions(query),
    searchDestinationPhoto(query),
  ]);

  if (optionsResult.status === "rejected") {
    const error = optionsResult.reason;
    if (error instanceof DestinationSearchError) {
      console.warn("[itinerary-destinations] Location lookup unavailable.", error.status);
      return privateJson({ error: error.message }, error.status);
    }
    console.error("[itinerary-destinations] Location lookup failed.", error instanceof Error ? error.name : "unknown");
    return privateJson({ error: "Destination search could not be completed." }, 502);
  }

  let photo = null;
  let photoError: string | null = null;
  if (photoResult.status === "fulfilled") {
    photo = photoResult.value;
    if (!photo && optionsResult.value.length > 0) {
      photoError = "No licensed scenery photo was found for this destination.";
    }
  } else {
    const error = photoResult.reason;
    if (error instanceof DestinationSearchError) {
      photoError = error.message;
      console.warn("[itinerary-destinations] Scenery photo unavailable.", error.status);
    } else {
      photoError = "The destination photo preview is unavailable.";
      console.warn("[itinerary-destinations] Photo lookup failed.", error instanceof Error ? error.name : "unknown");
    }
  }

  return privateJson({
    suggestions: optionsResult.value,
    photo,
    photoError,
  });
}
