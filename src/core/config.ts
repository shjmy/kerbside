// The app's settings as the bar hands them over, turned into bins. Pure.
//
// Four bin slots, each with a name, a colour, how often it goes and the date of any one collection.
// A slot is used when it has a repeat and a valid date. With no slot in use and no mistakes, the app
// runs its demo street, so a fresh install shows what it does straight away.

import { parseClock, parseDate } from "./days.ts";
import type { Bin } from "./schedule.ts";

export const SLOTS = 4;
export const DEFAULT_REMIND = 18 * 60;

export interface Config {
  readonly bins: readonly Bin[];
  /** Minutes past midnight, the evening before. */
  readonly remindAt: number;
  readonly sound: boolean;
  /** No bin is set up and nothing is wrong: show the demo street. */
  readonly demo: boolean;
  /** Short notes on what could not be read, for the back screen ("Bin 2: date"). */
  readonly problems: readonly string[];
}

/** What each slot holds out of the box, also the demo street. */
export const DEFAULT_BINS: readonly { name: string; color: string; every: number }[] = [
  { name: "Rubbish", color: "#8C96A0", every: 2 },
  { name: "Recycling", color: "#1E78FF", every: 2 },
  { name: "Garden", color: "#2DC83C", every: 4 },
  { name: "Glass", color: "#B450FF", every: 0 },
];

function str(v: unknown, fallback: string): string {
  return typeof v === "string" ? v : fallback;
}

function colorOf(v: unknown, fallback: string): string {
  return typeof v === "string" && /^#[0-9A-Fa-f]{6}/.test(v) ? v.slice(0, 7).toUpperCase() : fallback;
}

/** "off", "1".."4" (or a number) -> weeks, 0 for off. */
function everyOf(v: unknown, fallback: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? (v === "off" ? 0 : Number(v)) : fallback;
  return Number.isInteger(n) && n >= 0 && n <= 4 ? n : fallback;
}

export function readConfig(values: Record<string, unknown> | null): Config {
  const v = values ?? {};
  const bins: Bin[] = [];
  const problems: string[] = [];
  for (let i = 0; i < SLOTS; i++) {
    const n = i + 1;
    const def = DEFAULT_BINS[i];
    const every = everyOf(v[`bin${n}_every`], def.every);
    const date = parseDate(str(v[`bin${n}_date`], ""));
    if (date === "bad") problems.push(`Bin ${n}: date is not YYYY-MM-DD`);
    if (every === 0 || typeof date !== "number") continue;
    const name = str(v[`bin${n}_name`], def.name).trim() || def.name;
    bins.push({ name, color: colorOf(v[`bin${n}_color`], def.color), everyWeeks: every, anchor: date });
  }
  const remind = parseClock(v.remind_at);
  if (v.remind_at !== undefined && remind === null) problems.push("Reminder time is not HH:MM");
  return {
    bins,
    remindAt: remind ?? DEFAULT_REMIND,
    sound: v.sound !== false,
    demo: bins.length === 0 && problems.length === 0,
    problems,
  };
}

/**
 * The demo street, laid out so that `tomorrow` is a two-bin night (recycling and garden) and the
 * week after is rubbish: the alternation shows within two clicks of the wheel.
 */
export function demoBins(tomorrow: number): Bin[] {
  return [
    { name: DEFAULT_BINS[0].name, color: DEFAULT_BINS[0].color, everyWeeks: 2, anchor: tomorrow + 7 },
    { name: DEFAULT_BINS[1].name, color: DEFAULT_BINS[1].color, everyWeeks: 2, anchor: tomorrow },
    { name: DEFAULT_BINS[2].name, color: DEFAULT_BINS[2].color, everyWeeks: 4, anchor: tomorrow },
  ];
}
