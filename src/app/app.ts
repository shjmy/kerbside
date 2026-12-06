// Kerbside's state and behaviour. No device calls: the bar's clock, drawing, sounds and storage come
// in as dependencies, so tests run the whole app on a fake clock.

import { demoBins, type Config } from "../core/config.ts";
import { MIN_MS, localTime, utcOf, type LocalTime } from "../core/days.ts";
import {
  MORNING_END,
  collectionsFrom,
  nextShift,
  phaseAt,
  shiftOf,
  withShift,
  type Bin,
  type Collection,
  type Phase,
  type Shifts,
} from "../core/schedule.ts";
import { BACK_ROWS, backElements } from "../views/back.ts";
import { frontElements, frontMoving, type FrontModel } from "../views/front.ts";
import { Drawer, type Timers } from "./drawer.ts";

export type Action = "cw" | "ccw" | "ok" | "okLong" | "start" | "back";

export interface Deps {
  readonly timers: Timers;
  send(elementsJson: string[]): Promise<unknown>;
  play(path: string): Promise<unknown>;
  load(): string | null;
  store(text: string): void;
  readOffset(): Promise<number | null>;
  exit(): void;
  log(msg: string): void;
}

export const CHIME_EVERY_MS = 30 * MIN_MS;
/** No chimes from 22:00 to 07:00: the glow still shows. */
export const QUIET_FROM = 22 * 60;
export const QUIET_UNTIL = 7 * 60;
export const TOAST_MS = 2500;
export const AHEAD_IDLE_MS = 20000;
const AHEAD_MAX = 11;
const OFFSET_EVERY_MS = 60 * MIN_MS;
const FAST_FRAME_MS = 200;
const ROLL_FRAME_MS = 60;
const IDLE_FRAME_MS = 1000;

interface Saved {
  /** The collection day the bins were marked out for. */
  o: number | null;
  /** Holiday moves. */
  s: Record<string, number>;
}

export class App {
  private readonly deps: Deps;
  private readonly config: Config;
  private readonly drawer: Drawer;
  private readonly bins: readonly Bin[];
  private offset: number;
  /** Demo only: how far the app's clock runs ahead of the bar's. */
  private skew = 0;
  private outFor: number | null = null;
  private shifts: Shifts = {};
  private ahead = 0;
  private aheadUntil = 0;
  private rolledAt: number | null = null;
  private toast: { text: string; until: number } | null = null;
  private lastChime = -Infinity;
  private frameTimer: unknown = null;
  private offsetTimer: unknown = null;
  private closed = false;

  constructor(deps: Deps, config: Config, offsetMin: number) {
    this.deps = deps;
    this.config = config;
    this.offset = offsetMin;
    this.drawer = new Drawer({
      send: (els) => deps.send(els),
      timers: deps.timers,
      onError: (e) => deps.log(`kerbside: draw failed: ${String((e as { message?: unknown } | null)?.message ?? e)}`),
    });
    if (config.demo) {
      // The demo street: bin night starts a few seconds after launch, whatever the real time.
      const today = localTime(deps.timers.now(), offsetMin).day;
      this.bins = demoBins(today + 1);
      this.skew = utcOf(today, config.remindAt, offsetMin) - 3000 - deps.timers.now();
    } else {
      this.bins = config.bins;
      this.restore();
    }
  }

  // ---- time and state ----

  now(): number {
    return this.deps.timers.now() + this.skew;
  }

  local(): LocalTime {
    return localTime(this.now(), this.offset);
  }

  phase(): Phase {
    return phaseAt(this.bins, this.local(), this.config.remindAt, this.outFor, this.shifts);
  }

  /** The current collection and the ones after it. */
  upcoming(count: number): Collection[] {
    const t = this.local();
    const list = collectionsFrom(this.bins, t.day, count + 1, this.shifts);
    if (list.length > 0 && list[0].day === t.day && t.minute >= MORNING_END) list.shift();
    return list.slice(0, count);
  }

  /** The front's model, for the view and for tests. */
  frontModel(): FrontModel {
    const now = this.now();
    let ahead: FrontModel["ahead"] = null;
    if (this.ahead > 0) {
      const c = this.upcoming(this.ahead + 1)[this.ahead];
      if (c) ahead = { c, days: c.day - this.local().day, moved: c.day - c.original };
    }
    return {
      bins: this.bins,
      phase: this.phase(),
      ahead,
      remindAt: this.config.remindAt,
      demo: this.config.demo,
      setup: this.bins.length === 0 && this.config.problems.length > 0,
      rolledAt: this.rolledAt,
      toast: this.toast !== null && now < this.toast.until ? this.toast.text : null,
    };
  }

  // ---- lifecycle ----

  boot(): void {
    this.deps.log(`kerbside: ${this.config.demo ? "demo street" : `${this.bins.length} bins`}, UTC offset ${this.offset} min`);
    for (const p of this.config.problems) this.deps.log(`kerbside: settings: ${p}`);
    this.offsetTimer = this.deps.timers.after(OFFSET_EVERY_MS, () => this.refreshOffset());
    this.tick();
  }

  close(): void {
    this.closed = true;
    if (this.frameTimer !== null) this.deps.timers.cancel(this.frameTimer);
    if (this.offsetTimer !== null) this.deps.timers.cancel(this.offsetTimer);
    this.drawer.close();
  }

  private refreshOffset(): void {
    if (this.closed) return;
    void this.deps.readOffset().then((v) => {
      if (v !== null) this.offset = v;
    });
    this.offsetTimer = this.deps.timers.after(OFFSET_EVERY_MS, () => this.refreshOffset());
  }

  private tick(): void {
    if (this.closed) return;
    this.frameTimer = null;
    const real = this.deps.timers.now();
    if (this.ahead > 0 && real >= this.aheadUntil) this.ahead = 0;
    if (this.toast !== null && this.now() >= this.toast.until) this.toast = null;
    this.maybeChime();
    this.render();
    const m = this.frontModel();
    const now = this.now();
    const rolling = m.rolledAt !== null && now - m.rolledAt < 1000;
    const delay = rolling ? ROLL_FRAME_MS : frontMoving(m, now) ? FAST_FRAME_MS : IDLE_FRAME_MS;
    this.frameTimer = this.deps.timers.after(delay, () => this.tick());
  }

  private kick(): void {
    if (this.frameTimer !== null) this.deps.timers.cancel(this.frameTimer);
    this.tick();
  }

  private render(): void {
    const m = this.frontModel();
    const now = this.now();
    const list = this.upcoming(BACK_ROWS);
    const back = backElements({
      bins: this.bins,
      phase: m.phase,
      list,
      selected: this.ahead < BACK_ROWS ? this.ahead : -1,
      remindAt: this.config.remindAt,
      demo: this.config.demo,
      problems: this.config.problems,
    });
    this.drawer.show([...frontElements(m, now), ...back]);
  }

  // ---- sound ----

  /** Whether the chime may sound at this local minute. */
  static chimeHours(minute: number): boolean {
    return minute >= QUIET_UNTIL && minute < QUIET_FROM;
  }

  private maybeChime(): void {
    if (!this.config.sound || this.phase().kind !== "due") return;
    const now = this.now();
    if (now - this.lastChime < CHIME_EVERY_MS) return;
    if (!App.chimeHours(this.local().minute)) return;
    this.lastChime = now;
    this.sound("sounds/chime.snd");
  }

  private sound(path: string): void {
    if (!this.config.sound) return;
    this.deps.play(path).catch((e: unknown) => this.deps.log(`kerbside: sound failed: ${String((e as { message?: unknown } | null)?.message ?? e)}`));
  }

  // ---- input ----

  handle(a: Action): void {
    if (this.closed) return;
    switch (a) {
      case "cw":
      case "ccw": {
        const max = Math.min(AHEAD_MAX, this.upcoming(AHEAD_MAX + 1).length - 1);
        this.ahead = Math.max(0, Math.min(max, this.ahead + (a === "cw" ? 1 : -1)));
        this.aheadUntil = this.deps.timers.now() + AHEAD_IDLE_MS;
        break;
      }
      case "ok":
        this.moveShown();
        break;
      case "okLong":
        if (this.config.demo) this.demoNextNight();
        break;
      case "start":
        this.startPressed();
        break;
      case "back":
        if (this.ahead > 0) this.ahead = 0;
        else {
          this.close();
          this.deps.exit();
          return;
        }
        break;
    }
    this.kick();
  }

  private say(text: string): void {
    this.toast = { text, until: this.now() + TOAST_MS };
  }

  private startPressed(): void {
    const p = this.phase();
    if (p.kind === "due") {
      this.outFor = p.c.day;
      this.rolledAt = this.now();
      this.ahead = 0;
      this.sound("sounds/done.snd");
      this.save();
    } else if (p.kind === "out") {
      this.outFor = null;
      this.rolledAt = null;
      this.say("NOT OUT");
      this.save();
    } else if (p.kind === "upcoming") {
      this.say("NOT YET");
    }
  }

  /** OK: the collection on show moves by a day (0, +1, +2, -1 in turn), for holiday weeks. */
  private moveShown(): void {
    const list = this.upcoming(this.ahead + 1);
    const c = list[this.ahead];
    if (!c) return;
    const delta = nextShift(shiftOf(this.shifts, c.original));
    this.shifts = withShift(this.shifts, c.original, delta, this.local().day);
    const n = Math.abs(delta);
    this.say(delta === 0 ? "NOT MOVED" : `MOVED ${delta > 0 ? "+" : "-"}${n}D`);
    // Keep the same collection picked after it moves.
    const again = this.upcoming(AHEAD_MAX + 1).findIndex((x) => x.original === c.original);
    if (again >= 0) this.ahead = again;
    this.aheadUntil = this.deps.timers.now() + AHEAD_IDLE_MS;
    this.save();
  }

  /** Demo: jump to a few seconds before the next bin night. */
  private demoNextNight(): void {
    const list = this.upcoming(2);
    const next = this.phase().kind === "upcoming" ? list[0] : list[1];
    if (!next) return;
    this.skew += utcOf(next.day - 1, this.config.remindAt, this.offset) - 3000 - this.now();
    this.outFor = null;
    this.rolledAt = null;
    this.ahead = 0;
    this.lastChime = -Infinity;
  }

  // ---- storage ----

  private restore(): void {
    const text = this.deps.load();
    if (!text) return;
    try {
      const s = JSON.parse(text) as Partial<Saved>;
      this.outFor = typeof s.o === "number" ? s.o : null;
      this.shifts = s.s && typeof s.s === "object" ? s.s : {};
    } catch {
      this.deps.log("kerbside: saved state unreadable, starting fresh");
    }
  }

  private save(): void {
    if (this.config.demo) return;
    const s: Saved = { o: this.outFor, s: { ...this.shifts } };
    try {
      this.deps.store(JSON.stringify(s));
    } catch (e) {
      this.deps.log(`kerbside: save failed: ${String(e)}`);
    }
  }
}
