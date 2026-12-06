import assert from "node:assert/strict";
import { test } from "node:test";
import { dayOf } from "../src/core/days.ts";
import {
  MORNING_END,
  collectionsFrom,
  currentCollection,
  nextShift,
  phaseAt,
  withShift,
  type Bin,
} from "../src/core/schedule.ts";

const D = (m: number, d: number) => dayOf(2026, m, d)!;
const FRI = D(12, 11);

// A typical street: rubbish and recycling on alternate Fridays, garden every 4 weeks with recycling.
const bins: Bin[] = [
  { name: "Rubbish", color: "#808080", everyWeeks: 2, anchor: FRI + 7 },
  { name: "Recycling", color: "#1E78FF", everyWeeks: 2, anchor: FRI },
  { name: "Garden", color: "#2DC83C", everyWeeks: 4, anchor: FRI },
];

test("alternating collections, bins on one day together, in date order", () => {
  const list = collectionsFrom(bins, D(12, 6), 5);
  assert.deepEqual(
    list.map((c) => [c.day - FRI, c.bins]),
    [
      [0, [1, 2]],
      [7, [0]],
      [14, [1]],
      [21, [0]],
      [28, [1, 2]],
    ],
  );
});

test("an anchor in the future still gives the pattern before it", () => {
  const future: Bin[] = [{ name: "Glass", color: "#B450FF", everyWeeks: 4, anchor: D(12, 31) + 56 }];
  const [c] = collectionsFrom(future, D(12, 6), 1);
  assert.equal(c.day, D(12, 31));
});

test("weekly bins come every week", () => {
  const weekly: Bin[] = [{ name: "Food", color: "#A0642D", everyWeeks: 1, anchor: D(12, 1) }];
  assert.deepEqual(
    collectionsFrom(weekly, D(12, 6), 3).map((c) => c.day),
    [D(12, 8), D(12, 15), D(12, 22)],
  );
});

test("a holiday move shifts only that collection and keeps the order", () => {
  const shifts = { [String(FRI + 14)]: 1 };
  const list = collectionsFrom(bins, D(12, 6), 4, shifts);
  assert.deepEqual(
    list.map((c) => [c.day - FRI, c.original - FRI]),
    [
      [0, 0],
      [7, 7],
      [15, 14],
      [21, 21],
    ],
  );
});

test("a move earlier is found from the day it lands on", () => {
  const shifts = { [String(FRI)]: -1 };
  const list = collectionsFrom(bins, FRI - 1, 1, shifts);
  assert.equal(list[0].day, FRI - 1);
  // Seen from the Friday itself, it has gone; the next one counts.
  assert.equal(collectionsFrom(bins, FRI, 1, shifts)[0].day, FRI + 7);
});

test("moves that land on another collection merge into one", () => {
  const shifts = { [String(FRI)]: 7 };
  const [c] = collectionsFrom(bins, D(12, 6), 1, shifts);
  assert.equal(c.day, FRI + 7);
  assert.deepEqual(c.bins, [0, 1, 2]);
});

test("phases through bin night", () => {
  const remind = 18 * 60;
  const at = (day: number, minute: number, out: number | null = null) => phaseAt(bins, { day, minute }, remind, out);
  const before = at(FRI - 3, 9 * 60);
  assert.equal(before.kind, "upcoming");
  assert.equal(before.kind === "upcoming" && before.days, 3);
  assert.equal(at(FRI - 1, remind - 1).kind, "upcoming");
  const night = at(FRI - 1, remind);
  assert.deepEqual(night.kind === "due" && [night.tonight, night.c.day], [true, FRI]);
  const morning = at(FRI, 7 * 60);
  assert.deepEqual(morning.kind === "due" && morning.tonight, false);
  assert.equal(at(FRI - 1, 20 * 60, FRI).kind, "out");
  assert.equal(at(FRI, 8 * 60, FRI).kind, "out");
  // An "out" for an older collection does not count.
  assert.equal(at(FRI - 1, 20 * 60, FRI - 14).kind, "due");
  // Noon on collection day: on to the next one.
  const after = at(FRI, MORNING_END);
  assert.deepEqual(after.kind === "upcoming" && [after.days, after.c.bins], [7, [0]]);
});

test("no bins, no collection", () => {
  assert.equal(currentCollection([], { day: FRI, minute: 0 }), null);
  assert.equal(phaseAt([], { day: FRI, minute: 0 }, 1080, null).kind, "none");
});

test("OK steps a move through 0, +1, +2, -1 and back", () => {
  assert.deepEqual([0, 1, 2, -1].map(nextShift), [1, 2, -1, 0]);
  let s = withShift({}, FRI, 1, FRI - 3);
  assert.deepEqual(s, { [String(FRI)]: 1 });
  s = withShift(s, FRI, 0, FRI - 3);
  assert.deepEqual(s, {});
  // Old moves are dropped when a new one is saved.
  s = withShift({ [String(FRI - 30)]: 1 }, FRI, 2, FRI - 3);
  assert.deepEqual(s, { [String(FRI)]: 2 });
});
