// Which bins go out when. Pure.
//
// Each bin repeats every 1 to 4 weeks from one collection date the owner knows. Collection days are
// worked out on the fly, never stored. A holiday move ("this one is a day late") is kept per
// original date, so it moves every bin collected that day and nothing else.

import type { LocalTime } from "./days.ts";

export interface Bin {
  readonly name: string;
  /** "#RRGGBB" as set in the settings. */
  readonly color: string;
  /** 1 = weekly, 2 = fortnightly, up to 4. */
  readonly everyWeeks: number;
  /** Day number of any one collection of this bin. */
  readonly anchor: number;
}

/** Holiday moves: original collection day (as text) -> days later (negative: earlier). */
export type Shifts = Readonly<Record<string, number>>;

export interface Collection {
  /** The day the bins really go: the original day plus any move. */
  readonly day: number;
  /** The day the pattern gives. */
  readonly original: number;
  /** Indexes into the bins list, in list order. */
  readonly bins: readonly number[];
}

/** A collection stays current until noon on its day; after that the next one counts. */
export const MORNING_END = 12 * 60;

/** The moves the owner can pick for one collection, in the order OK steps through them. */
export const SHIFT_STEPS = [0, 1, 2, -1] as const;

/** The furthest a move reaches, either way: how far back to look for moved collections. */
const SHIFT_REACH = 2;

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

export function collectedOn(bin: Bin, day: number): boolean {
  return mod(day - bin.anchor, bin.everyWeeks * 7) === 0;
}

/** The move set for a collection's original day, 0 when none. */
export function shiftOf(shifts: Shifts, original: number): number {
  const v = shifts[String(original)];
  return typeof v === "number" && Number.isInteger(v) ? v : 0;
}

/**
 * The first `count` collections on or after `fromDay`, in date order. Bins on the same day (after
 * moves) make one collection. Looks at most a year ahead.
 */
export function collectionsFrom(bins: readonly Bin[], fromDay: number, count: number, shifts: Shifts = {}): Collection[] {
  if (bins.length === 0 || count <= 0) return [];
  const byDay = new Map<number, { original: number; bins: number[] }>();
  const out: Collection[] = [];
  const last = fromDay + 366;
  // Gather originals in order; a collection on day d can be moved by at most SHIFT_REACH, so once the
  // scan is SHIFT_REACH past a day, nothing else can land on it.
  for (let d = fromDay - SHIFT_REACH; d <= last + SHIFT_REACH; d++) {
    const here: number[] = [];
    for (let i = 0; i < bins.length; i++) if (collectedOn(bins[i], d)) here.push(i);
    if (here.length > 0) {
      const day = d + shiftOf(shifts, d);
      if (day >= fromDay) {
        const slot = byDay.get(day);
        if (slot) {
          for (const i of here) if (slot.bins.indexOf(i) < 0) slot.bins.push(i);
          slot.bins.sort((a, b) => a - b);
        } else byDay.set(day, { original: d, bins: here });
      }
    }
    // Every day up to d - SHIFT_REACH is final now.
    const done = d - SHIFT_REACH;
    const slot = byDay.get(done);
    if (slot) {
      out.push({ day: done, original: slot.original, bins: slot.bins });
      byDay.delete(done);
      if (out.length >= count) return out;
    }
  }
  return out;
}

export type Phase =
  | { readonly kind: "none" }
  /** Nothing to do yet: the next collection is `days` days away. */
  | { readonly kind: "upcoming"; readonly c: Collection; readonly days: number }
  /** Bin night: from the reminder time the day before until noon on the day. */
  | { readonly kind: "due"; readonly c: Collection; readonly tonight: boolean }
  /** Bin night, and the owner said the bins are out. */
  | { readonly kind: "out"; readonly c: Collection; readonly tonight: boolean };

/** The collection that counts now: the next one, or today's until noon. */
export function currentCollection(bins: readonly Bin[], now: LocalTime, shifts: Shifts = {}): Collection | null {
  const list = collectionsFrom(bins, now.day, 2, shifts);
  for (const c of list) if (c.day > now.day || now.minute < MORNING_END) return c;
  return null;
}

/**
 * Where the household is now. `remindAt` is minutes past midnight on the evening before; `outFor` is
 * the day of the collection the owner last marked as out.
 */
export function phaseAt(bins: readonly Bin[], now: LocalTime, remindAt: number, outFor: number | null, shifts: Shifts = {}): Phase {
  const c = currentCollection(bins, now, shifts);
  if (!c) return { kind: "none" };
  const days = c.day - now.day;
  const due = days === 0 || (days === 1 && now.minute >= remindAt);
  if (!due) return { kind: "upcoming", c, days };
  const tonight = days === 1;
  return outFor === c.day ? { kind: "out", c, tonight } : { kind: "due", c, tonight };
}

/** The next move in SHIFT_STEPS after `current`. */
export function nextShift(current: number): number {
  const i = (SHIFT_STEPS as readonly number[]).indexOf(current);
  return SHIFT_STEPS[(i + 1) % SHIFT_STEPS.length];
}

/** `shifts` with the move for `original` set (0 removes it) and moves for days before `today` - 7 dropped. */
export function withShift(shifts: Shifts, original: number, delta: number, today: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of Object.keys(shifts)) {
    const day = Number(k);
    if (day >= today - 7 && k !== String(original) && shiftOf(shifts, day) !== 0) out[k] = shifts[k];
  }
  if (delta !== 0) out[String(original)] = delta;
  return out;
}
