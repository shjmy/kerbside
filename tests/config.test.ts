import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DEFAULT_BINS, DEFAULT_REMIND, demoBins, readConfig } from "../src/core/config.ts";
import { dayOf } from "../src/core/days.ts";
import { collectionsFrom } from "../src/core/schedule.ts";

const settings = JSON.parse(readFileSync(new URL("../src/appmeta/settings.json", import.meta.url), "utf8")) as {
  fields: Record<string, { default: unknown }>;
};

function defaults(): Record<string, unknown> {
  const v: Record<string, unknown> = {};
  for (const [k, f] of Object.entries(settings.fields)) v[k] = f.default;
  return v;
}

test("a fresh install is the demo street", () => {
  const c = readConfig(defaults());
  assert.equal(c.demo, true);
  assert.equal(c.bins.length, 0);
  assert.equal(c.remindAt, DEFAULT_REMIND);
  assert.equal(c.sound, true);
  assert.deepEqual(c.problems, []);
  assert.equal(readConfig(null).demo, true);
});

test("the settings file and the code agree on the defaults", () => {
  const v = defaults();
  DEFAULT_BINS.forEach((b, i) => {
    assert.equal(v[`bin${i + 1}_name`], b.name);
    assert.equal(v[`bin${i + 1}_color`], b.color);
    assert.equal(v[`bin${i + 1}_every`], b.every === 0 ? "off" : String(b.every));
  });
});

test("a bin with a date is used, with its name, colour and repeat", () => {
  const c = readConfig({ ...defaults(), bin2_date: "2026-12-11", bin2_name: " Blue bin ", bin2_color: "#0000ff", bin2_every: "1" });
  assert.equal(c.demo, false);
  assert.deepEqual(c.bins, [{ name: "Blue bin", color: "#0000FF", everyWeeks: 1, anchor: dayOf(2026, 12, 11) }]);
});

test("a bin set to not used is skipped even with a date", () => {
  const c = readConfig({ ...defaults(), bin4_date: "2026-12-11" });
  assert.equal(c.bins.length, 0);
  assert.equal(c.demo, true);
});

test("mistakes are reported and stop the demo", () => {
  const c = readConfig({ ...defaults(), bin1_date: "11/12/2026", remind_at: "6pm" });
  assert.deepEqual(c.problems, ["Bin 1: date is not YYYY-MM-DD", "Reminder time is not HH:MM"]);
  assert.equal(c.demo, false);
  assert.equal(c.remindAt, DEFAULT_REMIND);
});

test("an empty name falls back to the slot's default name", () => {
  const c = readConfig({ ...defaults(), bin1_date: "2026-12-11", bin1_name: "  " });
  assert.equal(c.bins[0].name, "Rubbish");
});

test("the demo street has a two-bin night tomorrow and rubbish the week after", () => {
  const tomorrow = dayOf(2026, 12, 7)!;
  const list = collectionsFrom(demoBins(tomorrow), tomorrow - 1, 3);
  assert.deepEqual(
    list.map((c) => [c.day - tomorrow, c.bins]),
    [
      [0, [1, 2]],
      [7, [0]],
      [14, [1]],
    ],
  );
});
