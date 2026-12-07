import assert from "node:assert/strict";
import { test } from "node:test";
import { filterAndSortFlights } from "../lib/flight-filtering.ts";

const flights = [
  { id: "recommended", price: 250, duration: "4h 00m", stops: 1 },
  { id: "cheap-direct", price: 180, duration: "3h 30m", stops: 0 },
  { id: "fast", price: 300, duration: "2h 15m", stops: 0 },
  { id: "unknown-stops", price: 120, duration: "See provider" },
];

test("sorts fares by price or duration without mutating provider order", () => {
  assert.deepEqual(
    filterAndSortFlights(flights, { sort: "price", maxPrice: null, stops: "any" }).map((flight) => flight.id),
    ["unknown-stops", "cheap-direct", "recommended", "fast"],
  );
  assert.deepEqual(
    filterAndSortFlights(flights, { sort: "duration", maxPrice: null, stops: "any" }).map((flight) => flight.id),
    ["fast", "cheap-direct", "recommended", "unknown-stops"],
  );
  assert.deepEqual(
    filterAndSortFlights(flights, { sort: "recommended", maxPrice: null, stops: "any" }).map((flight) => flight.id),
    flights.map((flight) => flight.id),
  );
});

test("applies price and stop filters, excluding unknown stop counts from restricted results", () => {
  assert.deepEqual(
    filterAndSortFlights(flights, { sort: "recommended", maxPrice: 250, stops: "nonstop" }).map((flight) => flight.id),
    ["cheap-direct"],
  );
  assert.deepEqual(
    filterAndSortFlights(flights, { sort: "recommended", maxPrice: null, stops: "one-stop" }).map((flight) => flight.id),
    ["recommended", "cheap-direct", "fast"],
  );
});
