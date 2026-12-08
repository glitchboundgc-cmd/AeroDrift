import { NextResponse } from 'next/server';
import { duffelHeaders, findPlace } from '../../../lib/duffel';
import { departureWindowMatches, flightClock, flightDate, formatFlightDuration } from '../../../lib/flight-times';
import type { Flight, FlightDateSuggestion } from '../../../lib/flight-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type DuffelSegment = {
  origin?: { iata_code?: string };
  destination?: { iata_code?: string };
  departing_at?: string;
  arriving_at?: string;
  duration?: string;
  marketing_carrier?: { name?: string };
};
type DuffelOffer = {
  id: string;
  total_amount?: string;
  total_currency?: string;
  expires_at?: string;
  live_mode?: boolean;
  owner?: { name?: string };
  slices?: { duration?: string; segments?: DuffelSegment[] }[];
  passengers?: { passenger_id?: string }[];
};

const validDepartureWindows = ['any', 'early', 'morning', 'afternoon', 'evening'] as const;

function addDays(date: string, days: number) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function mapOffersToFlights(offers: DuffelOffer[], departureDate: string, originCode: string, destinationCode: string): Flight[] {
  return offers.map((offer) => {
    const segments = offer.slices?.[0]?.segments || [];
    const first = segments[0];
    const last = segments[segments.length - 1];
    const actualOrigin = first?.origin?.iata_code || originCode;
    const actualDestination = last?.destination?.iata_code || destinationCode;
    const departureAt = first?.departing_at;
    const arrivalAt = last?.arriving_at;
    const actualDepartureDate = flightDate(departureAt) || departureDate;
    const actualArrivalDate = flightDate(arrivalAt);
    return {
      id: offer.id,
      airline: first?.marketing_carrier?.name || offer.owner?.name || 'Airline',
      route: `${actualOrigin} -> ${actualDestination}`,
      ...(segments.length > 0 ? { stops: segments.length - 1 } : {}),
      originCode: actualOrigin,
      destinationCode: actualDestination,
      departure: flightClock(departureAt) || 'Time unavailable',
      arrival: flightClock(arrivalAt) || 'Time unavailable',
      ...(departureAt ? { departureAt } : {}),
      ...(arrivalAt ? { arrivalAt } : {}),
      departureDate: actualDepartureDate,
      ...(actualArrivalDate ? { arrivalDate: actualArrivalDate } : {}),
      duration: formatFlightDuration(offer.slices?.[0]?.duration, departureAt, arrivalAt),
      price: Number(offer.total_amount || 0),
      currency: offer.total_currency || 'USD',
      availability: 'available' as const,
      ...(offer.expires_at ? { offerExpiresAt: offer.expires_at } : {}),
      liveMode: offer.live_mode === true,
    };
  });
}

function summarizeDateSuggestions(flights: Flight[]): FlightDateSuggestion[] {
  const grouped = new Map<string, Flight[]>();
  for (const flight of flights) {
    if (!flight.departureDate) continue;
    const dateFlights = grouped.get(flight.departureDate) || [];
    dateFlights.push(flight);
    grouped.set(flight.departureDate, dateFlights);
  }

  return [...grouped.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, dateFlights]) => ({
      date,
      flightCount: dateFlights.length,
      departureTimes: [...new Set(dateFlights.map((flight) => flight.departure))]
        .filter((time) => time !== 'Time unavailable')
        .sort()
        .slice(0, 4),
    }));
}

async function requestOffers(date: string, originCode: string, destinationCode: string, travelers: number, token: string) {
  const response = await fetch('https://api.duffel.com/air/offer_requests', {
    method: 'POST',
    headers: duffelHeaders(token),
    body: JSON.stringify({
      data: {
        slices: [{ origin: originCode, destination: destinationCode, departure_date: date }],
        passengers: Array.from({ length: travelers }, (_, index) => ({ id: `traveler-${index + 1}`, type: 'adult' })),
        cabin_class: 'economy',
      },
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });
  const data = await response.json();
  if (!response.ok) {
    const providerMessage = data.errors?.[0]?.message || data.message;
    throw new Error(providerMessage ? `Duffel: ${providerMessage}` : 'Duffel could not return offers for those fields.');
  }

  const offers = (data.data?.offers || data.data) as DuffelOffer[];
  return {
    offers,
    flights: mapOffersToFlights(offers, date, originCode, destinationCode),
  };
}

export async function POST(request: Request) {
  const {
    destination,
    destinationLabel,
    departureDate,
    departureTimestamp,
    departureWindow = 'any',
    departureTimezoneOffset = 0,
    travelers,
    originQuery,
    originLabel,
    originAirportCode,
    destinationAirportCode,
  } = await request.json();
  const duffelToken = process.env.DUFFEL_ACCESS_TOKEN;
  const hasOriginCode = typeof originAirportCode === 'string' && /^[A-Z]{3}$/.test(originAirportCode);

  if (!duffelToken) {
    return NextResponse.json({ error: 'Flight search is not configured. Add DUFFEL_ACCESS_TOKEN.' }, { status: 503 });
  }

  if (typeof destination !== 'string' || !destination.trim() || typeof departureDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate) || !Number.isInteger(travelers) || travelers < 1 || !validDepartureWindows.includes(departureWindow)) {
    return NextResponse.json({ error: 'Destination, date, and traveler count are required.' }, { status: 400 });
  }

  if (!Number.isInteger(departureTimezoneOffset) || departureTimezoneOffset < -840 || departureTimezoneOffset > 840) {
    return NextResponse.json({ error: 'The departure timezone is invalid.' }, { status: 400 });
  }

  const requestedDate = new Date(`${departureDate}T00:00:00Z`);
  if (Number.isNaN(requestedDate.getTime()) || requestedDate.toISOString().slice(0, 10) !== departureDate) {
    return NextResponse.json({ error: 'Choose a valid departure date.' }, { status: 400 });
  }
  const todayForTraveler = new Date(Date.now() - departureTimezoneOffset * 60_000).toISOString().slice(0, 10);
  if (departureDate < todayForTraveler) {
    return NextResponse.json({ error: 'Choose a future departure date.' }, { status: 400 });
  }

  const searchTimestamp = typeof departureTimestamp === 'string' && !Number.isNaN(Date.parse(departureTimestamp))
    ? departureTimestamp
    : `${departureDate}T00:00:00.000Z`;

  try {
    const originCode = hasOriginCode ? originAirportCode : undefined;
    const destinationCode = typeof destinationAirportCode === 'string' && /^[A-Z]{3}$/.test(destinationAirportCode)
      ? destinationAirportCode
      : undefined;
    const originLookup = originCode
      ? Promise.resolve({ iata_code: originCode })
      : typeof originQuery === 'string' && originQuery.trim()
        ? findPlace(originQuery, duffelToken)
        : Promise.resolve(undefined);
    const destinationLookup = destinationCode
      ? Promise.resolve({ iata_code: destinationCode })
      : findPlace(destination, duffelToken);
    const [destinationPlace, originPlace] = await Promise.all([
      destinationLookup,
      originLookup,
    ]);
    const resolvedDestination = destinationPlace?.iata_code;
    if (!resolvedDestination) return NextResponse.json({ error: `No airport found for ${destination}.` }, { status: 404 });
    // Never silently swap the traveler's origin for a server default. A search
    // must use the departure airport the traveler actually chose.
    const resolvedOrigin = originPlace?.iata_code;
    if (!resolvedOrigin) {
      return NextResponse.json({ error: `No airport found for ${originQuery || 'your departure'}. Choose a departure airport.` }, { status: 404 });
    }
    const requestedSearch = await requestOffers(departureDate, resolvedOrigin, resolvedDestination, travelers, duffelToken);
    const flights = requestedSearch.flights.filter((flight) => departureWindow === 'any'
      || (flight.departureAt && departureWindowMatches(flight.departureAt, departureWindow)));
    let dateSuggestions: FlightDateSuggestion[] = [];
    let suggestionWarning: string | undefined;

    if (flights.length === 0) {
      const suggestionFlights = departureWindow !== 'any' ? [...requestedSearch.flights] : [];
      const nextDates = Array.from({ length: 7 }, (_, index) => addDays(departureDate, index + 1));
      const nearbySearches = await Promise.allSettled(
        nextDates.map((date) => requestOffers(date, resolvedOrigin, resolvedDestination, travelers, duffelToken)),
      );
      let failedDateCount = 0;
      for (const result of nearbySearches) {
        if (result.status === 'fulfilled') suggestionFlights.push(...result.value.flights);
        else failedDateCount += 1;
      }
      dateSuggestions = summarizeDateSuggestions(suggestionFlights);
      if (failedDateCount > 0) {
        suggestionWarning = `Duffel could not check ${failedDateCount} nearby ${failedDateCount === 1 ? 'date' : 'dates'}.`;
      }
    }

    return NextResponse.json({
      flights,
      dateSuggestions,
      ...(suggestionWarning ? { suggestionWarning } : {}),
      departureDate,
      departureWindow,
      departureTimestamp: searchTimestamp,
      provider: 'duffel',
      originCode: resolvedOrigin,
      destinationCode: resolvedDestination,
      liveMode: requestedSearch.offers.some((offer) => offer.live_mode === true),
      // Keep the human labels for the result heading; the route itself uses the
      // actual IATA codes returned by the airline.
      originLabel: originLabel || resolvedOrigin,
      destinationLabel: destinationLabel || destination,
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'The flight provider is temporarily unavailable.' }, { status: 502 });
  }
}
