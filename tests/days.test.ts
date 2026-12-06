import assert from "node:assert/strict";
import { test } from "node:test";
import { clockLabel, dateLabel, dayOf, localTime, parseClock, parseDate, parseOffset, utcOf, weekday } from "../src/core/days.ts";

test("day numbers match the calendar", () => {
  assert.equal(dayOf(1970, 1, 1), null); // before 2000: refused
  assert.equal(dayOf(2026, 12, 11), Date.UTC(2026, 11, 11) / 86400000);
  assert.equal(weekday(dayOf(2026, 12, 11)!), 5); // a Friday
  assert.equal(dateLabel(dayOf(2026, 12, 11)!), "Fri 11 Dec");
  assert.equal(dayOf(2026, 2, 30), null);
  assert.equal(dayOf(2028, 2, 29), Date.UTC(2028, 1, 29) / 86400000);
});

test("dates as typed in the settings", () => {
  assert.equal(parseDate("2026-12-11"), dayOf(2026, 12, 11));
  assert.equal(parseDate(" 2026/12/1 "), dayOf(2026, 12, 1));
  assert.equal(parseDate("2026.01.05"), dayOf(2026, 1, 5));
  assert.equal(parseDate(""), "empty");
  assert.equal(parseDate("   "), "empty");
  assert.equal(parseDate("11/12/2026"), "bad");
  assert.equal(parseDate("2026-13-01"), "bad");
  assert.equal(parseDate("next thursday"), "bad");
});

test("local time follows the offset, across midnight", () => {
  const utc = Date.UTC(2026, 11, 6, 23, 30);
  assert.deepEqual(localTime(utc, 0), { day: dayOf(2026, 12, 6), minute: 23 * 60 + 30 });
  assert.deepEqual(localTime(utc, 60), { day: dayOf(2026, 12, 7), minute: 30 });
  assert.deepEqual(localTime(utc, -300), { day: dayOf(2026, 12, 6), minute: 18 * 60 + 30 });
  assert.equal(utcOf(dayOf(2026, 12, 6)!, 18 * 60 + 30, -300), utc);
});

test("offsets, clocks and labels", () => {
  assert.equal(parseOffset("2026-12-06T16:10:00-05:00"), -300);
  assert.equal(parseOffset("2026-12-06T21:10:00Z"), 0);
  assert.equal(parseOffset("2026-12-06T21:10:00+0530"), 330);
  assert.equal(parseOffset("2026-12-06T21:10:00"), null);
  assert.equal(parseClock("18:00"), 1080);
  assert.equal(parseClock("7:05"), 425);
  assert.equal(parseClock("24:00"), null);
  assert.equal(parseClock(undefined), null);
  assert.equal(clockLabel(425), "07:05");
});
