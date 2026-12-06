// The BUSY Bar HTTP calls the app makes, with plain fetch.
//
// busy-lib's BusyBar client parses every endpoint of the API into the app's heap (about 27 KiB of
// script) and wraps each request in extra objects. The app needs a handful of calls, so it makes them itself.

import { parseOffset } from "./core/days.ts";

const BASE = `http://${__BUSY_ADDR__}/api`;

let semver: string | null = null;

function headers(): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": "application/json" };
  if (semver) h["X-API-Sem-Ver"] = semver;
  return h;
}

function why(e: unknown): string {
  return String((e as { message?: unknown } | null)?.message ?? e);
}

async function getJson(path: string): Promise<unknown> {
  const res = await fetch(`${BASE}${path}`, { headers: headers() });
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  return res.json();
}

/** Learns the API version once and sends it with every later request. */
export async function apiVersion(): Promise<void> {
  try {
    const v = (await getJson("/version")) as { api_semver?: unknown };
    if (typeof v.api_semver === "string") semver = v.api_semver;
  } catch (e) {
    console.error(`kerbside: version: ${why(e)}`);
  }
}

/** The app's settings (saved values or defaults), or null when the bar does not answer. */
export async function readSettings(appId: string): Promise<Record<string, unknown> | null> {
  try {
    const answer = (await getJson(`/apps/settings?app_id=${encodeURIComponent(appId)}`)) as { values?: unknown } | null;
    const values = answer?.values;
    return values !== null && typeof values === "object" ? (values as Record<string, unknown>) : null;
  } catch (e) {
    console.error(`kerbside: settings: ${why(e)}`);
    return null;
  }
}

/** The bar's current offset from UTC in minutes (from its clock's ISO time, which follows daylight saving), or null. */
export async function readUtcOffsetMinutes(): Promise<number | null> {
  try {
    const t = (await getJson("/time")) as { timestamp?: unknown };
    return typeof t.timestamp === "string" ? parseOffset(t.timestamp) : null;
  } catch (e) {
    console.error(`kerbside: time: ${why(e)}`);
    return null;
  }
}

/** POST /api/display/draw with elements given as their JSON. */
export async function draw(appId: string, elementsJson: string[]): Promise<void> {
  const body = `{"application_name":${JSON.stringify(appId)},"priority":50,"elements":[${elementsJson.join(",")}]}`;
  const res = await fetch(`${BASE}/display/draw`, { method: "POST", headers: headers(), body });
  if (!res.ok) {
    let text = "";
    try {
      text = await res.text();
    } catch {
      // The status is enough.
    }
    throw new Error(`HTTP ${res.status} ${text.slice(0, 120)}`);
  }
}

/** POST /api/audio/play: one of the app's own sounds by its path in the package ("sounds/chime.snd"). */
export async function play(appId: string, path: string): Promise<void> {
  const body = JSON.stringify({ application_name: appId, path });
  const res = await fetch(`${BASE}/audio/play`, { method: "POST", headers: headers(), body });
  if (!res.ok) throw new Error(`HTTP ${res.status} on audio/play`);
}
