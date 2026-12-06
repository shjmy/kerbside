// Local days and times. Pure.
//
// The bar's clock gives UTC (Date.now()) and its time zone's current offset (GET /api/time, read at
// launch and every hour, so it follows daylight saving). A day is counted as whole days since
// 1970-01-01 in local time, so collection maths is plain integer arithmetic.

export const DAY_MS = 86400000;
export const MIN_MS = 60000;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LONG_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A moment as the bar's local calendar sees it. */
export interface LocalTime {
  /** Local day number (days since 1970-01-01). */
  readonly day: number;
  /** Minutes since local midnight, 0..1439. */
  readonly minute: number;
}

export function localTime(utcMs: number, offsetMin: number): LocalTime {
  const ms = utcMs + offsetMin * MIN_MS;
  const day = Math.floor(ms / DAY_MS);
  return { day, minute: Math.floor((ms - day * DAY_MS) / MIN_MS) };
}

/** The UTC moment of `minute` past local midnight on `day`. */
export function utcOf(day: number, minute: number, offsetMin: number): number {
  return day * DAY_MS + (minute - offsetMin) * MIN_MS;
}

/** "+05:30" or "Z" at the end of an ISO 8601 time -> minutes east of UTC; null when there is none. */
export function parseOffset(iso: string): number | null {
  if (/Z$/.test(iso)) return 0;
  const m = /([+-])(\d\d):?(\d\d)$/.exec(iso);
  if (!m) return null;
  const v = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === "-" ? -v : v;
}

/** Day number of a calendar date, or null when the date does not exist. */
export function dayOf(y: number, m: number, d: number): number | null {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const ms = Date.UTC(y, m - 1, d);
  const back = new Date(ms);
  if (back.getUTCMonth() !== m - 1 || back.getUTCDate() !== d) return null;
  return Math.round(ms / DAY_MS);
}

/**
 * A date as typed in the settings: "2026-12-11", also with / or . between the parts. Day-first and
 * month-first dates are refused rather than guessed: 03/04 means different days in different homes.
 * Empty text gives "empty"; anything else that is not a real date gives "bad".
 */
export function parseDate(text: string): number | "empty" | "bad" {
  const t = text.trim();
  if (t === "") return "empty";
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);
  if (!m) return "bad";
  return dayOf(Number(m[1]), Number(m[2]), Number(m[3])) ?? "bad";
}

/** "HH:MM" -> minutes since midnight, or null. */
export function parseClock(text: unknown): number | null {
  if (typeof text !== "string") return null;
  const m = /^\s*(\d{1,2}):(\d{2})\s*$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** 0 = Sunday. */
export function weekday(day: number): number {
  return (((day + 4) % 7) + 7) % 7;
}

export function shortWeekday(day: number): string {
  return DAYS[weekday(day)];
}

export function longWeekday(day: number): string {
  return LONG_DAYS[weekday(day)];
}

/** "Thu 11 Dec". */
export function dateLabel(day: number): string {
  const d = new Date(day * DAY_MS);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Thu 11". */
export function shortDateLabel(day: number): string {
  return `${shortWeekday(day)} ${new Date(day * DAY_MS).getUTCDate()}`;
}

/** "18:00". */
export function clockLabel(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${h < 10 ? "0" : ""}${h}:${m < 10 ? "0" : ""}${m}`;
}
