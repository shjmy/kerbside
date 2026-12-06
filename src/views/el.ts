// Element builders for the front and back views (shared with our sibling apps Music Tin and Live
// Now). Pure: builds plain element objects for the draw request and measures text with a local
// width table. Every element carries id, x, y, align, z_index and display, so a redraw replaces it.

import type { DisplayDrawParams } from "@busy-app/busy-lib";

export type Display = "front" | "back";
export type Font = "tiny" | "small" | "normal" | "condensed" | "bold" | "large" | "extra_large";
export type Align =
  | "top_left"
  | "top_mid"
  | "top_right"
  | "mid_left"
  | "center"
  | "mid_right"
  | "bottom_left"
  | "bottom_mid"
  | "bottom_right";

interface Base {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly align: Align;
  readonly z_index: number;
  readonly display: Display;
}

export interface TextEl extends Base {
  readonly type: "text";
  readonly text: string;
  readonly font: Font;
  readonly color: string;
}

export interface RectEl extends Base {
  readonly type: "rectangle";
  readonly width: number;
  readonly height: number;
  readonly fill: "solid" | "none";
  readonly fill_colors: string[];
  readonly border_width: number;
  readonly border_color: string;
}

export interface XpmEl extends Base {
  readonly type: "xpmbitmap";
  readonly data: string;
}

export type El = TextEl | RectEl | XpmEl;

// Compile-time check that our elements are what DisplayDraw accepts.
type DrawElement = NonNullable<DisplayDrawParams["elements"]>[number];
type Accepts<T extends DrawElement> = T;
/** An element ready for device.DisplayDraw. */
export type Element = Accepts<El>;

export const FRONT_W = 72;
export const FRONT_H = 16;
/** The back's right 12 px belong to the firmware's status bar. */
export const BACK_W = 148;
export const BACK_H = 80;

// ---- colours ----

/** "#RRGGBB" or "#RRGGBBAA" to "#RRGGBBAA". */
export function rgba(hex: string): string {
  const h = hex.charAt(0) === "#" ? hex.slice(1) : hex;
  return "#" + (h.length >= 8 ? h.slice(0, 8) : h.slice(0, 6) + "FF").toUpperCase();
}

/** A grey level 0..255 as "#RRGGBB" (the back OLED is grey). */
export function grey(level: number): string {
  const h = hex2(level);
  return "#" + h + h + h;
}

/** Mix two "#RRGGBB" colours, t = 0 gives a, 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1, 7), 16);
  const pb = parseInt(b.slice(1, 7), 16);
  let out = "#";
  for (const shift of [16, 8, 0]) {
    const ca = (pa >> shift) & 255;
    const cb = (pb >> shift) & 255;
    out += hex2(ca + (cb - ca) * t);
  }
  return out;
}

function hex2(v: number): string {
  const n = Math.max(0, Math.min(255, Math.round(v)));
  return (n < 16 ? "0" : "") + n.toString(16).toUpperCase();
}

// ---- builders ----

interface Common {
  z: number;
  display: Display;
}

export function text(
  id: string,
  x: number,
  y: number,
  value: string,
  o: Common & { font: Font; color: string; align?: Align },
): TextEl {
  return {
    id,
    type: "text",
    text: value,
    font: o.font,
    color: rgba(o.color),
    x: Math.round(x),
    y: Math.round(y),
    align: o.align ?? "top_left",
    z_index: o.z,
    display: o.display,
  };
}

export function rect(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  o: Common & { color: string; filled?: boolean; border?: string; borderWidth?: number },
): RectEl {
  const filled = o.filled ?? true;
  return {
    id,
    type: "rectangle",
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(1, Math.round(w)),
    height: Math.max(1, Math.round(h)),
    fill: filled ? "solid" : "none",
    fill_colors: [rgba(o.color)],
    border_width: o.borderWidth ?? 0,
    border_color: rgba(o.border ?? o.color),
    align: "top_left",
    z_index: o.z,
    display: o.display,
  };
}

export function xpm(id: string, x: number, y: number, data: string, o: Common): XpmEl {
  return { id, type: "xpmbitmap", data, x: Math.round(x), y: Math.round(y), align: "top_left", z_index: o.z, display: o.display };
}

// ---- text metrics ----
// Advance widths (glyph plus its 1 px gap) of printable ASCII 32..126, one char per glyph:
// width = charCode - 48. Same numbers as busy-lib's textWidth (a test checks), kept local so
// measuring needs no font maps on the bar.
const ADVANCE: Record<Font, string> = {
  tiny: "32464552334424254444444444224444444444444445465545444566465353443444443342242644443444464444245",
  small: "22464552334423234344444444234444555555555245465555554546444333444444443442342644443434464444245",
  normal: "53466872334634456666666666234646866666666456586666666668666353655555555554454655554555666554346",
  condensed: "53466872334634455555555555234646866666666456586666666668666353655555555554454655554555666554346",
  bold: "54489982444734467777777777235757:777766775676:877777778;777464755666666665565866665666787665456",
  large: "63498:92446634467577777777235656:877877884777:887877888:8873636666666656644648666656566:6664248",
  extra_large: "436:9;:3557734368588888888335757<88887788578798888887899887464855888877885787988888878998876368",
};

/** Line height of each font in px. */
export const LINE: Record<Font, number> = { tiny: 6, small: 9, normal: 11, condensed: 11, bold: 11, large: 13, extra_large: 14 };

/** Where capitals start (px below the element's top) and how tall they are. */
export const CAP: Record<Font, { top: number; height: number }> = {
  tiny: { top: 1, height: 4 },
  small: { top: 2, height: 5 },
  normal: { top: 2, height: 7 },
  condensed: { top: 2, height: 7 },
  bold: { top: 2, height: 7 },
  large: { top: 2, height: 9 },
  extra_large: { top: 2, height: 10 },
};

function advance(code: number, font: Font): number {
  return code >= 32 && code <= 126 ? ADVANCE[font].charCodeAt(code - 32) - 48 : 4;
}

/** Advance width of `s` (the last glyph's 1 px gap included). */
export function advanceWidth(s: string, font: Font): number {
  let w = 0;
  for (let i = 0; i < s.length; i++) w += advance(s.charCodeAt(i), font);
  return w;
}

/** Ink width of `s` in px: the pixels it covers when drawn (0 for ""). */
export function inkWidth(s: string, font: Font): number {
  return s.length === 0 ? 0 : advanceWidth(s, font) - 1;
}

/** How many leading characters of `s` fit in `maxPx` of ink. */
export function fitCount(s: string, maxPx: number, font: Font): number {
  let w = 0;
  for (let i = 0; i < s.length; i++) {
    w += advance(s.charCodeAt(i), font);
    if (w - 1 > maxPx) return i;
  }
  return s.length;
}

/** Cut `s` to fit `maxPx`, ending with "." when cut. */
export function fit(s: string, maxPx: number, font: Font): string {
  if (fitCount(s, maxPx, font) === s.length) return s;
  const n = fitCount(s, maxPx - advanceWidth(".", font), font);
  return s.slice(0, n).replace(/ +$/, "") + ".";
}

/** The y that puts the capitals of `font` with their top on row `capTop`. */
export function yForCapTop(font: Font, capTop: number): number {
  return capTop - CAP[font].top;
}

