import { NextResponse } from "next/server";
import { findAccountUser, getAccountSession } from "../../../../lib/account-session";
import {
  getPlaceDetails,
  ItineraryProviderError,
  searchPlaceSuggestions,
  type ItineraryDraft,
  type ItineraryPreferences,
  type PlaceSuggestion,
} from "../../../../lib/itinerary-planner";
import { prisma } from "../../../../lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function privateJson(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(_request: Request, context: RouteContext) {
  const session = await getAccountSession();
  if (!session) return privateJson({ error: "Sign in to open this itinerary plan." }, 401);

  const { id } = await context.params;
  try {
    const user = await findAccountUser(session);
    if (!user) return privateJson({ error: "Itinerary plan not found." }, 404);

    const record = await prisma.itineraryPlan.findFirst({ where: { id, userId: user.id, deletedAt: null } });
    if (!record) return privateJson({ error: "Itinerary plan not found." }, 404);

    let plan: ItineraryDraft;
    let preferences: ItineraryPreferences;
    try {
      const parsedPlan: unknown = JSON.parse(record.planJson);
      const parsedPreferences: unknown = JSON.parse(record.preferencesJson);
      if (!isItineraryDraft(parsedPlan) || !isItineraryPreferences(parsedPreferences)) {
        throw new Error("Saved itinerary data has an invalid shape.");
      }
      plan = parsedPlan;
      preferences = parsedPreferences;
    } catch {
      console.error("[itineraries] Saved plan JSON is invalid.", record.id);
      return privateJson({ error: "This saved itinerary could not be read." }, 500);
    }

    const warnings: string[] = [];
    let placeSuggestions: PlaceSuggestion[] = [];
    let plannedPlaceDetails: PlaceSuggestion[] = [];
    const plannedPlaceIds = plan.days.flatMap((day) => day.plannedVisits || []).map((visit) => visit.fsqPlaceId);
    const [suggestionsResult, plannedPlacesResult] = await Promise.allSettled([
      searchPlaceSuggestions(record.destination),
      getPlaceDetails(plannedPlaceIds),
    ]);

    if (suggestionsResult.status === "fulfilled") {
      placeSuggestions = suggestionsResult.value;
    } else {
      const error = suggestionsResult.reason;
      if (error instanceof ItineraryProviderError) {
        warnings.push(error.message);
        console.warn("[itineraries] Foursquare Places suggestions unavailable.", error.status);
      } else {
        warnings.push("Live Foursquare Places suggestions are temporarily unavailable.");
        console.warn("[itineraries] Foursquare Places request failed.", error instanceof Error ? error.name : "unknown");
      }
    }

    if (plannedPlacesResult.status === "fulfilled") {
      plannedPlaceDetails = plannedPlacesResult.value.places;
      if (plannedPlacesResult.value.unavailableCount > 0) {
        warnings.push("Some scheduled location details are temporarily unavailable. Their saved times are still in your plan.");
      }
    } else {
      const error = plannedPlacesResult.reason;
      if (error instanceof ItineraryProviderError) {
        warnings.push(error.message);
        console.warn("[itineraries] Scheduled location details unavailable.", error.status);
      } else {
        warnings.push("Some scheduled location details are temporarily unavailable.");
        console.warn("[itineraries] Scheduled location detail lookup failed.", error instanceof Error ? error.name : "unknown");
      }
    }

    return privateJson({
      itinerary: {
        id: record.id,
        title: record.title,
        destination: record.destination,
        startDate: record.startDate,
        endDate: record.endDate,
        preferences,
        days: plan.days,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
      },
      placeSuggestions,
      plannedPlaceDetails,
      placeAttribution: placeSuggestions.length > 0 ? "Foursquare" : null,
      warnings,
    });
  } catch (error) {
    console.error("[itineraries] Could not load plan.", error instanceof Error ? error.name : "unknown");
    return privateJson({ error: "The saved itinerary could not be loaded." }, 503);
  }
}

function isItineraryDraft(value: unknown): value is ItineraryDraft {
  return isRecord(value)
    && typeof value.title === "string"
    && Array.isArray(value.days)
    && value.days.every((day) => isRecord(day)
      && (day.plannedVisits === undefined
        || (Array.isArray(day.plannedVisits) && day.plannedVisits.every(isStoredPlannedVisit))));
}

function isStoredPlannedVisit(value: unknown): value is { fsqPlaceId: string; time: string } {
  return isRecord(value)
    && typeof value.fsqPlaceId === "string"
    && /^[A-Za-z0-9_-]{1,120}$/.test(value.fsqPlaceId)
    && typeof value.time === "string"
    && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.time);
}

function isItineraryPreferences(value: unknown): value is ItineraryPreferences {
  return isRecord(value)
    && typeof value.destination === "string"
    && typeof value.startDate === "string"
    && typeof value.endDate === "string";
}

export async function DELETE(_request: Request, context: RouteContext) {
  const session = await getAccountSession();
  if (!session) return privateJson({ error: "Sign in to delete this itinerary plan." }, 401);

  const { id } = await context.params;
  try {
    const user = await findAccountUser(session);
    if (!user) return privateJson({ error: "Itinerary plan not found." }, 404);

    const deleted = await prisma.itineraryPlan.updateMany({
      where: { id, userId: user.id, deletedAt: null },
      data: {
        deletedAt: new Date(),
        title: "",
        destination: "",
        startDate: "",
        endDate: "",
        preferencesJson: "{}",
        planJson: "{}",
      },
    });
    if (deleted.count === 0) return privateJson({ error: "Itinerary plan not found." }, 404);

    return privateJson({ ok: true });
  } catch (error) {
    console.error("[itineraries] Could not delete plan.", error instanceof Error ? error.name : "unknown");
    return privateJson({ error: "The saved itinerary could not be deleted." }, 503);
  }
}
