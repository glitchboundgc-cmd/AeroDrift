"use client";

import Image from "next/image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowDown, ArrowRight, CalendarDays, Clock3, MapPin, Trash2, Users } from "lucide-react";
import type { DestinationOption, DestinationPhoto } from "../../lib/itinerary-destination-search";
import type {
  ItineraryActivity,
  ItineraryDay,
  ItineraryPreferences,
  PlaceSuggestion,
} from "../../lib/itinerary-planner";
import {
  ItineraryDayLocationPlanner,
  type PlannedLocationSelection,
} from "./itinerary-day-location-planner";

type CuratedJourney = {
  destination: string;
  nights: number;
  title: string;
  summary: string;
  image: string;
  imageAlt: string;
  secondaryImage: string;
  secondaryImageAlt: string;
};

type ItinerarySummary = {
  id: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  createdAt: string;
};

type SavedItinerary = ItinerarySummary & {
  preferences: ItineraryPreferences;
  days: ItineraryDay[];
  updatedAt?: string;
};

type ItineraryResponse = {
  itinerary?: SavedItinerary;
  placeSuggestions?: PlaceSuggestion[];
  plannedPlaceDetails?: PlaceSuggestion[];
  placeAttribution?: string | null;
  warnings?: string[];
  error?: string;
};

type DestinationSearchResponse = {
  suggestions?: DestinationOption[];
  photo?: DestinationPhoto | null;
  photoError?: string | null;
  error?: string;
};

const maxPlannedLocations = 14;
const maxDailyPlannedLocations = 2;

const curatedJourneys: CuratedJourney[] = [
  {
    destination: "Sri Lanka",
    nights: 9,
    title: "Highlights & Beach Retreat",
    summary: "Temples, tea country, and time to unwind by the coast.",
    image: "/travel-stories/tropical-escape.jpg",
    imageAlt: "A tropical beach and boat, offered as general trip inspiration.",
    secondaryImage: "/travel-stories/lakeside-escape.jpg",
    secondaryImageAlt: "Travelers planning a route by a lakeside, shown as general trip inspiration.",
  },
  {
    destination: "Thailand",
    nights: 9,
    title: "Highlights of Thailand",
    summary: "A culture-rich escape with room for a Khao Sok adventure.",
    image: "/travel-stories/khao-sok-boat.avif",
    imageAlt: "A traveler looking toward limestone mountains from a boat in Khao Sok, Thailand.",
    secondaryImage: "/travel-stories/backpacker-map.jpg",
    secondaryImageAlt: "A traveler studying a map, shown as general trip inspiration.",
  },
  {
    destination: "South Africa",
    nights: 10,
    title: "Simply South Africa",
    summary: "Mix city discoveries, open landscapes, and coastal days.",
    image: "/travel-stories/coastal-walk.jpg",
    imageAlt: "Travelers walking a coastal path, offered as general trip inspiration.",
    secondaryImage: "/travel-stories/hiking-together.jpg",
    secondaryImageAlt: "Travelers hiking together, shown as general trip inspiration.",
  },
];

function isoDateString(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(dateString: string, days: number) {
  const [year, month, day] = dateString.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatPeriod(value: ItineraryActivity["period"]) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function defaultStartDate() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 30);
  return isoDateString(date);
}

function isDateInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function normalizeDayCount(value: number) {
  return Number.isInteger(value) && value >= 1 && value <= 14 ? value : 10;
}

function findCuratedJourney(destination: string) {
  const normalizedDestination = destination.toLowerCase();
  return curatedJourneys.find((journey) => normalizedDestination.includes(journey.destination.toLowerCase()));
}

function destinationContext(option: DestinationOption) {
  const context = option.destination.split(", ").slice(1).join(", ");
  if (context) return context;
  return option.country.toLowerCase() === option.name.toLowerCase() ? "" : option.country;
}

function formatTripLength(dayCount: number) {
  const nightCount = Math.max(0, dayCount - 1);
  const nightLabel = nightCount === 1 ? "Night" : "Nights";
  const dayLabel = dayCount === 1 ? "Day" : "Days";
  return `${nightCount} ${nightLabel} / ${dayCount} ${dayLabel} Itinerary`;
}

function tripDayCount(startDate: string, endDate: string) {
  const start = new Date(`${startDate}T00:00:00.000Z`).getTime();
  const end = new Date(`${endDate}T00:00:00.000Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 1;
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function ItineraryPlannerPage({
  initialDestination = "",
  initialStartDate = "",
  initialDayCount = 10,
}: {
  initialDestination?: string;
  initialStartDate?: string;
  initialDayCount?: number;
}) {
  const { status } = useSession();
  const [destination, setDestination] = useState(initialDestination);
  const [destinationOptions, setDestinationOptions] = useState<DestinationOption[]>([]);
  const [destinationPhoto, setDestinationPhoto] = useState<DestinationPhoto | null>(null);
  const [isDestinationSearching, setIsDestinationSearching] = useState(false);
  const [destinationSearchError, setDestinationSearchError] = useState("");
  const [isDestinationMenuOpen, setIsDestinationMenuOpen] = useState(false);
  const [activeDestinationIndex, setActiveDestinationIndex] = useState(-1);
  const [startDate, setStartDate] = useState(() => (
    isDateInput(initialStartDate) ? initialStartDate : defaultStartDate()
  ));
  const [endDate, setEndDate] = useState(() => {
    const tripStartDate = isDateInput(initialStartDate) ? initialStartDate : defaultStartDate();
    return addDays(tripStartDate, normalizeDayCount(initialDayCount) - 1);
  });
  const [partySize, setPartySize] = useState(2);
  const [pace, setPace] = useState<ItineraryPreferences["pace"]>("balanced");
  const [budgetLevel, setBudgetLevel] = useState<ItineraryPreferences["budgetLevel"]>("moderate");
  const [interests, setInterests] = useState("");
  const [plannedLocations, setPlannedLocations] = useState<PlannedLocationSelection[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [savedItineraries, setSavedItineraries] = useState<ItinerarySummary[]>([]);
  const [listError, setListError] = useState("");
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);
  const [itinerary, setItinerary] = useState<SavedItinerary | null>(null);
  const [placeSuggestions, setPlaceSuggestions] = useState<PlaceSuggestion[]>([]);
  const [plannedPlaceDetails, setPlannedPlaceDetails] = useState<PlaceSuggestion[]>([]);
  const [placeAttribution, setPlaceAttribution] = useState("");
  const [loadingPlanId, setLoadingPlanId] = useState("");
  const [deletingPlanId, setDeletingPlanId] = useState("");
  const [savedPlanMessage, setSavedPlanMessage] = useState("");
  const plannedDayCount = tripDayCount(startDate, endDate);

  useEffect(() => {
    setPlannedLocations((current) => current.filter((visit) => visit.dayNumber <= plannedDayCount));
  }, [plannedDayCount]);

  useEffect(() => {
    if (status !== "authenticated") {
      setSavedItineraries([]);
      setIsLoadingSaved(false);
      return;
    }

    const controller = new AbortController();
    setIsLoadingSaved(true);
    setListError("");
    fetch("/api/itineraries", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Saved itineraries could not be loaded.");
        if (!Array.isArray(result.itineraries)) throw new Error("Saved itineraries returned an invalid response.");
        setSavedItineraries(result.itineraries as ItinerarySummary[]);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setListError(cause instanceof Error ? cause.message : "Saved itineraries could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingSaved(false);
      });

    return () => controller.abort();
  }, [status]);

  useEffect(() => {
    const query = destination.trim();
    if (query.length < 2) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      setIsDestinationSearching(true);
      setDestinationSearchError("");
      fetch(`/api/itinerary-destinations?q=${encodeURIComponent(query)}`, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (response) => {
          const result = await response.json() as DestinationSearchResponse;
          if (!response.ok) throw new Error(result.error || "Destination search is temporarily unavailable.");
          setDestinationOptions(Array.isArray(result.suggestions) ? result.suggestions : []);
          setDestinationPhoto(result.photo || null);
          setDestinationSearchError(result.photoError || "");
          setActiveDestinationIndex(-1);
        })
        .catch((cause: unknown) => {
          if (cause instanceof DOMException && cause.name === "AbortError") return;
          setDestinationOptions([]);
          setDestinationPhoto(null);
          setDestinationSearchError(cause instanceof Error
            ? cause.message
            : "Destination search is temporarily unavailable.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsDestinationSearching(false);
        });
    }, 650);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [destination]);

  const updateDestinationSearch = (value: string) => {
    if (value.trim().toLowerCase() !== destination.trim().toLowerCase()) {
      setPlannedLocations([]);
    }
    setDestination(value);
    setDestinationOptions([]);
    setDestinationPhoto(null);
    setDestinationSearchError("");
    setError("");
    setIsDestinationSearching(value.trim().length >= 2);
    setIsDestinationMenuOpen(true);
    setActiveDestinationIndex(-1);
  };

  const chooseDestination = (option: DestinationOption) => {
    const alreadySearched = option.destination.toLowerCase() === destination.trim().toLowerCase();
    if (!alreadySearched) setPlannedLocations([]);
    setDestination(option.destination);
    setDestinationOptions([option]);
    if (!alreadySearched) setDestinationPhoto(null);
    setDestinationSearchError("");
    setError("");
    setIsDestinationSearching(!alreadySearched && option.destination.length >= 2);
    setIsDestinationMenuOpen(false);
    setActiveDestinationIndex(-1);
  };

  const chooseJourney = (journey: CuratedJourney) => {
    setPlannedLocations([]);
    setDestination(journey.destination);
    setDestinationOptions([]);
    setDestinationPhoto(null);
    setDestinationSearchError("");
    setIsDestinationSearching(true);
    setIsDestinationMenuOpen(false);
    setEndDate(addDays(startDate, journey.nights));
    setError("");
    setSavedPlanMessage("");
    document.getElementById("itinerary-builder")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const addPlannedLocation = (dayNumber: number, place: PlaceSuggestion, time: string) => {
    setError("");
    setPlannedLocations((current) => {
      if (current.length >= maxPlannedLocations
        || current.filter((visit) => visit.dayNumber === dayNumber).length >= maxDailyPlannedLocations
        || current.some((visit) => visit.dayNumber === dayNumber && visit.place.fsqPlaceId === place.fsqPlaceId)) {
        return current;
      }
      return [...current, { dayNumber, time, place }];
    });
  };

  const updatePlannedLocationTime = (dayNumber: number, fsqPlaceId: string, time: string) => {
    setError("");
    if (plannedLocations.some((visit) => (
      visit.dayNumber === dayNumber
      && visit.place.fsqPlaceId !== fsqPlaceId
      && visit.time === time
    ))) {
      setError("Choose a different time for each location on the same day.");
      return;
    }
    setPlannedLocations((current) => current.map((visit) => (
      visit.dayNumber === dayNumber && visit.place.fsqPlaceId === fsqPlaceId ? { ...visit, time } : visit
    )));
  };

  const removePlannedLocation = (dayNumber: number, fsqPlaceId: string) => {
    setError("");
    setPlannedLocations((current) => current.filter((visit) => (
      visit.dayNumber !== dayNumber || visit.place.fsqPlaceId !== fsqPlaceId
    )));
  };

  const generateItinerary = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setWarnings([]);
    setSavedPlanMessage("");
    setIsDestinationMenuOpen(false);
    setItinerary(null);
    setPlaceSuggestions([]);
    setPlannedPlaceDetails([]);
    setPlaceAttribution("");

    if (status !== "authenticated") {
      setError("Sign in to create and save an itinerary.");
      return;
    }

    setIsGenerating(true);
    try {
      const response = await fetch("/api/itineraries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          destination,
          startDate,
          endDate,
          partySize,
          pace,
          budgetLevel,
          interests: interests.split(",").map((interest) => interest.trim()).filter(Boolean),
          plannedVisits: plannedLocations
            .filter((visit) => visit.dayNumber <= plannedDayCount)
            .map(({ dayNumber, time, place }) => ({
            dayNumber,
            time,
            fsqPlaceId: place.fsqPlaceId,
            })),
        }),
      });
      const result = await response.json() as ItineraryResponse;
      if (!response.ok) throw new Error(result.error || "The itinerary could not be created.");
      if (!result.itinerary || !Array.isArray(result.itinerary.days)) {
        throw new Error("The itinerary service returned an invalid plan.");
      }

      setItinerary(result.itinerary);
      setPlaceSuggestions(Array.isArray(result.placeSuggestions) ? result.placeSuggestions : []);
      setPlannedPlaceDetails(Array.isArray(result.plannedPlaceDetails) ? result.plannedPlaceDetails : []);
      setPlaceAttribution(result.placeAttribution || "");
      setWarnings(Array.isArray(result.warnings) ? result.warnings : []);
      setSavedItineraries((current) => [
        {
          id: result.itinerary!.id,
          title: result.itinerary!.title,
          destination: result.itinerary!.destination,
          startDate: result.itinerary!.startDate,
          endDate: result.itinerary!.endDate,
          createdAt: result.itinerary!.createdAt,
        },
        ...current.filter((saved) => saved.id !== result.itinerary!.id),
      ].slice(0, 50));
      window.requestAnimationFrame(() => {
        document.getElementById("itinerary-result")?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The itinerary could not be created.");
    } finally {
      setIsGenerating(false);
    }
  };

  const openSavedItinerary = async (id: string) => {
    setLoadingPlanId(id);
    setError("");
    setWarnings([]);
    setSavedPlanMessage("");
    try {
      const response = await fetch(`/api/itineraries/${encodeURIComponent(id)}`, { cache: "no-store" });
      const result = await response.json() as ItineraryResponse;
      if (!response.ok) throw new Error(result.error || "The saved itinerary could not be opened.");
      if (!result.itinerary || !Array.isArray(result.itinerary.days)) {
        throw new Error("The saved itinerary service returned an invalid plan.");
      }
      setItinerary(result.itinerary);
      setDestination(result.itinerary.destination);
      setDestinationOptions([]);
      setDestinationPhoto(null);
      setDestinationSearchError("");
      setIsDestinationSearching(result.itinerary.destination.length >= 2);
      setIsDestinationMenuOpen(false);
      setStartDate(result.itinerary.startDate);
      setEndDate(result.itinerary.endDate);
      setPlaceSuggestions(Array.isArray(result.placeSuggestions) ? result.placeSuggestions : []);
      setPlannedPlaceDetails(Array.isArray(result.plannedPlaceDetails) ? result.plannedPlaceDetails : []);
      setPlaceAttribution(result.placeAttribution || "");
      setPlannedLocations([]);
      setWarnings(Array.isArray(result.warnings) ? result.warnings : []);
      document.getElementById("itinerary-result")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The saved itinerary could not be opened.");
    } finally {
      setLoadingPlanId("");
    }
  };

  const deleteSavedItinerary = async (id: string) => {
    setDeletingPlanId(id);
    setListError("");
    setSavedPlanMessage("");
    try {
      const response = await fetch(`/api/itineraries/${encodeURIComponent(id)}`, {
        method: "DELETE",
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The itinerary could not be deleted.");
      setSavedItineraries((current) => current.filter((saved) => saved.id !== id));
      if (itinerary?.id === id) {
        setItinerary(null);
        setPlaceSuggestions([]);
        setPlannedPlaceDetails([]);
      }
      setSavedPlanMessage("Itinerary deleted.");
    } catch (cause) {
      setListError(cause instanceof Error ? cause.message : "The itinerary could not be deleted.");
    } finally {
      setDeletingPlanId("");
    }
  };

  const itineraryJourney = itinerary ? findCuratedJourney(itinerary.destination) : undefined;
  const previewJourney = findCuratedJourney(destination);
  const liveInterests = interests.split(",").map((interest) => interest.trim()).filter(Boolean).slice(0, 8);
  const liveTripLength = formatTripLength(tripDayCount(startDate, endDate));
  const itineraryPhoto = itinerary
    && destinationPhoto?.destination.toLowerCase() === itinerary.destination.toLowerCase()
    ? destinationPhoto
    : null;

  return (
    <div className="pb-16">
      <section className="mx-auto w-full max-w-[1440px] px-5 pt-9 sm:px-8 sm:pt-12">
        <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="eyebrow eyebrow-accent">AeroDrift journeys</p>
            <h1 className="mt-2 text-4xl font-bold leading-tight tracking-[-0.05em] text-ink sm:text-5xl">
              Find a trip that feels like yours.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
              Start with a little inspiration, then shape each day around your dates, travel pace, and interests.
            </p>
          </div>
          <a href="#itinerary-builder" className="inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-full border border-line-strong px-4 text-xs font-bold text-forest transition hover:bg-paper sm:self-auto">
            Build your itinerary <ArrowDown aria-hidden="true" size={15} />
          </a>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {curatedJourneys.map((journey) => (
            <button
              key={journey.destination}
              type="button"
              onClick={() => chooseJourney(journey)}
              aria-label={`Plan ${journey.nights} nights in ${journey.destination}: ${journey.title}`}
              className="group relative isolate flex min-h-[410px] overflow-hidden rounded-sm bg-forest text-left text-white shadow-[0_12px_30px_rgba(20,33,26,0.12)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_38px_rgba(20,33,26,0.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest focus-visible:ring-offset-4 sm:min-h-[470px]"
            >
              <Image
                src={journey.image}
                alt={journey.imageAlt}
                fill
                sizes="(max-width: 767px) 100vw, (max-width: 1200px) 33vw, 460px"
                loading={journey.destination === "Sri Lanka" ? "eager" : "lazy"}
                className="absolute inset-0 -z-20 object-cover transition duration-700 group-hover:scale-[1.04]"
              />
              <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/20 to-black/5" />
              <span className="mt-auto flex w-full flex-col p-6 sm:p-7">
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/85">
                  {journey.nights} nights · {journey.destination}
                </span>
                <span className="mt-2 max-w-[17rem] font-display text-3xl font-bold leading-[1.08] tracking-[-0.035em] sm:text-[34px]">
                  {journey.title}
                </span>
                <span className="mt-3 max-w-sm text-sm leading-5 text-white/85">{journey.summary}</span>
                <span className="mt-6 flex items-center justify-between gap-4 border-t border-white/35 pt-4">
                  <span className="text-sm font-semibold">Build this itinerary</span>
                  <span aria-hidden="true" className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-white transition group-hover:bg-white group-hover:text-forest">
                    <ArrowRight size={20} />
                  </span>
                </span>
              </span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-right text-[11px] text-muted">Photos are for inspiration; your plan is tailored to your trip details.</p>
      </section>

      <section id="itinerary-builder" className="mx-auto mt-14 w-full max-w-[1180px] scroll-mt-24 px-5 sm:px-8">
        <div className="grid gap-7 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
          <div className="lg:pt-5">
            <p className="eyebrow eyebrow-accent">Make it your own</p>
            <h2 className="mt-2 text-3xl font-bold leading-tight tracking-[-0.045em] text-ink sm:text-4xl">
              Your trip, day by day.
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted">
              Tell us where and when you’re going. We’ll draft a practical daily plan and look up real places to explore.
            </p>
            {status !== "authenticated" && (
              <div className="mt-6 rounded-xl border border-line bg-paper p-4">
                <p className="text-sm font-bold text-ink">Your plan is saved to your account</p>
                <p className="mt-1 text-xs leading-5 text-muted">Sign in before creating an itinerary so you can return to it later.</p>
                <Link
                  href={`/Login?callbackUrl=${encodeURIComponent("/itineraries")}`}
                  className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-lg bg-forest px-4 text-xs font-bold text-white transition hover:bg-forest-deep"
                >
                  Sign in to plan <ArrowRight aria-hidden="true" size={14} />
                </Link>
              </div>
            )}
          </div>

          <form onSubmit={generateItinerary} className="panel grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
            <div className="relative sm:col-span-2">
              <label htmlFor="itinerary-destination" className="mb-1.5 block text-xs font-bold text-ink">
                Search for a city or country
              </label>
              <div className="relative">
                <MapPin aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  id="itinerary-destination"
                  className="field-control pl-10"
                  name="destination"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={isDestinationMenuOpen && destination.trim().length >= 2}
                  aria-controls="destination-suggestions"
                  aria-activedescendant=                  {isDestinationMenuOpen && activeDestinationIndex >= 0 && destinationOptions[activeDestinationIndex]
                    ? `destination-option-${activeDestinationIndex}`
                    : undefined}
                  autoComplete="off"
                  maxLength={100}
                  minLength={2}
                  placeholder="Start typing a city or country"
                  required
                  value={destination}
                  onFocus={() => setIsDestinationMenuOpen(true)}
                  onBlur={() => window.setTimeout(() => setIsDestinationMenuOpen(false), 120)}
                  onChange={(event) => updateDestinationSearch(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") {
                      setIsDestinationMenuOpen(false);
                    } else if (event.key === "ArrowDown" && destinationOptions.length > 0) {
                      event.preventDefault();
                      setIsDestinationMenuOpen(true);
                      setActiveDestinationIndex((index) => index < 0 ? 0 : (index + 1) % destinationOptions.length);
                    } else if (event.key === "ArrowUp" && destinationOptions.length > 0) {
                      event.preventDefault();
                      setIsDestinationMenuOpen(true);
                      setActiveDestinationIndex((index) => index < 0
                        ? destinationOptions.length - 1
                        : (index - 1 + destinationOptions.length) % destinationOptions.length);
                    } else if (
                      event.key === "Enter"
                      && isDestinationMenuOpen
                      && destinationOptions[activeDestinationIndex >= 0 ? activeDestinationIndex : 0]
                    ) {
                      event.preventDefault();
                      chooseDestination(destinationOptions[activeDestinationIndex >= 0 ? activeDestinationIndex : 0]);
                    }
                  }}
                />
                {isDestinationMenuOpen && destination.trim().length >= 2 && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-line-strong bg-white shadow-[0_16px_40px_rgba(20,33,26,0.18)]">
                    {destinationPhoto && (
                      <div className="relative h-36 bg-paper">
                        <Image
                          src={destinationPhoto.url}
                          alt={destinationPhoto.alt}
                          fill
                          sizes="(max-width: 700px) 90vw, 600px"
                          className="object-cover"
                        />
                        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/75 to-transparent px-3 pb-2 pt-8 text-white">
                          <span className="text-xs font-bold">{destinationPhoto.destination}</span>
                          <a
                            href={destinationPhoto.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="max-w-[65%] text-right text-[10px] underline underline-offset-2"
                          >
                            Photo: {destinationPhoto.attribution}
                          </a>
                        </div>
                      </div>
                    )}
                    {isDestinationSearching && (
                      <p role="status" className="px-4 py-3 text-xs text-muted">Searching destinations and scenery…</p>
                    )}
                    {!isDestinationSearching && destinationSearchError && (
                      <p role="status" className="px-4 py-3 text-xs text-muted">{destinationSearchError}</p>
                    )}
                    {!isDestinationSearching && !destinationSearchError && destinationOptions.length === 0 && (
                      <p className="px-4 py-3 text-xs text-muted">No city or country matches yet. Keep typing or use your own destination.</p>
                    )}
                    {destinationOptions.length > 0 && (
                      <ul id="destination-suggestions" role="listbox" aria-label="Destination suggestions" className="max-h-56 overflow-y-auto py-1">
                        {destinationOptions.map((option, index) => (
                          <li key={option.id}>
                            <button
                              id={`destination-option-${index}`}
                              type="button"
                              role="option"
                              aria-selected={index === activeDestinationIndex}
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => chooseDestination(option)}
                              className={`flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2 text-left transition ${
                                index === activeDestinationIndex ? "bg-paper" : "hover:bg-paper"
                              }`}
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold text-ink">{option.name}</span>
                                <span className="mt-0.5 block truncate text-[11px] text-muted">
                                  {destinationContext(option)}
                                </span>
                              </span>
                              <span className="shrink-0 rounded-full bg-mint px-2.5 py-1 text-[10px] font-semibold capitalize text-forest">
                                {option.type}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="border-t border-line px-4 py-2 text-[10px] leading-4 text-muted">
                      Location data ©{" "}
                      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                        OpenStreetMap contributors
                      </a>{" "}
                      · search by Photon
                    </p>
                  </div>
                )}
              </div>
            </div>

            <label>
              <span className="mb-1.5 block text-xs font-bold text-ink">Start date</span>
              <span className="relative block">
                <CalendarDays aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className="field-control pl-10"
                  type="date"
                  required
                  min={isoDateString(new Date())}
                  value={startDate}
                  onChange={(event) => {
                    setError("");
                    setStartDate(event.target.value);
                    if (event.target.value && endDate < event.target.value) setEndDate(event.target.value);
                  }}
                />
              </span>
            </label>

            <label>
              <span className="mb-1.5 block text-xs font-bold text-ink">End date</span>
              <span className="relative block">
                <CalendarDays aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className="field-control pl-10"
                  type="date"
                  required
                  min={startDate}
                  max={startDate ? addDays(startDate, 13) : undefined}
                  value={endDate}
                  onChange={(event) => {
                    setError("");
                    setEndDate(event.target.value);
                  }}
                />
              </span>
            </label>

            <label>
              <span className="mb-1.5 block text-xs font-bold text-ink">Trip length</span>
              <select
                className="field-control"
                value={plannedDayCount}
                disabled={!startDate}
                onChange={(event) => {
                  const dayCount = Number(event.target.value);
                  if (!Number.isInteger(dayCount) || dayCount < 1 || dayCount > 14 || !startDate) return;
                  setError("");
                  setEndDate(addDays(startDate, dayCount - 1));
                }}
              >
                {Array.from({ length: 14 }, (_, index) => {
                  const dayCount = index + 1;
                  return (
                    <option key={dayCount} value={dayCount}>
                      {dayCount} {dayCount === 1 ? "day" : "days"}
                    </option>
                  );
                })}
              </select>
              <span className="mt-1 block text-[11px] text-muted">Changing this updates the end date.</span>
            </label>

            <label>
              <span className="mb-1.5 block text-xs font-bold text-ink">Travelers</span>
              <span className="relative block">
                <Users aria-hidden="true" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <select className="field-control pl-10" value={partySize} onChange={(event) => {
                  setError("");
                  setPartySize(Number(event.target.value));
                }}>
                  {Array.from({ length: 12 }, (_, index) => index + 1).map((count) => (
                    <option key={count} value={count}>{count} {count === 1 ? "traveler" : "travelers"}</option>
                  ))}
                </select>
              </span>
            </label>

            <label>
              <span className="mb-1.5 block text-xs font-bold text-ink">Travel pace</span>
              <select className="field-control" value={pace} onChange={(event) => {
                setError("");
                setPace(event.target.value as ItineraryPreferences["pace"]);
              }}>
                <option value="relaxed">Relaxed</option>
                <option value="balanced">Balanced</option>
                <option value="packed">See as much as possible</option>
              </select>
            </label>

            <label>
              <span className="mb-1.5 block text-xs font-bold text-ink">Budget feel</span>
              <select className="field-control" value={budgetLevel} onChange={(event) => {
                setError("");
                setBudgetLevel(event.target.value as ItineraryPreferences["budgetLevel"]);
              }}>
                <option value="budget">Budget-conscious</option>
                <option value="moderate">Moderate</option>
                <option value="comfortable">Comfortable</option>
                <option value="luxury">Luxury</option>
              </select>
            </label>

            <label className="sm:col-span-2">
              <span className="mb-1.5 block text-xs font-bold text-ink">What do you enjoy?</span>
              <input
                className="field-control"
                maxLength={340}
                placeholder="Culture, food, nature (separate with commas)"
                value={interests}
                onChange={(event) => {
                  setError("");
                  setInterests(event.target.value);
                }}
              />
              <span className="mt-1 block text-[11px] text-muted">Add up to eight interests, separated by commas.</span>
            </label>

            <fieldset className="sm:col-span-2 rounded-xl border border-line bg-paper p-4 sm:p-5">
              <legend className="px-1 text-sm font-bold text-ink">Plan places for each day</legend>
              <p className="mt-1 text-xs leading-5 text-muted">
                Search Foursquare&apos;s destination-specific place index, add up to {maxDailyPlannedLocations} stops per day, and set each visit time.
                Times are local to the destination; confirm opening hours and travel times before you go.
              </p>
              {status !== "authenticated" ? (
                <p className="mt-3 rounded-lg border border-line bg-white px-3 py-2 text-xs text-muted">
                  Sign in to search and save planned locations.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {Array.from({ length: plannedDayCount }, (_, index) => {
                    const dayNumber = index + 1;
                    const dayDate = addDays(startDate, index);
                    const dayLocations = plannedLocations.filter((visit) => visit.dayNumber === dayNumber);
                    return (
                      <details
                        key={`${destination}-${dayNumber}-${status}`}
                        open={dayNumber === 1}
                        className="rounded-lg border border-line bg-white px-3"
                      >
                        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 text-xs font-bold text-ink marker:hidden">
                          <span>Day {dayNumber} · {formatDate(dayDate)}</span>
                          <span className="text-[10px] font-semibold text-forest">{dayLocations.length}/2 stops</span>
                        </summary>
                        <ItineraryDayLocationPlanner
                          dayNumber={dayNumber}
                          date={dayDate}
                          destination={destination}
                          isAuthenticated={status === "authenticated"}
                          canAddLocation={plannedLocations.length < maxPlannedLocations && dayLocations.length < maxDailyPlannedLocations}
                          selected={dayLocations}
                          onAdd={(place, time) => addPlannedLocation(dayNumber, place, time)}
                          onChangeTime={(fsqPlaceId, time) => updatePlannedLocationTime(dayNumber, fsqPlaceId, time)}
                          onRemove={(fsqPlaceId) => removePlannedLocation(dayNumber, fsqPlaceId)}
                        />
                      </details>
                    );
                  })}
                </div>
              )}
              {plannedLocations.length >= maxPlannedLocations && (
                <p role="status" className="mt-3 text-xs font-semibold text-forest">
                  Your trip has reached the {maxPlannedLocations}-location limit. Remove a stop to schedule a different one.
                </p>
              )}
              <p className="mt-3 text-[10px] leading-4 text-muted">
                Foursquare&apos;s index may not include every landmark or business. Search is limited to {maxPlannedLocations} stops across your trip.
              </p>
            </fieldset>

            <div aria-live="polite" className="sm:col-span-2 grid overflow-hidden rounded-xl border border-line bg-white sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
              <div className="relative min-h-[190px] bg-paper sm:min-h-[230px]">
                <Image
                  src={destinationPhoto?.url || previewJourney?.image || "/travel-stories/itinerary-window.jpg"}
                  alt={destinationPhoto?.alt || previewJourney?.imageAlt || "A view from an airplane window, shown as general travel inspiration."}
                  fill
                  sizes="(max-width: 640px) 100vw, 40vw"
                  className="object-cover"
                />
                {destinationPhoto && (
                  <a
                    href={destinationPhoto.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-[10px] leading-4 text-white underline underline-offset-2"
                  >
                    Photo: {destinationPhoto.attribution} · Wikimedia Commons
                  </a>
                )}
              </div>
              <div className="flex flex-col justify-center p-4 sm:p-5">
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-forest">Live trip preview</p>
                <h3 className="mt-1 font-display text-xl font-bold tracking-[-0.03em] text-ink">
                  {destination || "Your destination"}
                </h3>
                <p className="mt-2 text-xs leading-5 text-muted">
                  {liveTripLength} · {formatDate(startDate)} – {formatDate(endDate)}
                </p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  {partySize} {partySize === 1 ? "traveler" : "travelers"} · {pace} pace · {budgetLevel} budget
                </p>
                <p className="mt-2 text-xs leading-5 text-muted">
                  {liveInterests.length > 0 ? `Interests: ${liveInterests.join(", ")}` : "Add interests to personalize your day-by-day plan."}
                </p>
                {plannedLocations.length > 0 && (
                  <p className="mt-1 text-xs leading-5 text-muted">
                    {plannedLocations.length} location{plannedLocations.length === 1 ? "" : "s"} scheduled across {new Set(plannedLocations.map((visit) => visit.dayNumber)).size} day{new Set(plannedLocations.map((visit) => visit.dayNumber)).size === 1 ? "" : "s"}.
                  </p>
                )}
                <p className="mt-3 border-t border-line pt-3 text-[11px] leading-5 text-muted">
                  This preview updates as you fill in details. Groq creates one itinerary only when you press the button below.
                </p>
                {destinationSearchError && !isDestinationMenuOpen && (
                  <p role="status" className="mt-2 text-[11px] leading-4 text-muted">{destinationSearchError}</p>
                )}
              </div>
            </div>

            {error && (
              <p role="alert" className="sm:col-span-2 rounded-lg border border-danger/25 bg-danger/5 px-3 py-2 text-xs leading-5 text-danger">
                {error}
              </p>
            )}
            {savedPlanMessage && <p role="status" className="sm:col-span-2 text-xs font-semibold text-success">{savedPlanMessage}</p>}

            <div className="flex flex-col gap-3 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] leading-5 text-muted">Plans cover up to 14 days and are saved privately to your account.</p>
              <button type="submit" disabled={isGenerating} className="btn-primary min-w-44 disabled:cursor-wait disabled:opacity-60">
                {isGenerating ? "Building your plan…" : "Create my itinerary"}
                {!isGenerating && <ArrowRight aria-hidden="true" size={15} />}
              </button>
            </div>
          </form>
        </div>
      </section>

      {status === "authenticated" && (
        <section aria-labelledby="saved-itineraries-title" className="mx-auto mt-14 w-full max-w-[1180px] px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
            <div>
              <p className="eyebrow">Saved for later</p>
              <h2 id="saved-itineraries-title" className="mt-1 text-2xl font-bold tracking-[-0.04em] text-ink">Your itineraries</h2>
            </div>
            {isLoadingSaved && <p role="status" className="text-xs text-muted">Loading saved plans…</p>}
          </div>
          {listError && <p role="alert" className="mt-4 text-sm text-danger">{listError}</p>}
          {!isLoadingSaved && !listError && savedItineraries.length === 0 && (
            <p className="mt-4 text-sm leading-6 text-muted">Your plans will appear here after you create one.</p>
          )}
          {savedItineraries.length > 0 && (
            <ul className="mt-4 divide-y divide-line">
              {savedItineraries.map((saved) => (
                <li key={saved.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <button
                    type="button"
                    onClick={() => void openSavedItinerary(saved.id)}
                    disabled={loadingPlanId === saved.id}
                    className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
                  >
                    <span className="block truncate text-sm font-bold text-ink">{saved.title}</span>
                    <span className="mt-1 block text-xs text-muted">{saved.destination} · {formatDate(saved.startDate)} – {formatDate(saved.endDate)}</span>
                  </button>
                  {loadingPlanId === saved.id && <span role="status" className="text-xs text-muted">Opening…</span>}
                  <button
                    type="button"
                    aria-label={`Delete ${saved.title}`}
                    title="Delete itinerary"
                    disabled={deletingPlanId === saved.id}
                    onClick={() => void deleteSavedItinerary(saved.id)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted transition hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                  >
                    <Trash2 aria-hidden="true" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {(itinerary || warnings.length > 0) && (
        <section id="itinerary-result" aria-label="Itinerary result" className="mx-auto mt-14 w-full max-w-[1180px] scroll-mt-24 px-5 sm:px-8">
          {itinerary && (
            <article className="overflow-hidden border border-[#e7e1d8] bg-white shadow-[0_16px_44px_rgba(27,39,33,0.07)]">
              <div className="grid md:grid-cols-2">
                <div className="flex flex-col justify-center p-6 sm:p-8 lg:p-10">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-forest">Your personalized trip guide</p>
                  <h2 id="itinerary-result-title" className="mt-4 font-display text-3xl leading-tight tracking-[-0.035em] text-ink sm:text-[38px]">
                    {itinerary.title}
                  </h2>
                  <p className="mt-4 text-xs font-semibold text-forest">{formatTripLength(itinerary.days.length)}</p>
                  <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
                    <span className="inline-flex items-center gap-1.5"><MapPin aria-hidden="true" size={14} />{itinerary.destination}</span>
                    <span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden="true" size={14} />{formatDate(itinerary.startDate)} – {formatDate(itinerary.endDate)}</span>
                    <span className="inline-flex items-center gap-1.5"><Users aria-hidden="true" size={14} />{itinerary.preferences.partySize} {itinerary.preferences.partySize === 1 ? "traveler" : "travelers"}</span>
                  </p>
                  <p className="mt-5 text-sm leading-7 text-muted">
                    A flexible journey shaped around your dates and {itinerary.preferences.pace} travel pace.
                    {itinerary.preferences.interests.length > 0 && ` Your interests in ${itinerary.preferences.interests.join(", ")} are part of the plan.`}
                  </p>
                  <p className="mt-3 text-sm leading-7 text-muted">
                    Each day has a theme and a balanced set of morning, afternoon, and evening ideas. Treat the schedule as a starting point and make room for the discoveries you find along the way.
                  </p>
                  <p className="mt-5 text-[11px] text-muted">Saved to your account</p>
                </div>
                <div className="relative min-h-[270px] sm:min-h-[340px] md:min-h-[420px]">
                  <Image
                    src={itineraryPhoto?.url || itineraryJourney?.image || "/travel-stories/tropical-escape.jpg"}
                    alt={itineraryPhoto?.alt || itineraryJourney?.imageAlt || `Travel inspiration for a trip to ${itinerary.destination}.`}
                    fill
                    sizes="(max-width: 767px) 100vw, 50vw"
                    className="object-cover"
                    priority
                  />
                  {itineraryPhoto ? (
                    <a
                      href={itineraryPhoto.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="absolute inset-x-0 bottom-0 bg-black/60 px-3 py-2 text-[10px] leading-4 text-white underline underline-offset-2"
                    >
                      Photo: {itineraryPhoto.attribution} · Wikimedia Commons
                    </a>
                  ) : (
                    <span className="absolute bottom-3 right-3 rounded-sm bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-white">
                      Travel inspiration
                    </span>
                  )}
                </div>
              </div>

              <div className="grid border-t border-[#e7e1d8] md:grid-cols-2">
                <div className="relative min-h-[250px] sm:min-h-[320px] md:min-h-[400px]">
                  <Image
                    src={itineraryJourney?.secondaryImage || "/travel-stories/itinerary-window.jpg"}
                    alt={itineraryJourney?.secondaryImageAlt || "A view from an airplane window, shown as general trip inspiration."}
                    fill
                    sizes="(max-width: 767px) 100vw, 50vw"
                    className="object-cover"
                  />
                  <span className="absolute bottom-3 left-3 rounded-sm bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-white">
                    Travel inspiration
                  </span>
                </div>
                <div className="flex flex-col justify-center p-6 sm:p-8 lg:p-10">
                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-forest">The trip at a glance</p>
                  <h3 className="mt-2 font-display text-2xl leading-tight tracking-[-0.03em] text-ink sm:text-3xl">
                    Your {itinerary.days.length}-day itinerary includes:
                  </h3>
                  <ul className="mt-5 space-y-3 text-sm leading-6 text-muted">
                    <li className="flex gap-2"><span aria-hidden="true" className="text-forest">•</span><span>Morning, afternoon, and evening activity ideas for each date</span></li>
                    <li className="flex gap-2"><span aria-hidden="true" className="text-forest">•</span><span>A {itinerary.preferences.pace} pace for {itinerary.preferences.partySize} {itinerary.preferences.partySize === 1 ? "traveler" : "travelers"}</span></li>
                    {itinerary.preferences.interests.length > 0 && (
                      <li className="flex gap-2"><span aria-hidden="true" className="text-forest">•</span><span>Ideas shaped around {itinerary.preferences.interests.join(", ")}</span></li>
                    )}
                    <li className="flex gap-2"><span aria-hidden="true" className="text-forest">•</span><span>{placeSuggestions.length > 0 ? `${placeSuggestions.length} live place suggestions to explore` : "Optional local place suggestions when available"}</span></li>
                  </ul>
                  <p className="mt-5 border-t border-[#e7e1d8] pt-4 text-xs leading-5 text-muted">
                    This is a planning guide, not a travel quote. Flights, hotels, transfers, and prices are not included or booked.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center gap-4">
                    <Link
                      href={`/?${new URLSearchParams({
                        planFlight: "1",
                        destination: itinerary.destination.includes(",")
                          ? itinerary.destination.split(",").at(-1)?.trim() || itinerary.destination
                          : itinerary.destination,
                        departureDate: itinerary.startDate,
                        travelers: String(itinerary.preferences.partySize),
                        useLocation: "1",
                      }).toString()}`}
                      className="btn-primary min-h-11"
                    >
                      Plan your flight
                      <ArrowRight aria-hidden="true" size={15} />
                    </Link>
                    <a href="#itinerary-daily-plan" className="inline-flex min-h-11 items-center gap-3 text-xs font-bold uppercase tracking-[0.08em] text-ink hover:text-forest">
                      Explore your days
                      <span aria-hidden="true" className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-forest text-forest">
                        <ArrowDown size={16} />
                      </span>
                    </a>
                    <a href="#itinerary-builder" className="text-xs font-semibold text-muted underline underline-offset-4 hover:text-forest">
                      Adjust trip details
                    </a>
                  </div>
                </div>
              </div>

              <div id="itinerary-daily-plan" className="scroll-mt-24 border-t border-[#e7e1d8] bg-[#faf9f6] p-5 sm:p-8">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-forest">Your day-by-day plan</p>
                    <h3 className="mt-2 font-display text-2xl font-bold tracking-[-0.035em] text-ink sm:text-3xl">
                      Make each day your own.
                    </h3>
                  </div>
                  <p className="text-xs text-muted">{formatDate(itinerary.startDate)} – {formatDate(itinerary.endDate)}</p>
                </div>

                <div className="mt-6 grid gap-4 md:grid-cols-2">
                  {itinerary.days.map((day) => {
                    const scheduledVisits = [...(day.plannedVisits || [])].sort((a, b) => a.time.localeCompare(b.time));
                    return (
                      <article key={day.dayNumber} className="border border-[#e7e1d8] bg-white p-5 sm:p-6">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">Day {day.dayNumber} · {formatDate(day.date)}</p>
                        <h4 className="mt-1 font-display text-xl font-bold tracking-[-0.03em] text-ink">{day.theme}</h4>
                        {scheduledVisits.length > 0 && (
                          <section aria-label={`Scheduled locations for day ${day.dayNumber}`} className="mt-4 rounded-lg bg-paper p-3">
                            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-forest">Your scheduled locations · local time</p>
                            <ol className="mt-2 space-y-2">
                              {scheduledVisits.map((visit) => {
                                const place = plannedPlaceDetails.find((candidate) => candidate.fsqPlaceId === visit.fsqPlaceId);
                                return (
                                  <li key={`${visit.fsqPlaceId}-${visit.time}`} className="flex gap-2 text-xs">
                                    <span className="shrink-0 font-bold text-forest">{visit.time}</span>
                                    <span className="min-w-0">
                                      <span className="block font-bold text-ink">{place?.name || "Scheduled Foursquare location"}</span>
                                      {place?.category && <span className="block text-[10px] text-muted">{place.category}</span>}
                                      {place?.address && <span className="block text-[10px] leading-4 text-muted">{place.address}</span>}
                                    </span>
                                  </li>
                                );
                              })}
                            </ol>
                          </section>
                        )}
                        {scheduledVisits.length > 0 && (
                          <p className="mt-4 text-[10px] font-semibold leading-4 text-muted">
                            Flexible activity ideas to fit around the places you scheduled.
                          </p>
                        )}
                        <ol className={`${scheduledVisits.length > 0 ? "mt-2" : "mt-4"} space-y-4`}>
                          {day.activities.map((activity) => (
                            <li key={`${day.dayNumber}-${activity.period}`} className="flex gap-3 border-t border-[#eee8df] pt-3">
                              <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mint text-forest">
                                <Clock3 aria-hidden="true" size={15} />
                              </span>
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                                  {formatPeriod(activity.period)} · {activity.durationMinutes} min
                                </p>
                                <h5 className="mt-1 text-sm font-bold text-ink">{activity.title}</h5>
                                <p className="mt-1 text-xs leading-5 text-muted">{activity.description}</p>
                              </div>
                            </li>
                          ))}
                        </ol>
                      </article>
                    );
                  })}
                </div>
              </div>

              {placeSuggestions.length > 0 && (
                <div className="border-t border-[#e7e1d8] p-5 sm:p-8">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-forest">Explore nearby</p>
                      <h3 className="mt-1 font-display text-2xl font-bold tracking-[-0.04em] text-ink">Places to consider</h3>
                    </div>
                    {placeAttribution && (
                      <p className="text-xs text-muted">
                        Place suggestions by{" "}
                        <a href="https://foursquare.com/" target="_blank" rel="noopener noreferrer" className="font-bold text-forest underline underline-offset-2">
                          {placeAttribution}
                        </a>
                      </p>
                    )}
                  </div>
                  <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {placeSuggestions.map((place) => (
                      <li key={place.fsqPlaceId} className="border border-[#e7e1d8] bg-white p-4">
                        <p className="text-sm font-bold text-ink">{place.name}</p>
                        {place.category && <p className="mt-1 text-[11px] font-semibold text-forest">{place.category}</p>}
                        {place.address && <p className="mt-1 text-xs leading-5 text-muted">{place.address}</p>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </article>
          )}
          {warnings.map((warning) => (
            <p key={warning} role="status" className="mt-4 rounded-lg border border-line bg-paper px-4 py-3 text-xs leading-5 text-muted">
              {warning}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}
