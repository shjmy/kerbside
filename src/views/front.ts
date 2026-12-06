// The front strip (72x16, colour), facing the room. Pure.
//
// Left: the bins of the collection as pixel wheelie bins in their own colours. Right: when, in two
// lines. On bin night the whole strip breathes in the colour of each bin in turn and the bins
// wobble; after START they roll off to the kerb and a tick stays until the morning.

import { clockLabel, shortDateLabel, shortWeekday } from "../core/days.ts";
import type { Bin, Collection, Phase } from "../core/schedule.ts";
import { BIN_W, binXpm, ledColor, tickXpm } from "./art.ts";
import { FRONT_W, fit, inkWidth, rect, text, xpm, yForCapTop, type El, type Font } from "./el.ts";

export const BREATH_MS = 4000;
export const WORD_MS = 2500;
export const ROLL_MS = 900;
const WOBBLE_MS = 450;

const LINE1: Font = "normal";
const LINE2: Font = "tiny";
const BIN_Y = 2;

export interface FrontModel {
  readonly bins: readonly Bin[];
  readonly phase: Phase;
  /** Looking ahead with the wheel: the collection shown and how many days away. */
  readonly ahead: { readonly c: Collection; readonly days: number; readonly moved: number } | null;
  readonly remindAt: number;
  readonly demo: boolean;
  /** Nothing set up and the settings have mistakes. */
  readonly setup: boolean;
  /** When START sent the bins out (they roll away for ROLL_MS), or null. */
  readonly rolledAt: number | null;
  readonly toast: string | null;
}

/** Bins to the left: x of each icon, and where the words start. */
export function binLayout(count: number): { xs: number[]; textX: number } {
  const step = count <= 2 ? BIN_W + 2 : count === 3 ? 8 : 6;
  const xs: number[] = [];
  for (let i = 0; i < count; i++) xs.push(1 + i * step);
  const end = count === 0 ? 0 : xs[count - 1] + BIN_W;
  return { xs, textX: end + 3 };
}

/** The first of `words` that fits `width` in `font` (the last one cut to fit when none does). */
function firstFit(words: readonly string[], width: number, font: Font): string {
  for (const w of words) if (inkWidth(w, font) <= width) return w;
  return fit(words[words.length - 1], width, font);
}

/** Cycles through `options` every WORD_MS. */
function cycle<T>(options: readonly T[], now: number): T {
  return options[Math.floor(now / WORD_MS) % options.length];
}

function daysWords(days: number): string[] {
  if (days === 0) return ["TODAY"];
  if (days === 1) return ["TOMORROW"];
  return [`IN ${days} DAYS`, `${days} DAYS`, `${days}D`];
}

function movedWords(moved: number): string[] {
  const n = Math.abs(moved);
  const sign = moved > 0 ? "+" : "-";
  return [`MOVED ${sign}${n} DAY${n > 1 ? "S" : ""}`, `MOVED ${sign}${n}D`, `${sign}${n}D`];
}

/** A short word for the collection day, as line 1 shows it. */
function whenWord(day: number, days: number): string {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return days < 7 ? shortWeekday(day) : shortDateLabel(day);
}

interface Look {
  /** Bin indexes to draw, or "tick" for the done state. */
  readonly icons: readonly number[] | "tick";
  readonly line1: readonly string[];
  /** Candidates for line 2, longest first; a list of lists takes turns every WORD_MS. */
  readonly line2: readonly (readonly string[])[];
  readonly bright: boolean;
  readonly glow: boolean;
}

function look(m: FrontModel): Look {
  if (m.setup) return { icons: [], line1: ["Set up"], line2: [["SEE SETTINGS", "SETTINGS"]], bright: true, glow: false };
  const demo = m.demo ? [["DEMO"]] : [];
  if (m.ahead) {
    const { c, days, moved } = m.ahead;
    const when = days < 2 ? [whenWord(c.day, days), shortDateLabel(c.day)] : [shortDateLabel(c.day), shortWeekday(c.day)];
    const line2 = moved !== 0 ? [daysWords(days), movedWords(moved)] : [daysWords(days)];
    return { icons: c.bins, line1: when, line2, bright: true, glow: false };
  }
  const p = m.phase;
  switch (p.kind) {
    case "none":
      return { icons: [], line1: ["No bins"], line2: [["SEE SETTINGS", "SETTINGS"]], bright: false, glow: false };
    case "upcoming": {
      const line2 = p.days === 1 ? [[`OUT AT ${clockLabel(m.remindAt)}`, `AT ${clockLabel(m.remindAt)}`]] : [daysWords(p.days)];
      return { icons: p.c.bins, line1: [whenWord(p.c.day, p.days), shortWeekday(p.c.day)], line2: [...line2, ...demo], bright: false, glow: false };
    }
    case "due":
      return {
        icons: p.c.bins,
        line1: [p.tonight ? "Tonight" : "Today"],
        line2: [["PUT OUT", "OUT"], ["PRESS START", "START"], ...demo],
        bright: true,
        glow: true,
      };
    case "out":
      return { icons: "tick", line1: ["Out"], line2: [["ALL DONE", "DONE"], ...demo], bright: true, glow: false };
  }
}

/** Glow strength 0..1 over one breath: slow in, slow out. */
export function breath(now: number): number {
  return 0.5 - 0.5 * Math.cos((2 * Math.PI * (now % BREATH_MS)) / BREATH_MS);
}

function alphaHex(a: number): string {
  const n = Math.max(0, Math.min(255, Math.round(a * 255)));
  return (n < 16 ? "0" : "") + n.toString(16).toUpperCase();
}

/** Glow levels are rounded to this many steps, so a frame is only sent when it looks different. */
const GLOW_STEPS = 10;

export function frontElements(m: FrontModel, now: number): El[] {
  const L = look(m);
  const out: El[] = [];
  const rolling = m.rolledAt !== null && now - m.rolledAt < ROLL_MS;
  const icons = rolling && m.phase.kind !== "none" && m.phase.kind !== "upcoming" ? m.phase.c.bins : L.icons;
  const count = icons === "tick" ? 1 : icons.length;
  const { xs, textX: binTextX } = binLayout(count);
  let textX = binTextX;

  if (L.glow && icons !== "tick" && icons.length > 0) {
    // Each breath takes the next bin's colour.
    const bin = m.bins[icons[Math.floor(now / BREATH_MS) % icons.length]];
    const level = Math.round(breath(now) * GLOW_STEPS) / GLOW_STEPS;
    const color = ledColor(bin.color);
    out.push(rect("f.glow", 0, 0, FRONT_W, 16, { color: color + alphaHex(0.1 + 0.45 * level), z: 0, display: "front" }));
  }

  if (icons === "tick") {
    out.push(xpm("f.tick", 2, 5, tickXpm("#3CDC50"), { z: 2, display: "front" }));
    textX = 14;
  } else {
    const t = rolling && m.rolledAt !== null ? (now - m.rolledAt) / ROLL_MS : 0;
    icons.forEach((bi, i) => {
      const bin = m.bins[bi];
      const color = ledColor(bin.color);
      // Wobble on bin night: neighbours rock in turn. Rolling: off to the right, speeding up.
      const lift = L.glow && !rolling && (Math.floor(now / WOBBLE_MS) + i) % 2 === 0 ? -1 : 0;
      const x = xs[i] + Math.round(t * t * (FRONT_W + 10));
      out.push(xpm(`f.bin${i}`, x, BIN_Y + lift, binXpm(color, L.bright ? 1 : 0.55), { z: 2 + (icons.length - i), display: "front" }));
    });
  }
  if (rolling) return out;

  const width = FRONT_W - 1 - textX;
  const c1 = L.bright ? "#FFFFFF" : "#B4B4B4";
  const c2 = L.bright ? (L.glow ? "#FFFFFF" : "#C8C8C8") : "#8C8C8C";
  const w1 = firstFit(L.line1, width, LINE1);
  const w2 = m.toast !== null ? firstFit([m.toast], width, LINE2) : firstFit(cycle(L.line2, now), width, LINE2);
  const y1 = yForCapTop(LINE1, 2);
  const y2 = yForCapTop(LINE2, 11);
  if (L.glow) {
    // A dark shadow keeps white words readable on a bright glow.
    out.push(text("f.l1s", textX + 1, y1 + 1, w1, { font: LINE1, color: "#000000", z: 5, display: "front" }));
    out.push(text("f.l2s", textX + 1, y2 + 1, w2, { font: LINE2, color: "#000000", z: 5, display: "front" }));
  }
  out.push(text("f.l1", textX, y1, w1, { font: LINE1, color: c1, z: 6, display: "front" }));
  out.push(text("f.l2", textX, y2, w2, { font: LINE2, color: m.toast !== null ? "#FFD040" : c2, z: 6, display: "front" }));
  return out;
}

/** Whether the front changes without input (breathing, wobbling, rolling): the app then ticks fast. */
export function frontMoving(m: FrontModel, now: number): boolean {
  if (m.rolledAt !== null && now - m.rolledAt < ROLL_MS) return true;
  return m.ahead === null && !m.setup && m.phase.kind === "due";
}
