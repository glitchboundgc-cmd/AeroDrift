import assert from "node:assert/strict";
import { test } from "node:test";
import { placesToAirports } from "../lib/duffel.ts";
import { normalizeCountrySearch } from "../lib/destination-search.ts";

test("airport suggestions use city country context to exclude unrelated airports", () => {
  const airports = placesToAirports([
    { type: "city", iata_code: "LON", iata_country_code: "GB" },
    { type: "airport", iata_code: "STN", iata_country_code: "GB", city_name: "London", name: "London Stansted Airport" },
    { type: "airport", iata_code: "YXU", iata_country_code: "CA", name: "London International Airport" },
    { type: "airport", iata_code: "ELS", iata_country_code: "ZA", city_name: "East London", name: "East London Airport" },
  ]);

  assert.deepEqual(airports.map((airport) => airport.iataCode), ["STN"]);
});

test("airport records retain Duffel country codes and normalize IATA codes", () => {
  const airports = placesToAirports([
    { type: "airport", iata_code: "ebb", iata_country_code: "UG", name: "Entebbe International Airport" },
  ]);

  assert.equal(airports[0]?.iataCode, "EBB");
  assert.equal(airports[0]?.country, "UG");
});

test("destination search ignores accents", () => {
  assert.equal(normalizeCountrySearch("Reykjavík"), "reykjavik");
});
