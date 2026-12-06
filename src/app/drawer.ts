// Sends scenes to the bar (from our sibling app Little Sky). No device import: the send function is
// injected.
//
// - A scene is a list of elements by id. Only elements whose JSON changed since they were sent go
//   in the next request; an element that leaves the scene is moved off-screen with a tiny stub.
// - One request in flight. A scene set while one is in flight replaces the wanted scene, and the
//   difference is taken when the next request goes out ("latest wins", never a queue).
// - After an error the next request redraws everything, after a short back-off.
// - Views hand over the same element object while it has not changed; it is then not serialised
//   again (the bar's engine needs about half a millisecond per element).
// - The round trip of every request is kept, so the app can pace its frames to the bar's speed.

import type { El } from "../views/el.ts";

export interface Timers {
  now(): number;
  after(ms: number, fn: () => void): unknown;
  cancel(handle: unknown): void;
}

export interface DrawerOptions {
  send(elementsJson: string[]): Promise<unknown>;
  timers: Timers;
  /** Called when a request has come back and nothing else is waiting. */
  onIdle?(): void;
  onError?(e: unknown): void;
}

const HIDE_X = -200;
const HIDDEN = "-";
const RTT_KEEP = 8;

function stub(el: El): string {
  const base = { id: el.id, x: HIDE_X, y: 0, z_index: 0, display: el.display ?? "front" };
  switch (el.type) {
    case "rectangle":
      return JSON.stringify({ ...base, type: "rectangle", width: 1, height: 1, fill: "none", border_width: 0 });
    case "text":
      return JSON.stringify({ ...base, type: "text", text: " ", font: "tiny" });
    case "xpmbitmap":
      return JSON.stringify({ ...base, type: "xpmbitmap", data: "! XPM2\n1 1 1 1\n. c None\n." });
  }
}

export class Drawer {
  private readonly opts: DrawerOptions;
  private wanted = new Map<string, string>();
  /** The element object last given for each id: the same object again is not serialised again. */
  private objs = new Map<string, El>();
  private stubs = new Map<string, string>();
  private sent = new Map<string, string>();
  private inFlight = false;
  private dirty = false;
  private retry: unknown = null;
  private backoff = 0;
  private closed = false;
  private rtts: number[] = [];

  constructor(opts: DrawerOptions) {
    this.opts = opts;
  }

  /** Nothing in flight and nothing waiting. */
  get idle(): boolean {
    return !this.inFlight && !this.dirty && this.retry === null;
  }

  /** Median round trip of the last few requests (ms), 0 before the first. */
  get rtt(): number {
    if (this.rtts.length === 0) return 0;
    const s = this.rtts.slice().sort((a, b) => a - b);
    return s[s.length >> 1];
  }

  /** Replaces the whole scene (both displays) and sends the difference. */
  show(elements: readonly El[]): void {
    const m = new Map<string, string>();
    for (const el of elements) {
      const prev = this.wanted.get(el.id);
      const json = prev !== undefined && this.objs.get(el.id) === el ? prev : JSON.stringify(el);
      this.objs.set(el.id, el);
      m.set(el.id, json);
      if (!this.stubs.has(el.id)) this.stubs.set(el.id, stub(el));
    }
    this.wanted = m;
    this.flush();
  }

  /** Forgets what the screen shows; the next request redraws everything. */
  invalidate(): void {
    this.sent.clear();
    this.flush();
  }

  close(): void {
    this.closed = true;
    if (this.retry !== null) this.opts.timers.cancel(this.retry);
    this.retry = null;
  }

  private diff(): string[] {
    const out: string[] = [];
    this.wanted.forEach((json, id) => {
      if (this.sent.get(id) !== json) {
        out.push(json);
        this.sent.set(id, json);
      }
    });
    this.stubs.forEach((s, id) => {
      if (this.wanted.has(id) || this.sent.get(id) === HIDDEN || !this.sent.has(id)) return;
      out.push(s);
      this.sent.set(id, HIDDEN);
    });
    return out;
  }

  private flush(): void {
    if (this.closed) return;
    if (this.inFlight || this.retry !== null) {
      this.dirty = true;
      return;
    }
    this.dirty = false;
    const els = this.diff();
    if (els.length === 0) {
      this.opts.onIdle?.();
      return;
    }
    const t0 = this.opts.timers.now();
    this.inFlight = true;
    this.opts
      .send(els)
      .then(() => {
        this.rtts.push(this.opts.timers.now() - t0);
        if (this.rtts.length > RTT_KEEP) this.rtts.shift();
        this.backoff = 0;
        this.inFlight = false;
        this.flush();
      })
      .catch((e: unknown) => {
        this.inFlight = false;
        this.sent.clear();
        this.opts.onError?.(e);
        if (this.closed) return;
        this.backoff = this.backoff === 0 ? 250 : Math.min(4000, this.backoff * 2);
        this.dirty = true;
        this.retry = this.opts.timers.after(this.backoff, () => {
          this.retry = null;
          this.flush();
        });
      });
  }
}
