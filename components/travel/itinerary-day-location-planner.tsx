"use client";

import { useEffect, useState } from "react";
import { Clock3, MapPin, Plus, Trash2 } from "lucide-react";
import type { PlaceSuggestion } from "../../lib/itinerary-planner";

export type PlannedLocationSelection = {
  dayNumber: number;
  time: string;
  place: PlaceSuggestion;
};

type PlaceSearchResponse = {
  places?: PlaceSuggestion[];
  error?: string;
};

type Props = {
  dayNumber: number;
  date: string;
  destination: string;
  isAuthenticated: boolean;
  canAddLocation: boolean;
  selected: PlannedLocationSelection[];
  onAdd: (place: PlaceSuggestion, time: string) => void;
  onChangeTime: (fsqPlaceId: string, time: string) => void;
  onRemove: (fsqPlaceId: string) => void;
};

function formatDayDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function ItineraryDayLocationPlanner({
  dayNumber,
  date,
  destination,
  isAuthenticated,
  canAddLocation,
  selected,
  onAdd,
  onChangeTime,
  onRemove,
}: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  useEffect(() => {
    const searchTerm = query.trim();
    if (!isAuthenticated || searchTerm.length < 2 || destination.trim().length < 2) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => {
      setIsSearching(true);
      setSearchError("");
      fetch(`/api/itinerary-places?destination=${encodeURIComponent(destination)}&q=${encodeURIComponent(searchTerm)}`, {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (response) => {
          const result = await response.json() as PlaceSearchResponse;
          if (!response.ok) throw new Error(result.error || "Place search is temporarily unavailable.");
          if (!Array.isArray(result.places)) throw new Error("Place search returned an invalid response.");
          setResults(result.places);
        })
        .catch((cause: unknown) => {
          if (cause instanceof DOMException && cause.name === "AbortError") return;
          setResults([]);
          setSearchError(cause instanceof Error ? cause.message : "Place search is temporarily unavailable.");
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsSearching(false);
        });
    }, 500);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [destination, isAuthenticated, query]);

  const selectedIds = new Set(selected.map((visit) => visit.place.fsqPlaceId));

  return (
    <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(230px,0.8fr)]">
      <div>
        <label htmlFor={`place-search-day-${dayNumber}`} className="mb-1.5 block text-xs font-bold text-ink">
          Search places in {destination}
        </label>
        <div className="relative">
          <MapPin aria-hidden="true" size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            id={`place-search-day-${dayNumber}`}
            className="field-control pl-9"
            autoComplete="off"
            disabled={!isAuthenticated}
            maxLength={80}
            minLength={2}
            placeholder="Try a museum, landmark, restaurant…"
            value={query}
            onChange={(event) => {
              const nextQuery = event.target.value;
              setQuery(nextQuery);
              setResults([]);
              setSearchError("");
              setIsSearching(isAuthenticated && nextQuery.trim().length >= 2);
            }}
          />
        </div>
        {!isAuthenticated ? (
          <p className="mt-2 text-[11px] leading-4 text-muted">Sign in to search and save planned locations.</p>
        ) : (
          <p className="mt-2 text-[11px] leading-4 text-muted">
            Search Foursquare&apos;s place index for this destination. Results may not include every location.
          </p>
        )}
        {isSearching && <p role="status" className="mt-2 text-xs text-muted">Searching places…</p>}
        {!isSearching && searchError && <p role="status" className="mt-2 text-xs text-danger">{searchError}</p>}
        {!isSearching && query.trim().length >= 2 && !searchError && results.length === 0 && (
          <p role="status" className="mt-2 text-xs text-muted">No matching places found. Try a different search.</p>
        )}
        {results.length > 0 && (
          <ul aria-label={`Place search results for day ${dayNumber}`} className="mt-2 max-h-56 divide-y divide-line overflow-y-auto rounded-lg border border-line bg-white">
            {results.map((place) => {
              const isSelected = selectedIds.has(place.fsqPlaceId);
              return (
                <li key={place.fsqPlaceId}>
                  <button
                    type="button"
                    disabled={isSelected || !canAddLocation}
                    onClick={() => {
                      const defaultTime = selected.some((visit) => visit.time === "09:00") ? "14:00" : "09:00";
                      onAdd(place, defaultTime);
                    }}
                    className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left transition hover:bg-paper disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold text-ink">{place.name}</span>
                      <span className="mt-0.5 block truncate text-[10px] text-muted">
                        {[place.category, place.address].filter(Boolean).join(" · ") || "Foursquare place"}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] font-bold text-forest">{isSelected ? "Added" : <Plus aria-hidden="true" size={15} />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-[10px] text-muted">
          Place data by{" "}
          <a href="https://foursquare.com/" target="_blank" rel="noopener noreferrer" className="font-bold text-forest underline underline-offset-2">
            Foursquare
          </a>
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-ink">Your scheduled locations</p>
          <span className="text-[10px] text-muted">{selected.length}/2</span>
        </div>
        {selected.length === 0 ? (
          <p className="mt-2 rounded-lg border border-dashed border-line px-3 py-4 text-xs leading-5 text-muted">
            Add places from search, then choose when you plan to visit.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {selected.map(({ place, time }) => (
              <li key={place.fsqPlaceId} className="flex items-center gap-2 rounded-lg border border-line bg-white p-2.5">
                <Clock3 aria-hidden="true" size={15} className="shrink-0 text-forest" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-ink">{place.name}</p>
                  {place.address && <p className="truncate text-[10px] text-muted">{place.address}</p>}
                </div>
                <label className="sr-only" htmlFor={`place-time-day-${dayNumber}-${place.fsqPlaceId}`}>
                  Visit time for {place.name} on day {dayNumber}
                </label>
                <input
                  id={`place-time-day-${dayNumber}-${place.fsqPlaceId}`}
                  aria-label={`Visit time for ${place.name} on day ${dayNumber}`}
                  className="field-control w-[100px] px-2 text-xs"
                  type="time"
                  step={900}
                  required
                  value={time}
                  onChange={(event) => onChangeTime(place.fsqPlaceId, event.target.value)}
                />
                <button
                  type="button"
                  aria-label={`Remove ${place.name} from day ${dayNumber}`}
                  onClick={() => onRemove(place.fsqPlaceId)}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-danger/10 hover:text-danger"
                >
                  <Trash2 aria-hidden="true" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[10px] leading-4 text-muted">
          Day {dayNumber} · {formatDayDate(date)} · Times are local to the destination.
        </p>
      </div>
    </div>
  );
}
