// The back screen (160x80 grey OLED, the right 12 px are the firmware's), facing the owner. Pure.
//
// A status line, the next collections with their bins, and what the buttons do now.

import { clockLabel, dateLabel } from "../core/days.ts";
import type { Bin, Collection, Phase } from "../core/schedule.ts";
import { greyOf } from "./art.ts";
import { BACK_W, fit, grey, inkWidth, rect, text, type El } from "./el.ts";

export const BACK_ROWS = 5;
const ROW_H = 10;
const LIST_Y = 13;
const NAMES_X = 50;

export interface BackModel {
  readonly bins: readonly Bin[];
  readonly phase: Phase;
  /** The next collections from the current one, at most BACK_ROWS shown. */
  readonly list: readonly Collection[];
  /** The row the wheel has picked (0 = the current collection). */
  readonly selected: number;
  readonly remindAt: number;
  readonly demo: boolean;
  readonly problems: readonly string[];
}

function status(m: BackModel): string {
  const p = m.phase;
  switch (p.kind) {
    case "none":
      return m.problems.length > 0 ? "Settings need a look" : "No bins set up";
    case "upcoming":
      return p.days === 1 ? `Bins out tonight from ${clockLabel(m.remindAt)}` : `Next bins in ${p.days} days`;
    case "due":
      return p.tonight ? "Bins out tonight!" : "Bins out this morning!";
    case "out":
      return "Bins are out. Well done.";
  }
}

function hints(m: BackModel): [string, string] {
  if (m.demo) return ["DEMO STREET: SET YOUR BINS IN SETTINGS", "HOLD OK: NEXT BIN NIGHT  BACK: EXIT"];
  if (m.selected > 0) return ["OK: MOVE BY A DAY (HOLIDAYS)", "BACK: TODAY  WHEEL: SCROLL"];
  if (m.phase.kind === "due") return ["START: THE BINS ARE OUT", "WHEEL: LOOK AHEAD  OK: MOVE A DAY"];
  if (m.phase.kind === "out") return ["START: NOT OUT AFTER ALL", "WHEEL: LOOK AHEAD  BACK: EXIT"];
  return ["WHEEL: LOOK AHEAD", "OK: MOVE A DAY  BACK: EXIT"];
}

export function backElements(m: BackModel): El[] {
  const out: El[] = [];
  const o = { display: "back" as const };
  out.push(text("b.status", 0, 0, fit(status(m), BACK_W - 1, "bold"), { ...o, font: "bold", color: grey(255), z: 2 }));

  const rows: { date: string; names: string; bins: readonly number[] }[] = [];
  if (m.problems.length > 0 && m.bins.length === 0) {
    for (const p of m.problems.slice(0, BACK_ROWS)) rows.push({ date: "", names: p, bins: [] });
  } else {
    for (const c of m.list.slice(0, BACK_ROWS)) {
      const moved = c.day !== c.original ? "*" : "";
      rows.push({ date: dateLabel(c.day) + moved, names: c.bins.map((i) => m.bins[i].name).join(" + "), bins: c.bins });
    }
  }

  rows.forEach((r, i) => {
    const y = LIST_Y + i * ROW_H;
    const sel = i === m.selected;
    if (sel) out.push(rect(`b.sel`, 0, y - 1, BACK_W, ROW_H, { ...o, color: grey(70), z: 1 }));
    out.push(text(`b.d${i}`, 1, y, r.date, { ...o, font: "small", color: grey(sel ? 255 : 200), z: 2 }));
    // A small swatch per bin, in the bin's brightness, before the names.
    let x = r.date === "" ? 1 : NAMES_X;
    r.bins.forEach((bi, k) => {
      out.push(rect(`b.s${i}_${k}`, x, y + 2, 3, 5, { ...o, color: grey(greyOf(m.bins[bi].color)), z: 2 }));
      x += 4;
    });
    if (r.bins.length > 0) x += 2;
    out.push(text(`b.n${i}`, x, y, fit(r.names, BACK_W - 1 - x, "small"), { ...o, font: "small", color: grey(sel ? 255 : 170), z: 2 }));
  });

  const [h1, h2] = hints(m);
  out.push(text("b.h1", 0, 67, fit(h1, BACK_W - 1, "tiny"), { ...o, font: "tiny", color: grey(150), z: 2 }));
  out.push(text("b.h2", 0, 74, fit(h2, BACK_W - 1, "tiny"), { ...o, font: "tiny", color: grey(150), z: 2 }));
  return out;
}

/** Width check helper for tests: whether `s` fits the back screen in `font`. */
export function fitsBack(s: string): boolean {
  return inkWidth(s, "tiny") <= BACK_W - 1;
}
