// Pixel art and colours: the wheelie bin, the tick, and how a bin's colour looks on the LEDs. Pure.

export const BIN_W = 9;
export const BIN_H = 13;

// A wheelie bin seen from the front: L lid, B body, D the body's ribs, W wheels.
// prettier-ignore
const BIN_ROWS = [
  ".LLLLLLL.",
  "LLLLLLLLL",
  ".BBBBBBB.",
  ".BDBBBDB.",
  ".BDBBBDB.",
  ".BDBBBDB.",
  ".BDBBBDB.",
  ".BDBBBDB.",
  ".BDBBBDB.",
  ".BBBBBBB.",
  "..BBBBB..",
  ".WW...WW.",
  ".WW...WW.",
];

export const TICK_W = 9;
export const TICK_H = 7;

// prettier-ignore
const TICK_ROWS = [
  "........G",
  ".......GG",
  "G.....GG.",
  "GG...GG..",
  ".GG.GG...",
  "..GGG....",
  "...G.....",
];

function hex2(v: number): string {
  const n = Math.max(0, Math.min(255, Math.round(v)));
  return (n < 16 ? "0" : "") + n.toString(16).toUpperCase();
}

function channels(c: string): [number, number, number] {
  const n = parseInt(c.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mix two "#RRGGBB" colours: t = 0 gives a, 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const ca = channels(a);
  const cb = channels(b);
  return "#" + ca.map((v, i) => hex2(v + (cb[i] - v) * t)).join("");
}

/** Perceived brightness 0..255. */
export function luma(c: string): number {
  const [r, g, b] = channels(c);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * A bin colour as the LEDs should show it. A black bin is a common choice, but black is "off" on
 * the strip, so dark colours are lifted towards a mid grey that still reads as "the dark one".
 */
export function ledColor(c: string): string {
  const l = luma(c);
  return l >= 70 ? c : mix(c, "#9AA0A8", 1 - l / 70);
}

/** A grey level 0..255 for the back screen's OLED: the colour's brightness, kept readable. */
export function greyOf(c: string): number {
  return Math.round(110 + (luma(ledColor(c)) / 255) * 145);
}

/** The bin as XPM2 in `color` (already LED-ready), scaled by `level` (1 = full brightness). */
export function binXpm(color: string, level = 1): string {
  const body = mix("#000000", color, level);
  const lid = mix("#000000", mix(color, "#FFFFFF", 0.35), level);
  const rib = mix("#000000", mix(color, "#000000", 0.4), level);
  const wheel = mix("#000000", "#505050", level);
  return `! XPM2\n${BIN_W} ${BIN_H} 5 1\nL c ${lid}\nB c ${body}\nD c ${rib}\nW c ${wheel}\n. c None\n${BIN_ROWS.join("\n")}`;
}

export function tickXpm(color: string): string {
  return `! XPM2\n${TICK_W} ${TICK_H} 2 1\nG c ${color}\n. c None\n${TICK_ROWS.join("\n")}`;
}

/** The pixel rows of the bin, for previews and tests. */
export function binRows(): readonly string[] {
  return BIN_ROWS;
}
