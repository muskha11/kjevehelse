/**
 * Editors schedule in Norwegian local time (`<input type="datetime-local">` has no zone).
 * Converts both ways without a date library, using Intl's tz database (handles DST).
 */
export const TIME_ZONE = "Europe/Oslo";

function offsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

/** "2026-03-29T02:30" (Oslo wall time) → Date, or null when malformed. */
export function osloLocalToDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  const naive = Date.UTC(y, mo - 1, d, h, mi);
  // Two passes settle the offset across DST boundaries.
  let guess = naive - offsetMinutes(new Date(naive)) * 60_000;
  guess = naive - offsetMinutes(new Date(guess)) * 60_000;
  const date = new Date(guess);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Date → "YYYY-MM-DDTHH:mm" in Oslo time, for the input's value. */
export function dateToOsloLocal(date: Date): string {
  const shifted = new Date(date.getTime() + offsetMinutes(date) * 60_000);
  return shifted.toISOString().slice(0, 16);
}
