const timestampPattern = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;

export type FlightSchedule = {
  departureAt: string;
  arrivalAt: string;
  departureTimezone?: string;
};

export function flightClock(value?: string) {
  const match = typeof value === "string" ? timestampPattern.exec(value) : null;
  return match ? `${match[2]}:${match[3]}` : undefined;
}

export function flightDate(value?: string) {
  const match = typeof value === "string" ? timestampPattern.exec(value) : null;
  return match?.[1];
}

export function hasExplicitTimezone(value: string) {
  const match = timestampPattern.exec(value);
  return Boolean(match?.[4] && Number.isFinite(Date.parse(value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function scheduleFromProvider(value: unknown): FlightSchedule | null {
  if (!isRecord(value) || !Array.isArray(value.slices)) return null;
  const segments = value.slices.flatMap((slice) =>
    isRecord(slice) && Array.isArray(slice.segments) ? slice.segments : [],
  ).filter(isRecord);
  const first = segments[0];
  const last = segments.at(-1);
  if (typeof first?.departing_at !== "string" || typeof last?.arriving_at !== "string") return null;
  if (!flightClock(first.departing_at) || !flightClock(last.arriving_at)) return null;

  const origin = isRecord(first.origin) ? first.origin : null;
  const timezone = typeof origin?.time_zone === "string"
    ? origin.time_zone
    : typeof origin?.timezone === "string"
      ? origin.timezone
      : undefined;

  return {
    departureAt: first.departing_at,
    arrivalAt: last.arriving_at,
    ...(timezone ? { departureTimezone: timezone } : {}),
  };
}

export function formatFlightDuration(duration?: string, departureAt?: string, arrivalAt?: string) {
  if (duration && /^PT(?=.*\d)(?:\d+D)?(?:\d+H)?(?:\d+M)?$/.test(duration)) {
    const days = Number(duration.match(/(\d+)D/)?.[1] || 0);
    const hours = Number(duration.match(/(\d+)H/)?.[1] || 0) + days * 24;
    const minutes = Number(duration.match(/(\d+)M/)?.[1] || 0);
    return [hours ? `${hours}h` : "", minutes ? `${minutes}m` : ""].filter(Boolean).join(" ") || "Under 1m";
  }

  if (departureAt && arrivalAt && hasExplicitTimezone(departureAt) && hasExplicitTimezone(arrivalAt)) {
    const elapsedMinutes = Math.round((Date.parse(arrivalAt) - Date.parse(departureAt)) / 60_000);
    if (elapsedMinutes >= 0) {
      const hours = Math.floor(elapsedMinutes / 60);
      const minutes = elapsedMinutes % 60;
      return [hours ? `${hours}h` : "", minutes ? `${minutes}m` : ""].filter(Boolean).join(" ") || "Under 1m";
    }
  }

  return "See provider";
}

export function departureWindowMatches(value: string, window: string) {
  if (window === "any") return true;
  const clock = flightClock(value);
  if (!clock) return false;
  const hour = Number(clock.slice(0, 2));
  if (window === "early") return hour < 6;
  if (window === "morning") return hour >= 6 && hour < 12;
  if (window === "afternoon") return hour >= 12 && hour < 18;
  return window === "evening" && hour >= 18;
}
