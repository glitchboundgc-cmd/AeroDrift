import { NextResponse } from "next/server";
import { ensureAccountUser, findAccountUser, getAccountSession } from "../../../lib/account-session";
import {
  generateItineraryDraft,
  getPlaceDetails,
  ItineraryProviderError,
  searchPlaceSuggestions,
  toItineraryPreferences,
  validateItineraryInput,
  type PlaceSuggestion,
} from "../../../lib/itinerary-planner";
import { prisma } from "../../../lib/prisma";

const maxRequestBytes = 16_384;
const generationLimit = 5;
const generationWindowMs = 24 * 60 * 60 * 1000;

function privateJson(body: unknown, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "private, no-store");
  return NextResponse.json(body, { status, headers: responseHeaders });
}

export async function GET() {
  const session = await getAccountSession();
  if (!session) return privateJson({ error: "Sign in to see saved itinerary plans." }, 401);

  try {
    const user = await findAccountUser(session);
    if (!user) return privateJson({ itineraries: [] });

    const itineraries = await prisma.itineraryPlan.findMany({
      where: { userId: user.id, deletedAt: null },
      select: {
        id: true,
        title: true,
        destination: true,
        startDate: true,
        endDate: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return privateJson({ itineraries });
  } catch (error) {
    console.error("[itineraries] Could not list plans.", error instanceof Error ? error.name : "unknown");
    return privateJson({ error: "Saved itinerary plans could not be loaded." }, 503);
  }
}

export async function POST(request: Request) {
  const session = await getAccountSession();
  if (!session) return privateJson({ error: "Sign in to generate and save itinerary plans." }, 401);

  let body: unknown;
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > maxRequestBytes) {
      return privateJson({ error: "The itinerary request is too large." }, 413);
    }
    body = JSON.parse(text);
  } catch {
    return privateJson({ error: "Send valid JSON itinerary details." }, 400);
  }

  const validated = validateItineraryInput(body);
  if (!validated.ok) return privateJson({ error: validated.error }, 400);
  if (!process.env.OPENAI_API_KEY) {
    return privateJson({ error: "Itinerary generation is not configured. Add OPENAI_API_KEY on the server." }, 503);
  }

  try {
    const user = await ensureAccountUser(session);
    const cutoff = new Date(Date.now() - generationWindowMs);
    await prisma.itineraryPlan.deleteMany({
      where: { userId: user.id, deletedAt: { lt: cutoff } },
    });
    const [recentCount, earliestRecentPlan] = await Promise.all([
      prisma.itineraryPlan.count({ where: { userId: user.id, createdAt: { gte: cutoff } } }),
      prisma.itineraryPlan.findFirst({
        where: { userId: user.id, createdAt: { gte: cutoff } },
        select: { createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    if (recentCount >= generationLimit) {
      const retryAfterSeconds = earliestRecentPlan
        ? Math.max(1, Math.ceil((earliestRecentPlan.createdAt.getTime() + generationWindowMs - Date.now()) / 1000))
        : 60;
      return privateJson(
        { error: `You can generate up to ${generationLimit} itinerary plans every 24 hours. Please try again later.` },
        429,
        { "Retry-After": String(retryAfterSeconds) },
      );
    }

    const [draftResult, placesResult, plannedPlacesResult] = await Promise.allSettled([
      generateItineraryDraft(validated.value),
      searchPlaceSuggestions(validated.value.destination),
      getPlaceDetails(validated.value.plannedVisits.map((visit) => visit.fsqPlaceId)),
    ]);

    if (draftResult.status === "rejected") {
      if (draftResult.reason instanceof ItineraryProviderError) {
        return privateJson({ error: draftResult.reason.message }, draftResult.reason.status);
      }
      console.error("[itineraries] OpenAI plan generation failed.", draftResult.reason instanceof Error ? draftResult.reason.name : "unknown");
      return privateJson({ error: "The itinerary could not be generated. Please try again." }, 502);
    }

    const draft = draftResult.value;
    const plan = {
      ...draft,
      days: draft.days.map((day) => ({
        ...day,
        plannedVisits: validated.value.plannedVisits
          .filter((visit) => visit.dayNumber === day.dayNumber)
          .map(({ time, fsqPlaceId }) => ({ time, fsqPlaceId })),
      })),
    };
    const preferences = toItineraryPreferences(validated.value);
    // Keep Foursquare place content response-only; persist the generated plan and user preferences.
    const record = await prisma.itineraryPlan.create({
      data: {
        userId: user.id,
        title: draft.title,
        destination: validated.value.destination,
        startDate: validated.value.startDate,
        endDate: validated.value.endDate,
        preferencesJson: JSON.stringify(preferences),
        planJson: JSON.stringify(plan),
      },
    });

    const warnings: string[] = [];
    let placeSuggestions: PlaceSuggestion[] = [];
    let plannedPlaceDetails: PlaceSuggestion[] = [];
    if (placesResult.status === "fulfilled") {
      placeSuggestions = placesResult.value;
    } else {
      const error = placesResult.reason;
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
      },
      placeSuggestions,
      plannedPlaceDetails,
      placeAttribution: placeSuggestions.length > 0 ? "Foursquare" : null,
      warnings,
    }, 201);
  } catch (error) {
    console.error("[itineraries] Could not save plan.", error instanceof Error ? error.name : "unknown");
    return privateJson({ error: "The itinerary could not be saved to your account." }, 503);
  }
}
