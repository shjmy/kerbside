import assert from "node:assert/strict";
import { test } from "node:test";
import { App, type Deps } from "../src/app/app.ts";
import { readConfig } from "../src/core/config.ts";
import { dayOf, utcOf } from "../src/core/days.ts";
import { inkWidth, type El } from "../src/views/el.ts";

const OFFSET = -300; // New York in winter
const FRI = dayOf(2026, 12, 11)!;

/** A fake bar: a clock that only moves when told, a screen that keeps what was sent. */
class Bar {
  t: number;
  timers: { at: number; fn: () => void; id: number }[] = [];
  nextId = 1;
  screen = new Map<string, Record<string, unknown>>();
  sounds: string[] = [];
  stored: string | null = null;
  exited = false;
  logs: string[] = [];

  constructor(t: number) {
    this.t = t;
  }

  deps(): Deps {
    return {
      timers: {
        now: () => this.t,
        after: (ms, fn) => {
          const id = this.nextId++;
          this.timers.push({ at: this.t + ms, fn, id });
          return id;
        },
        cancel: (h) => {
          this.timers = this.timers.filter((x) => x.id !== h);
        },
      },
      send: async (els) => {
        for (const json of els) {
          const el = JSON.parse(json) as Record<string, unknown>;
          if ((el.x as number) <= -100) this.screen.delete(el.id as string);
          else this.screen.set(el.id as string, el);
        }
      },
      play: async (path) => {
        this.sounds.push(path);
      },
      load: () => this.stored,
      store: (s) => {
        this.stored = s;
      },
      readOffset: async () => OFFSET,
      exit: () => {
        this.exited = true;
      },
      log: (s) => this.logs.push(s),
    };
  }

  /** Runs the timers due in the next `ms`, letting the draw promises settle in between. */
  async advance(ms: number): Promise<void> {
    const end = this.t + ms;
    for (;;) {
      await settle();
      this.timers.sort((a, b) => a.at - b.at);
      const next = this.timers[0];
      if (!next || next.at > end) break;
      this.timers.shift();
      this.t = Math.max(this.t, next.at);
      next.fn();
    }
    this.t = end;
    await settle();
  }

  text(id: string): string | undefined {
    return this.screen.get(id)?.text as string | undefined;
  }

  has(id: string): boolean {
    return this.screen.has(id);
  }
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

function realConfig() {
  return readConfig({ bin1_date: "2026-12-18", bin1_every: "2", bin2_date: "2026-12-11", bin2_every: "2", bin3_every: "off", bin4_every: "off" });
}

test("demo: calm, then bin night glows and chimes, START sends the bins out", async () => {
  const bar = new Bar(utcOf(FRI - 1, 9 * 60, OFFSET));
  const app = new App(bar.deps(), readConfig(null), OFFSET);
  app.boot();
  await bar.advance(0);
  assert.equal(bar.text("f.l1"), "Tomorrow");
  assert.equal(bar.has("f.glow"), false);
  assert.equal(bar.has("f.bin0") && bar.has("f.bin1"), true);
  await bar.advance(4000);
  assert.equal(bar.text("f.l1"), "Tonight");
  assert.equal(bar.has("f.glow"), true);
  assert.deepEqual(bar.sounds, ["sounds/chime.snd"]);
  app.handle("start");
  await bar.advance(2000);
  assert.equal(bar.text("f.l1"), "Out");
  assert.equal(bar.has("f.glow"), false);
  assert.equal(bar.has("f.bin0"), false);
  assert.equal(bar.has("f.tick"), true);
  assert.deepEqual(bar.sounds, ["sounds/chime.snd", "sounds/done.snd"]);
  assert.equal(bar.stored, null, "the demo saves nothing");
  // Hold OK: the next bin night, a week on, with rubbish alone.
  app.handle("okLong");
  await bar.advance(4000);
  assert.equal(bar.text("f.l1"), "Tonight");
  assert.equal(bar.has("f.bin0"), true);
  assert.equal(bar.has("f.bin1"), false);
  assert.match(bar.text("b.n0") ?? "", /^Rubbish$/);
  app.close();
});

test("real bins: chimes every 30 minutes until out, quiet after 22:00, the out mark survives a restart", async () => {
  const bar = new Bar(utcOf(FRI - 1, 17 * 60 + 59, OFFSET));
  const app = new App(bar.deps(), realConfig(), OFFSET);
  app.boot();
  await bar.advance(0);
  assert.equal(bar.text("f.l1"), "Tomorrow");
  assert.equal(bar.text("f.l2"), "OUT AT 18:00");
  await bar.advance(60 * 1000);
  assert.equal(bar.sounds.length, 1);
  await bar.advance(29 * 60 * 1000);
  assert.equal(bar.sounds.length, 1);
  await bar.advance(60 * 1000);
  assert.equal(bar.sounds.length, 2);
  // 18:00 to 22:00: 8 chimes in all, then none until 07:00.
  await bar.advance(4 * 60 * 60 * 1000);
  assert.equal(bar.sounds.length, 8);
  await bar.advance(8 * 60 * 60 * 1000); // 06:31 on the day
  assert.equal(bar.sounds.length, 8);
  assert.equal(bar.text("f.l1"), "Today");
  await bar.advance(30 * 60 * 1000);
  assert.equal(bar.sounds.length, 9);
  app.handle("start");
  await bar.advance(1000);
  assert.deepEqual(JSON.parse(bar.stored!), { o: FRI, s: {} });
  app.close();

  const again = new App(bar.deps(), realConfig(), OFFSET);
  again.boot();
  await bar.advance(0);
  assert.equal(bar.text("f.l1"), "Out");
  // Noon: on to next week's rubbish.
  await bar.advance(5 * 60 * 60 * 1000);
  assert.equal(bar.text("f.l1"), "Fri 18");
  assert.equal(bar.text("f.l2"), "IN 7 DAYS");
  again.close();
});

test("START on bin night and START again takes it back", async () => {
  const bar = new Bar(utcOf(FRI - 1, 19 * 60, OFFSET));
  const app = new App(bar.deps(), realConfig(), OFFSET);
  app.boot();
  app.handle("start");
  await bar.advance(2000);
  assert.equal(bar.text("f.l1"), "Out");
  app.handle("start");
  await bar.advance(200);
  assert.equal(bar.text("f.l1"), "Tonight");
  assert.equal(bar.text("f.l2"), "NOT OUT");
  assert.deepEqual(JSON.parse(bar.stored!), { o: null, s: {} });
  app.close();
});

test("the wheel looks ahead, OK moves a collection for a holiday, BACK returns and then exits", async () => {
  const bar = new Bar(utcOf(FRI - 3, 9 * 60, OFFSET));
  const app = new App(bar.deps(), realConfig(), OFFSET);
  app.boot();
  await bar.advance(0);
  assert.equal(bar.text("f.l1"), "Fri");
  assert.equal(bar.text("f.l2"), "IN 3 DAYS");
  app.handle("cw");
  app.handle("cw");
  await bar.advance(0);
  assert.equal(bar.text("f.l1"), "Fri 25");
  assert.equal(bar.text("f.l2"), "IN 17 DAYS");
  app.handle("ok");
  await bar.advance(0);
  assert.equal(bar.text("f.l1"), "Sat 26");
  assert.equal(bar.text("f.l2"), "MOVED +1D");
  assert.deepEqual(JSON.parse(bar.stored!).s, { [String(FRI + 14)]: 1 });
  assert.equal(bar.text("b.d2"), "Sat 26 Dec*");
  // The toast goes, and the moved line takes turns with the days.
  await bar.advance(5000);
  assert.match(bar.text("f.l2") ?? "", /^(IN 18 DAYS|MOVED \+1 DAY)$/);
  app.handle("back");
  await bar.advance(0);
  assert.equal(bar.text("f.l1"), "Fri");
  assert.equal(bar.exited, false);
  app.handle("back");
  assert.equal(bar.exited, true);
});

test("looking ahead times out back to now", async () => {
  const bar = new Bar(utcOf(FRI - 3, 9 * 60, OFFSET));
  const app = new App(bar.deps(), realConfig(), OFFSET);
  app.boot();
  app.handle("cw");
  await bar.advance(1000);
  assert.equal(bar.text("f.l1"), "Fri 18");
  await bar.advance(21000);
  assert.equal(bar.text("f.l1"), "Fri");
  app.close();
});

test("settings mistakes show on both screens", async () => {
  const bar = new Bar(utcOf(FRI, 9 * 60, OFFSET));
  const app = new App(bar.deps(), readConfig({ bin1_date: "12/11/2026" }), OFFSET);
  app.boot();
  await bar.advance(0);
  assert.equal(bar.text("f.l1"), "Set up");
  assert.equal(bar.text("b.status"), "Settings need a look");
  assert.equal(bar.text("b.n0"), "Bin 1: date is not YYYY-MM-DD");
  app.close();
});

test("everything drawn stays on its screen, and words fit", async () => {
  const fonts: Record<string, Parameters<typeof inkWidth>[1]> = {};
  const check = (bar: Bar) => {
    for (const el of bar.screen.values() as Iterable<El & Record<string, unknown>>) {
      const front = el.display === "front";
      const w = front ? 72 : 148;
      if (el.type === "text") {
        fonts[el.font] = el.font;
        assert.ok(el.x + inkWidth(el.text, el.font) <= w, `${el.id} "${el.text}" overflows`);
      }
      if (el.type === "rectangle") assert.ok(el.x + el.width <= (front ? 72 : 160), `${el.id} overflows`);
    }
  };
  for (const minute of [9 * 60, 18 * 60 + 1, 21 * 60]) {
    for (const cfg of [readConfig(null), realConfig()]) {
      const bar = new Bar(utcOf(FRI - 1, minute, OFFSET));
      const app = new App(bar.deps(), cfg, OFFSET);
      app.boot();
      for (let i = 0; i < 12; i++) {
        await bar.advance(700);
        check(bar);
        app.handle(i % 4 === 3 ? "ccw" : "cw");
      }
      app.close();
    }
  }
});
