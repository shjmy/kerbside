// Kerbside: which bin goes out tonight. The evening before collection the bar glows in that bin's
// colour until you press START to say the bins are out.
// Entry point: reads the settings and the clock offset, then wires the device to the app.

import { apiVersion, draw, play, readSettings, readUtcOffsetMinutes } from "./api.ts";
import manifest from "./appmeta/manifest.json";
import { App, type Action } from "./app/app.ts";
import type { Timers } from "./app/drawer.ts";
import { readConfig } from "./core/config.ts";

const APP = manifest.id;
const STORE_KEY = "kerbside";

const timers: Timers = {
  now: () => Date.now(),
  after: (ms, fn) => setTimeout(fn, ms),
  cancel: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

function action(e: BusyInputEvent): Action | null {
  if (e.key === "encoder") return e.action === "clockwise" ? "cw" : "ccw";
  if (e.key === "ok" && e.action === "long") return "okLong";
  if (e.action !== "short") return null;
  if (e.key === "ok") return "ok";
  if (e.key === "start") return "start";
  return "back";
}

async function boot(): Promise<void> {
  await apiVersion();
  const [values, offset] = await Promise.all([readSettings(APP), readUtcOffsetMinutes()]);
  const config = readConfig(values);
  let unbind: BusyUnbind | null = null;
  const app = new App(
    {
      timers,
      send: (els) => draw(APP, els),
      play: (path) => play(APP, path),
      load: () => localStorage.getItem(STORE_KEY),
      store: (text) => localStorage.setItem(STORE_KEY, text),
      readOffset: readUtcOffsetMinutes,
      // The listener is the last handle: release it after this callback returns.
      exit: () => setTimeout(() => unbind?.(), 0),
      log: (s) => console.log(s),
    },
    config,
    offset ?? 0,
  );
  if (offset === null) console.error("kerbside: the bar did not give its UTC offset, using UTC");
  unbind = listen("input", (event) => {
    try {
      const a = action(event);
      if (a) app.handle(a);
    } catch (e) {
      console.error(`kerbside: input failed: ${String(e)}`);
    }
  });
  app.boot();
}

function main(): void {
  void boot().catch((e: unknown) => console.error(`kerbside: start failed: ${String(e)}`));
}

main();
