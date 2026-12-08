import {
  Armchair,
  ArrowRight,
  ChevronRight,
  CreditCard,
  Luggage,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { filterAndSortFlights, type FlightSort, type FlightStopFilter } from "../../lib/flight-filtering";
import type { Flight, FlightDateSuggestion, FlightSearchMeta } from "../../lib/flight-types";
import { PlaneLoader } from "../ui/plane-loader";

type FlightResultsViewProps = {
  flights: Flight[];
  meta: FlightSearchMeta | null;
  isSearching: boolean;
  error: string;
  dateSuggestions: FlightDateSuggestion[];
  suggestionWarning?: string;
  originCode?: string;
  destinationCode?: string;
  originLabel: string;
  destinationLabel: string;
  dateLabel: string;
  departureWindow: "any" | "early" | "morning" | "afternoon" | "evening";
  travelers: number;
  selectedFlight: Flight | null;
  onSelect: (flight: Flight) => void;
  onContinue: () => void;
  onEditSearch: () => void;
  onRetry: () => void;
  onSearchSuggestedDate: (date: string) => void;
};

const formatMoney = (amount: number, currency = "USD") => {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

const routeCode = (code: string | undefined, fallback: string) => {
  if (code && code.length === 3) return code.toUpperCase();
  const cleaned = fallback.trim().toUpperCase();
  return cleaned.length > 3 ? cleaned.slice(0, 3) : cleaned || "—";
};

const shortLabel = (label: string) => label.split(",")[0]?.trim() || label;

const displayTime = (value: string) => value.replace(/^Approx\.\s*/i, "~").trim();

const departureWindowLabel = (window: FlightResultsViewProps["departureWindow"]) => ({
  any: "Any time",
  early: "Early (00:00–06:00)",
  morning: "Morning (06:00–12:00)",
  afternoon: "Afternoon (12:00–18:00)",
  evening: "Evening (18:00–24:00)",
})[window];

const formatDateOnly = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, month - 1, day)));
};

const displayRoute = (value: string) => value.replace(/\s*->\s*/g, " → ");

const displayStops = (stops: number | undefined) => {
  if (stops === undefined) return "Stops unavailable";
  if (stops === 0) return "Nonstop";
  return `${stops} ${stops === 1 ? "stop" : "stops"}`;
};

const isFlightSort = (value: string): value is FlightSort =>
  value === "recommended" || value === "price" || value === "duration";

const isFlightStopFilter = (value: string): value is FlightStopFilter =>
  value === "any" || value === "nonstop" || value === "one-stop";

export function FlightResultsView({
  flights,
  meta,
  isSearching,
  error,
  dateSuggestions,
  suggestionWarning,
  originCode,
  destinationCode,
  originLabel,
  destinationLabel,
  dateLabel,
  departureWindow,
  travelers,
  selectedFlight,
  onSelect,
  onContinue,
  onEditSearch,
  onRetry,
  onSearchSuggestedDate,
}: FlightResultsViewProps) {
  const [sort, setSort] = useState<FlightSort>("recommended");
  const flightSetKey = flights.map((flight) => `${flight.id}:${flight.price}:${flight.currency}`).join("|");
  const [currentTime, setCurrentTime] = useState(0);
  useEffect(() => {
    const updateCurrentTime = () => setCurrentTime(Date.now());
    updateCurrentTime();
    const timer = window.setInterval(updateCurrentTime, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const [filterState, setFilterState] = useState({
    flightSetKey: "",
    maxPriceInput: "",
    stopFilter: "any" as FlightStopFilter,
  });
  const activeFilters = filterState.flightSetKey === flightSetKey
    ? filterState
    : { flightSetKey, maxPriceInput: "", stopFilter: "any" as FlightStopFilter };
  const parsedMaxPrice = activeFilters.maxPriceInput.trim() ? Number(activeFilters.maxPriceInput) : Number.NaN;
  const maxPrice = Number.isFinite(parsedMaxPrice) ? parsedMaxPrice : null;
  const visibleFlights = useMemo(() => filterAndSortFlights(flights, {
    sort,
    maxPrice,
    stops: activeFilters.stopFilter,
  }), [activeFilters.stopFilter, flights, maxPrice, sort]);
  const heroFlight = selectedFlight || flights[0] || null;
  const providerLabel = meta ? (meta.provider === "duffel" ? "Duffel" : meta.provider) : "Duffel";
  const modeLabel = meta?.liveMode ? "Live fares" : "Test fares";
  const cheapest = flights.length > 0 ? Math.min(...flights.map((flight) => flight.price)) : null;
  const departureCode = routeCode(originCode || heroFlight?.originCode, shortLabel(originLabel));
  const arrivalCode = routeCode(destinationCode || heroFlight?.destinationCode, shortLabel(destinationLabel));

  return (
    <main id="destinations" className="animate-rise scroll-mt-16 pb-16">
      <div className="mx-auto w-full max-w-[1240px] px-5 pt-10 sm:px-8 sm:pt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Flights</p>
            <h1 className="mt-2 font-display text-[38px] font-bold leading-none tracking-[-0.055em] text-ink sm:text-[44px]">
              Flight results
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
              Compare fares for {shortLabel(originLabel)} to {shortLabel(destinationLabel)}, then choose a seat and bags.
            </p>
          </div>
          <button type="button" onClick={onEditSearch} className="btn-secondary">
            <Search aria-hidden="true" size={15} />
            Edit search
          </button>
        </div>

        <section aria-label="Route summary" className="mt-7 overflow-hidden rounded-2xl bg-forest text-white shadow-[0_18px_50px_rgba(23,55,44,0.16)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 px-5 py-3.5 sm:px-6">
            <div className="flex items-center gap-3">
              <span className="route-code text-white">{departureCode}</span>
              <ArrowRight aria-hidden="true" size={15} className="text-gold" />
              <span className="route-code text-white">{arrivalCode}</span>
              <span className="hidden text-[11px] text-white/55 sm:inline">{displayStops(heroFlight?.stops)}</span>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-white/70">
              <span>{dateLabel}</span>
              <span className="h-1 w-1 rounded-full bg-white/35" aria-hidden="true" />
              <span>{travelers} {travelers === 1 ? "traveler" : "travelers"}</span>
              <span className="hidden sm:inline">· {departureWindowLabel(departureWindow)}</span>
            </div>
          </div>

          <div className="grid gap-6 px-5 py-6 sm:px-6 md:grid-cols-[1fr_auto] md:items-end">
            <div className="grid grid-cols-[auto_1fr_auto] items-center gap-4 sm:gap-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Depart</p>
                <p className="mt-1 font-mono text-2xl font-medium tracking-[-0.04em] text-white sm:text-[28px]">
                  {heroFlight ? displayTime(heroFlight.departure) : "—"}
                </p>
                <p className="mt-1 text-[11px] text-white/65">{shortLabel(originLabel)}</p>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[10px] text-white/45">
                  <span className="h-px flex-1 bg-white/20" />
                  <span>{heroFlight?.duration || "Direct"}</span>
                  <span className="h-px flex-1 bg-white/20" />
                </div>
                <p className="mt-2 truncate text-center text-[11px] font-medium text-white/75">
                  {heroFlight?.airline || "Airline"} · {modeLabel}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Arrive</p>
                <p className="mt-1 font-mono text-2xl font-medium tracking-[-0.04em] text-white sm:text-[28px]">
                  {heroFlight ? displayTime(heroFlight.arrival) : "—"}
                </p>
                <p className="mt-1 text-[11px] text-white/65">
                  {shortLabel(destinationLabel)}
                  {heroFlight?.arrivalDate && heroFlight.departureDate && heroFlight.arrivalDate !== heroFlight.departureDate
                    ? ` · ${formatDateOnly(heroFlight.arrivalDate)}`
                    : ""}
                </p>
              </div>
            </div>

            <div className="border-t border-white/15 pt-4 md:border-l md:border-t-0 md:pl-7 md:pt-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">Fares from</p>
              <p className="mt-1 font-display text-3xl font-bold tracking-[-0.05em] text-gold">
                {cheapest !== null
                  ? formatMoney(cheapest / Math.max(1, travelers), heroFlight?.currency || "USD")
                  : "—"}
              </p>
              <p className="mt-1 text-[11px] text-white/60">per traveler before seats and bags</p>
            </div>
          </div>
        </section>

        {error && (
          <div role="alert" className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/25 bg-[#fbeeea] px-4 py-3 text-sm text-danger">
            <span>{error}</span>
            <button type="button" onClick={onRetry} className="inline-flex items-center gap-1.5 text-xs font-bold underline underline-offset-4">
              <RefreshCw aria-hidden="true" size={13} />
              Try again
            </button>
          </div>
        )}

        {dateSuggestions.length > 0 && (
          <section aria-labelledby="nearby-flight-dates-title" className="mt-5 rounded-xl border border-line bg-paper p-4 sm:p-5">
            <p className="eyebrow">Live availability</p>
            <h2 id="nearby-flight-dates-title" className="mt-1 font-display text-xl font-bold tracking-[-0.04em] text-ink">
              Suggested dates and departure times
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-muted">
              No matching fare was found for the selected date and time. Duffel found options on these dates. Choose one to search all departure times for that day.
            </p>
            {suggestionWarning && <p role="status" className="mt-2 text-xs text-muted">{suggestionWarning}</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {dateSuggestions.map((suggestion) => (
                <div key={suggestion.date} className="rounded-lg border border-line bg-surface p-3">
                  <p className="text-sm font-bold text-ink">{formatDateOnly(suggestion.date)}</p>
                  <p className="mt-1 text-[11px] text-muted">
                    {suggestion.flightCount} {suggestion.flightCount === 1 ? "flight" : "flights"} found
                  </p>
                  {suggestion.departureTimes.length > 0 && (
                    <p className="mt-2 font-mono text-xs text-forest">
                      Departures: {suggestion.departureTimes.join(", ")}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => onSearchSuggestedDate(suggestion.date)}
                    className="btn-secondary mt-3 w-full justify-center"
                  >
                    Search this date
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <section aria-labelledby="fare-list-title">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow">Outbound</p>
                <h2 id="fare-list-title" className="mt-1.5 font-display text-2xl font-bold tracking-[-0.045em] text-ink">
                  {dateLabel}
                </h2>
              </div>
              <span className="tag">
                <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${meta?.liveMode ? "bg-success" : "bg-muted"}`} />
                {providerLabel} · {modeLabel}
              </span>
            </div>
            {!isSearching && flights.length > 0 && (
              <p className="mt-2 text-[11px] leading-5 text-muted">
                Available means Duffel returned an offer in this search. It is not a seat count, and price or availability can change before booking.
              </p>
            )}

            {isSearching ? (
              <div aria-busy="true" aria-live="polite" className="mt-4 divide-y divide-line border-y border-line">
                {[0, 1, 2].map((index) => (
                  <div key={index} className="flex animate-pulse items-center gap-4 py-5">
                    <span className="h-4 w-4 rounded-full bg-line" />
                    <span className="h-4 w-40 rounded bg-line" />
                    <span className="ml-auto h-4 w-24 rounded bg-line" />
                    <span className="h-6 w-16 rounded bg-line" />
                  </div>
                ))}
                <div className="flex flex-col items-center justify-center gap-2 py-4 text-xs text-muted">
                  <PlaneLoader size={64} decorative />
                  <span>Checking Duffel fares and nearby dates…</span>
                </div>
              </div>
            ) : flights.length > 0 ? (
              <>
                <div className="mt-4 grid gap-3 rounded-xl border border-line bg-paper p-4 sm:grid-cols-3">
                  <label className="text-[11px] font-semibold text-muted">
                    Sort by
                    <select className="field-control mt-1.5" value={sort} onChange={(event) => {
                      if (isFlightSort(event.target.value)) setSort(event.target.value);
                    }}>
                      <option value="recommended">Recommended</option>
                      <option value="price">Lowest price</option>
                      <option value="duration">Shortest duration</option>
                    </select>
                  </label>
                  <label className="text-[11px] font-semibold text-muted">
                    Maximum fare ({flights[0]?.currency || "USD"})
                    <input
                      className="field-control mt-1.5"
                      type="number"
                      min="0"
                      step="1"
                      inputMode="decimal"
                      value={activeFilters.maxPriceInput}
                      onChange={(event) => setFilterState({ ...activeFilters, maxPriceInput: event.target.value })}
                      placeholder="Any price"
                    />
                  </label>
                  <label className="text-[11px] font-semibold text-muted">
                    Stops
                    <select className="field-control mt-1.5" value={activeFilters.stopFilter} onChange={(event) => {
                      if (isFlightStopFilter(event.target.value)) {
                        setFilterState({ ...activeFilters, stopFilter: event.target.value });
                      }
                    }}>
                      <option value="any">Any number of stops</option>
                      <option value="nonstop">Nonstop only</option>
                      <option value="one-stop">Nonstop or 1 stop</option>
                    </select>
                  </label>
                  <p className="text-[11px] text-muted sm:col-span-3" aria-live="polite">
                    Showing {visibleFlights.length} of {flights.length} fares
                  </p>
                </div>
                {visibleFlights.length > 0 ? (
                  <div className="mt-4 divide-y divide-line border-y border-line">
                {visibleFlights.map((flight) => {
                  const isSelected = selectedFlight?.id === flight.id;
                  return (
                    <button
                      key={flight.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onSelect(flight)}
                      className={`group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-2 py-4 text-left transition sm:grid-cols-[auto_minmax(0,1.2fr)_minmax(0,1fr)_auto_auto] sm:px-3 ${
                        isSelected ? "bg-surface-muted/80" : "hover:bg-paper"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                          isSelected ? "border-forest" : "border-line-strong"
                        }`}
                      >
                        {isSelected && <span className="h-2 w-2 rounded-full bg-forest" />}
                      </span>

                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-ink">{flight.airline}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                          <span className="font-mono">{displayRoute(flight.route)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{displayStops(flight.stops)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{flight.liveMode ? "Live" : "Test"}</span>
                        </span>
                      </span>

                      <span className="col-span-3 flex items-center gap-3 text-sm text-ink sm:col-span-1 sm:justify-start">
                        <span className="font-mono text-[15px] font-medium">{displayTime(flight.departure)}</span>
                        <span className="flex min-w-[44px] items-center gap-1 text-muted">
                          <span className="h-px flex-1 bg-line-strong" />
                          <ChevronRight aria-hidden="true" size={12} />
                        </span>
                        <span className="font-mono text-[15px] font-medium">
                          {displayTime(flight.arrival)}
                          {flight.arrivalDate && flight.departureDate && flight.arrivalDate !== flight.departureDate && (
                            <span className="ml-1 text-[10px] text-muted">· {formatDateOnly(flight.arrivalDate)}</span>
                          )}
                        </span>
                        <span className="text-[11px] text-muted">{flight.duration}</span>
                      </span>

                      <span className="text-right">
                        <span className="block font-display text-xl font-bold tracking-[-0.04em] text-ink">
                          {formatMoney(flight.price, flight.currency || "USD")}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-muted">
                          {flight.availability === "available" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f2eb] px-2 py-0.5 font-semibold text-forest">
                              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success" />
                              {flight.offerExpiresAt && currentTime > 0 && Date.parse(flight.offerExpiresAt) <= currentTime
                                ? "Recheck availability"
                                : "Available"}
                            </span>
                          ) : (
                            "Availability not confirmed"
                          )}
                        </span>
                      </span>

                      <ChevronRight
                        aria-hidden="true"
                        size={16}
                        className={`hidden transition sm:block ${isSelected ? "text-forest" : "text-line-strong group-hover:text-muted"}`}
                      />
                    </button>
                  );
                })}
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-dashed border-line-strong bg-paper px-5 py-8">
                    <p className="text-sm font-bold text-ink">No fares match those filters</p>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterState({ ...activeFilters, maxPriceInput: "", stopFilter: "any" });
                      }}
                      className="btn-secondary mt-3"
                    >
                      Clear filters
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="mt-4 flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-strong bg-paper px-5 py-8">
                <Search aria-hidden="true" size={20} className="text-forest" />
                <div>
                  <p className="text-sm font-bold text-ink">No fares found for those fields</p>
                  <p className="mt-1 max-w-md text-xs leading-5 text-muted">
                    Duffel returned no bookable fares for this exact search. That does not confirm that a scheduled flight is sold out; try another date, airport, or traveler count.
                  </p>
                </div>
                <button type="button" onClick={onEditSearch} className="btn-secondary mt-1">
                  Change search
                  <ArrowRight aria-hidden="true" size={14} />
                </button>
              </div>
            )}
          </section>

          <aside aria-label="Selected fare" className="panel-white order-first p-5 lg:order-none lg:sticky lg:top-24">
            <div className="flex items-center justify-between gap-3">
              <p className="eyebrow">Selected fare</p>
              {selectedFlight && <span className="tag">{selectedFlight.airline}</span>}
            </div>

            {selectedFlight ? (
              <>
                <div className="mt-4 flex items-center gap-3">
                  <span className="route-code text-ink">{departureCode}</span>
                  <ArrowRight aria-hidden="true" size={14} className="text-muted" />
                  <span className="route-code text-ink">{arrivalCode}</span>
                </div>
                <p className="mt-2 text-sm text-muted">
                  {dateLabel} · {displayTime(selectedFlight.departure)}–{displayTime(selectedFlight.arrival)}
                  {selectedFlight.arrivalDate && selectedFlight.departureDate && selectedFlight.arrivalDate !== selectedFlight.departureDate && (
                    <span className="block text-[11px]">Arrives {formatDateOnly(selectedFlight.arrivalDate)} (local time)</span>
                  )}
                </p>

                <dl className="mt-5 space-y-3 border-t border-line pt-4 text-xs">
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-muted">Airline</dt>
                    <dd className="text-right font-semibold text-ink">{selectedFlight.airline}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-muted">Flight</dt>
                    <dd className="text-right font-semibold text-ink">{displayRoute(selectedFlight.route)}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-muted">Travelers</dt>
                    <dd className="text-right font-semibold text-ink">{travelers}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-muted">Fare per traveler</dt>
                    <dd className="text-right font-semibold text-ink">
                      {formatMoney(selectedFlight.price / Math.max(1, travelers), selectedFlight.currency || "USD")}
                    </dd>
                  </div>
                </dl>

                <div className="mt-5 flex items-end justify-between gap-3 border-t border-line pt-4">
                  <div>
                    <p className="eyebrow">Total</p>
                    <p className="mt-1 font-display text-3xl font-bold tracking-[-0.055em] text-ink">
                      {formatMoney(selectedFlight.price, selectedFlight.currency || "USD")}
                    </p>
                  </div>
                  <span className="text-right text-[10px] leading-4 text-muted">
                    before
                    <br />
                    seats & bags
                  </span>
                </div>

                <button type="button" onClick={onContinue} className="btn-primary mt-5 w-full">
                  Continue to traveler details
                  <ArrowRight aria-hidden="true" size={15} />
                </button>
                <p className="mt-3 text-[11px] leading-5 text-muted">
                  Seats and bags are chosen on the next step. No payment is taken yet.
                </p>
              </>
            ) : (
              <div className="mt-5 border-t border-line pt-5">
                <p className="text-sm font-bold text-ink">Select a fare to continue</p>
                <p className="mt-1 text-xs leading-5 text-muted">
                  Choose a row on the left to see the fare and traveler total here.
                </p>
              </div>
            )}
          </aside>
        </div>

        <div className="mt-8 grid gap-3 border-t border-line pt-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { Icon: ShieldCheck, label: "Secure payment", detail: "Card details stay with the provider" },
            { Icon: CreditCard, label: "No hidden fees", detail: "The total is shown before you pay" },
            { Icon: Armchair, label: "Seat choices", detail: "One seat per traveler" },
            { Icon: Luggage, label: "Bags added", detail: "Extra bags priced per traveler" },
          ].map(({ Icon, label, detail }) => (
            <div key={label} className="flex items-start gap-2.5 text-[11px] leading-4 text-muted">
              <Icon aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-forest" strokeWidth={1.8} />
              <span>
                <span className="block font-bold text-ink">{label}</span>
                {detail}
              </span>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
