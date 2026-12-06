// Renders front strips to a PNG without a BUSY Bar, for tuning the bins and the glow. Words are not
// drawn (the bar has its own fonts): each text element shows as a faint box where it would sit.
//
//   node --experimental-strip-types --no-warnings tools/preview.ts preview.png
//
// Strips, top to bottom: a calm day, bin night at three points of a breath, bins out, looking ahead
// with four bins.

import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { demoBins } from "../src/core/config.ts";
import type { Bin } from "../src/core/schedule.ts";
import { frontElements, type FrontModel } from "../src/views/front.ts";
import { inkWidth, LINE, type El } from "../src/views/el.ts";

const W = 72;
const H = 16;
const SCALE = 10;
const GAP = 8;

function crc32(buf: Buffer): number {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

export function png(w: number, h: number, rgb: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

type Px = [number, number, number];

function rgba(hex: string): [number, number, number, number] {
  const h = hex.replace("#", "");
  const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
  return [n(0), n(2), n(4), h.length >= 8 ? n(6) / 255 : 1];
}

function blend(px: Px, c: [number, number, number, number]): void {
  for (let i = 0; i < 3; i++) px[i] = Math.round(px[i] * (1 - c[3]) + c[i] * c[3]);
}

/** One frame's 72x16 pixels from its elements, by z order. */
function rasterise(els: El[]): Px[][] {
  const px: Px[][] = [];
  for (let y = 0; y < H; y++) {
    px.push([]);
    for (let x = 0; x < W; x++) px[y].push([0, 0, 0]);
  }
  const put = (x: number, y: number, c: [number, number, number, number]) => {
    if (x >= 0 && x < W && y >= 0 && y < H) blend(px[y][x], c);
  };
  for (const el of [...els].sort((a, b) => a.z_index - b.z_index)) {
    if (el.type === "rectangle") {
      const c = rgba(el.fill_colors[0]);
      for (let y = 0; y < el.height; y++) for (let x = 0; x < el.width; x++) put(el.x + x, el.y + y, c);
    } else if (el.type === "xpmbitmap") {
      const lines = el.data.split("\n").slice(1);
      const [w, h, n] = lines[0].split(" ").map(Number);
      const pal = new Map<string, [number, number, number, number] | null>();
      for (let i = 1; i <= n; i++) {
        const [ch, , col] = lines[i].split(" ");
        pal.set(ch, col === "None" ? null : rgba(col));
      }
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const c = pal.get(lines[1 + n + y][x]);
          if (c) put(el.x + x, el.y + y, c);
        }
    } else if (el.type === "text") {
      // A faint box the size of the words.
      const c = rgba(el.color);
      c[3] *= 0.35;
      const w = inkWidth(el.text, el.font);
      const top = el.font === "tiny" ? 1 : 2;
      const hgt = el.font === "tiny" ? 4 : LINE[el.font] - 4;
      for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) put(el.x + x, el.y + top + y, c);
    }
  }
  return px;
}

function paint(img: Uint8Array, imgW: number, oy: number, px: Px[][]): void {
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let py = 1; py < SCALE - 1; py++)
        for (let pxl = 1; pxl < SCALE - 1; pxl++) {
          const o = ((oy + y * SCALE + py) * imgW + x * SCALE + pxl) * 3;
          img.set(px[y][x], o);
        }
}

function main(): void {
  const out = process.argv[2] ?? "preview.png";
  const tomorrow = 20000;
  const bins: Bin[] = [...demoBins(tomorrow), { name: "Glass", color: "#B450FF", everyWeeks: 2, anchor: tomorrow }];
  const two = { day: tomorrow, original: tomorrow, bins: [1, 2] };
  const four = { day: tomorrow, original: tomorrow, bins: [0, 1, 2, 3] };
  const base: FrontModel = { bins, phase: { kind: "upcoming", c: two, days: 3 }, ahead: null, remindAt: 1080, demo: false, setup: false, rolledAt: null, toast: null };
  const frames: [FrontModel, number][] = [
    [base, 0],
    [{ ...base, phase: { kind: "due", c: two, tonight: true } }, 2000],
    [{ ...base, phase: { kind: "due", c: two, tonight: true } }, 1000],
    [{ ...base, phase: { kind: "due", c: two, tonight: true } }, 6000],
    [{ ...base, phase: { kind: "out", c: two, tonight: true }, rolledAt: 0 }, 400],
    [{ ...base, phase: { kind: "out", c: two, tonight: true } }, 0],
    [{ ...base, phase: { kind: "due", c: four, tonight: true } }, 2000],
  ];
  const w = W * SCALE;
  const h = frames.length * (H * SCALE + GAP) - GAP;
  const img = new Uint8Array(w * h * 3).fill(30);
  frames.forEach(([m, now], i) => paint(img, w, i * (H * SCALE + GAP), rasterise(frontElements(m, now))));
  writeFileSync(out, png(w, h, img));
  console.log(`wrote ${out}`);
}

if (process.argv[1]?.endsWith("preview.ts")) main();
