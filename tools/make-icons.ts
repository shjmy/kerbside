// Draws the app's catalog icons: a little blue wheelie bin, 8x8 for the front and 11x11 in grey
// for the back.
//
//   node --experimental-strip-types --no-warnings tools/make-icons.ts

import { writeFileSync } from "node:fs";
import { png } from "./preview.ts";

// prettier-ignore
const FRONT = [
  ".LLLLLL.",
  "LLLLLLLL",
  ".BBBBBB.",
  ".BDBBDB.",
  ".BDBBDB.",
  ".BBBBBB.",
  "..BBBB..",
  ".W....W.",
];

// prettier-ignore
const BACK = [
  "..LLLLLLL..",
  ".LLLLLLLLL.",
  "..BBBBBBB..",
  "..BDBBBDB..",
  "..BDBBBDB..",
  "..BDBBBDB..",
  "..BDBBBDB..",
  "..BBBBBBB..",
  "...BBBBB...",
  "..WW...WW..",
  "..WW...WW..",
];

type RGB = [number, number, number];

function draw(rows: string[], colors: Record<string, RGB>): Buffer {
  const h = rows.length;
  const w = rows[0].length;
  const rgb = new Uint8Array(w * h * 3);
  rows.forEach((r, y) => [...r].forEach((ch, x) => rgb.set(colors[ch] ?? [0, 0, 0], (y * w + x) * 3)));
  return png(w, h, rgb);
}

writeFileSync("src/appmeta/icon_front_8x8.png", draw(FRONT, { L: [110, 170, 255], B: [30, 120, 255], D: [18, 72, 153], W: [80, 80, 80] }));
writeFileSync("src/appmeta/icon_back_11x11.png", draw(BACK, { L: [255, 255, 255], B: [200, 200, 200], D: [110, 110, 110], W: [130, 130, 130] }));
console.log("wrote src/appmeta/icon_front_8x8.png and icon_back_11x11.png");
