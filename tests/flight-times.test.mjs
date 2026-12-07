import assert from "node:assert/strict";
import { test } from "node:test";
import {
  departureWindowMatches,
  flightClock,
  flightDate,
  formatFlightDuration,
  scheduleFromProvider,
} from "../lib/flight-times.ts";
import { departureReminderTime } from "../lib/flight-reminders.ts";

test("uses provider wall-clock schedule values and the correct local departure window", () => {
  const departureAt = "2026-12-10T18:05:00-05:00";
  assert.equal(flightClock(departureAt), "18:05");
  assert.equal(flightDate(departureAt), "2026-12-10");
  assert.equal(departureWindowMatches(departureAt, "evening"), true);
  assert.equal(departureWindowMatches(departureAt, "afternoon"), false);
  assert.equal(departureWindowMatches("2026-12-10T05:59:00Z", "early"), true);
  assert.equal(departureWindowMatches("2026-12-10T06:00:00Z", "early"), false);
});

test("formats provider durations across dates without UTC-day assumptions", () => {
  assert.equal(formatFlightDuration("PT1D2H20M"), "26h 20m");
  assert.equal(
    formatFlightDuration(undefined, "2026-12-10T23:00:00-05:00", "2026-12-11T04:30:00-05:00"),
    "5h 30m",
  );
});

test("extracts the authoritative Duffel departure and arrival schedule", () => {
  assert.deepEqual(scheduleFromProvider({
    slices: [{
      segments: [
        {
          departing_at: "2026-12-10T18:05:00-05:00",
          arriving_at: "2026-12-10T21:30:00-05:00",
          origin: { time_zone: "America/New_York" },
        },
      ],
    }],
  }), {
    departureAt: "2026-12-10T18:05:00-05:00",
    arrivalAt: "2026-12-10T21:30:00-05:00",
    departureTimezone: "America/New_York",
  });
});

test("schedules reminders on the departure local day and skips ambiguous timestamps", () => {
  const beforeThreeAm = departureReminderTime({
    departureAt: "2026-12-10T02:00:00-05:00",
    departureDate: "2026-12-10",
    departureTimezone: null,
  });
  assert.equal(beforeThreeAm?.reminderEpoch, Date.parse("2026-12-10T00:00:00-05:00"));

  const timezoneOnly = departureReminderTime({
    departureAt: "2026-12-10T09:30:00",
    departureDate: "2026-12-10",
    departureTimezone: "America/New_York",
  });
  assert.equal(timezoneOnly?.departureEpoch, Date.parse("2026-12-10T14:30:00Z"));

  assert.equal(departureReminderTime({
    departureAt: "2026-12-10T09:30:00",
    departureDate: "2026-12-10",
    departureTimezone: null,
  }), null);
});
