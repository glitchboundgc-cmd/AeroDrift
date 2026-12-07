import { flightClock, hasExplicitTimezone } from "./flight-times.ts";

type ReminderBooking = {
  departureAt: string | null;
  departureDate: string | null;
  departureTimezone: string | null;
};

function localDateTimeToEpoch(value: string, timezone: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;

  const target = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
  );
  let candidate = target;

  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const parts = Object.fromEntries(
        formatter.formatToParts(new Date(candidate))
          .filter((part) => part.type !== "literal")
          .map((part) => [part.type, Number(part.value)]),
      );
      const represented = Date.UTC(
        parts.year,
        parts.month - 1,
        parts.day,
        parts.hour,
        parts.minute,
      );
      candidate += target - represented;
    }
    return candidate;
  } catch {
    return null;
  }
}

function localMidnightEpoch(date: string, timestamp: string, timezone: string | null) {
  if (timezone) {
    const converted = localDateTimeToEpoch(`${date}T00:00`, timezone);
    if (converted !== null) return converted;
  }

  const offset = timestamp.match(/(Z|[+-]\d{2}:\d{2})$/)?.[1];
  if (offset) {
    const converted = Date.parse(`${date}T00:00:00${offset}`);
    if (Number.isFinite(converted)) return converted;
  }
  return null;
}

export function departureReminderTime(booking: ReminderBooking) {
  const timestamp = booking.departureAt;
  if (!timestamp) return null;

  let departureEpoch: number | null = null;
  if (hasExplicitTimezone(timestamp)) {
    departureEpoch = Date.parse(timestamp);
  } else if (booking.departureTimezone) {
    departureEpoch = localDateTimeToEpoch(timestamp, booking.departureTimezone);
  }
  if (departureEpoch === null || !Number.isFinite(departureEpoch)) return null;

  const departureDate = timestamp.slice(0, 10) || booking.departureDate;
  if (!departureDate || !/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) return null;
  const dayStart = localMidnightEpoch(departureDate, timestamp, booking.departureTimezone);
  if (dayStart === null) return null;

  return {
    departureEpoch,
    reminderEpoch: Math.max(departureEpoch - 3 * 60 * 60 * 1000, dayStart),
    departureTime: flightClock(timestamp),
  };
}

export function dateOffsetFromUtcToday(offsetDays: number) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}
