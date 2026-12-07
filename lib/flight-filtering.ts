import type { Flight } from "./flight-types";

export type FlightSort = "recommended" | "price" | "duration";
export type FlightStopFilter = "any" | "nonstop" | "one-stop";

type FlightFilters = {
  sort: FlightSort;
  maxPrice: number | null;
  stops: FlightStopFilter;
};

function durationInMinutes(value: string) {
  const hours = Number(value.match(/(\d+(?:\.\d+)?)\s*h/i)?.[1] || 0);
  const minutes = Number(value.match(/(\d+)\s*m/i)?.[1] || 0);
  return hours || minutes ? hours * 60 + minutes : Number.POSITIVE_INFINITY;
}

export function filterAndSortFlights(flights: Flight[], filters: FlightFilters) {
  const matching = flights.filter((flight) => {
    if (filters.maxPrice !== null && flight.price > filters.maxPrice) return false;
    if (filters.stops === "nonstop" && flight.stops !== 0) return false;
    if (filters.stops === "one-stop" && (flight.stops === undefined || flight.stops > 1)) return false;
    return true;
  });

  if (filters.sort === "recommended") return matching;

  return matching.sort((left, right) => {
    if (filters.sort === "price") {
      return left.price - right.price || durationInMinutes(left.duration) - durationInMinutes(right.duration);
    }
    return durationInMinutes(left.duration) - durationInMinutes(right.duration) || left.price - right.price;
  });
}
