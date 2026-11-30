import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  CLOCK_MODES, DEFAULT_MODE, DEFAULT_STATE, USER_ROLES, normalizeState, clampPosition, defaultPosition, phaseOfDay,
  dayPercent, skyStops, mayControl, leadCalendar, takeOverSmallTime
} from "../scripts/calendar/neon-clock-data.js";
import { SMALLTIME_DEFAULTS } from "../scripts/calendar/clock-time.js";

const SUN = SMALLTIME_DEFAULTS;

test("the mode setting: replace SmallTime's window by default", () => {
  assert.deepEqual(CLOCK_MODES, ["replace", "both", "off"]);
  assert.equal(DEFAULT_MODE, "replace");
});

test("a remembered state is cleaned up", () => {
  assert.deepEqual(normalizeState(undefined), DEFAULT_STATE);
  assert.deepEqual(normalizeState({ open: false, collapsed: 1, left: "120.4", top: 300 }), { open: false, collapsed: true, left: 120, top: 300 });
  assert.deepEqual(normalizeState({ left: null, top: "x" }), { open: true, collapsed: false, left: null, top: null }, "unset or broken positions fall back");
});

test("the clock stays on screen", () => {
  const size = { width: 252, height: 140 };
  const viewport = { vw: 1920, vh: 1080 };
  assert.deepEqual(clampPosition({ left: 100, top: 200 }, size, viewport), { left: 100, top: 200 });
  assert.deepEqual(clampPosition({ left: -50, top: -10 }, size, viewport), { left: 8, top: 8 });
  assert.deepEqual(clampPosition({ left: 5000, top: 5000 }, size, viewport), { left: 1920 - 252 - 8, top: 1080 - 140 - 8 });
  assert.deepEqual(clampPosition({ left: 400, top: 400 }, size, { vw: 200, vh: 100 }), { left: 8, top: 8 }, "a tiny window pins it to the corner");
});

test("first placed just above the player list, like SmallTime", () => {
  const size = { width: 252, height: 140 };
  const viewport = { vw: 1920, vh: 1080 };
  assert.deepEqual(defaultPosition({ left: 15, top: 900, height: 120 }, size, viewport), { left: 15, top: 900 - 140 - 8 });
  assert.deepEqual(defaultPosition(null, size, viewport), { left: 16, top: 1080 - 140 - 90 }, "no player list: bottom left");
  assert.deepEqual(defaultPosition({ left: 15, top: 0, height: 0 }, size, viewport), { left: 16, top: 850 }, "a hidden player list doesn't count");
});

test("the part of the day follows SmallTime's sunrise and sunset", () => {
  assert.equal(phaseOfDay(0, SUN), "night");
  assert.equal(phaseOfDay(SUN.sunriseStart, SUN), "dawn");
  assert.equal(phaseOfDay(SUN.sunriseEnd - 1, SUN), "dawn");
  assert.equal(phaseOfDay(SUN.sunriseEnd, SUN), "day");
  assert.equal(phaseOfDay(12 * 60, SUN), "day");
  assert.equal(phaseOfDay(SUN.sunsetStart, SUN), "dusk");
  assert.equal(phaseOfDay(SUN.sunsetEnd, SUN), "night");
  assert.equal(phaseOfDay(1439, SUN), "night");
});

test("the marker's place on the sky bar", () => {
  assert.equal(dayPercent(0), 0);
  assert.equal(dayPercent(720), 50);
  assert.equal(dayPercent(1440), 100);
  assert.equal(dayPercent(-5), 0);
  assert.equal(dayPercent(390), 27.1);
  assert.equal(skyStops(SUN), "--rise-a:12.5%;--rise-b:29.2%;--set-a:72.9%;--set-b:91.7%");
});

test("who may move the time: as SmallTime has it", () => {
  const { PLAYER, TRUSTED, ASSISTANT, GAMEMASTER } = USER_ROLES;
  assert.equal(mayControl(GAMEMASTER), true);
  assert.equal(mayControl(ASSISTANT), true);
  assert.equal(mayControl(PLAYER, { smallTime: true, allowTrusted: true }), false);
  assert.equal(mayControl(TRUSTED, { smallTime: true, allowTrusted: false }), false);
  assert.equal(mayControl(TRUSTED, { smallTime: true, allowTrusted: true }), true, "SmallTime's Allow Trusted Player Control");
  assert.equal(mayControl(TRUSTED, { smallTime: false, allowTrusted: true }), false, "without SmallTime there's no such setting");
});

test("the date shown: the user's own calendar if it moves with the clock, else the first that does", () => {
  const a = { id: "a" };
  const b = { id: "b" };
  assert.equal(leadCalendar([], "a"), null);
  assert.equal(leadCalendar([a, b], "b"), b);
  assert.equal(leadCalendar([a, b], "zzz"), a, "their calendar doesn't follow the clock");
  assert.equal(leadCalendar([a, b]), a);
});

/** SmallTime 1.24's window toggle, enough of it to see what reaches it. */
function fakeSmallTime() {
  const calls = [];
  return {
    calls,
    app: class SmallTimeApp {
      static async toggleAppVis(mode) {
        calls.push(mode);
        return `smalltime:${mode}`;
      }
    }
  };
}

test("replacing SmallTime's window: its button and hotkey toggle the Neon Clock, and its window never opens", async () => {
  const { app, calls } = fakeSmallTime();
  let toggled = 0;
  let replacing = true;
  const original = takeOverSmallTime(app, { replacing: () => replacing, toggle: () => ++toggled });
  assert.equal(typeof original, "function");

  assert.equal(await app.toggleAppVis("toggle"), 1, "SmallTime's toggle shows or hides the Neon Clock");
  assert.equal(await app.toggleAppVis("initial"), undefined, "its own load doesn't open its window");
  assert.deepEqual(calls, []);
  assert.equal(toggled, 1);

  replacing = false;
  assert.equal(await app.toggleAppVis("toggle"), "smalltime:toggle", "alongside or off: SmallTime as before");
  assert.equal(await app.toggleAppVis("initial"), "smalltime:initial");
  assert.deepEqual(calls, ["toggle", "initial"]);

  // Neon Hub can still open SmallTime's window itself (switching back from "replace").
  replacing = true;
  assert.equal(await original.call(app, "initial"), "smalltime:initial");
});

test("taking over twice keeps SmallTime's own method; no SmallTime, nothing to take over", async () => {
  const { app, calls } = fakeSmallTime();
  const first = takeOverSmallTime(app, { replacing: () => false, toggle: () => null });
  const second = takeOverSmallTime(app, { replacing: () => true, toggle: () => "neon" });
  assert.equal(first, second);
  await app.toggleAppVis("toggle");
  assert.deepEqual(calls, ["toggle"], "the first takeover stays in charge, not wrapped twice");
  assert.equal(takeOverSmallTime(undefined, { replacing: () => true, toggle: () => null }), null);
  assert.equal(takeOverSmallTime({}, { replacing: () => true, toggle: () => null }), null);
});

test("the clock's template only uses its own data-clock actions, all handled", async () => {
  const hbs = await readFile(new URL("../templates/calendar/neon-clock.hbs", import.meta.url), "utf8");
  const js = await readFile(new URL("../scripts/calendar/neon-clock.js", import.meta.url), "utf8");
  const actions = new Set([...hbs.matchAll(/data-clock="([a-z]+)"/g)].map((m) => m[1]));
  assert.deepEqual([...actions].sort(), ["calendar", "close", "collapse", "expand", "skip", "step"]);
  for (const a of actions) assert.match(js, new RegExp(`case "${a}":`), `${a} has a handler`);
  assert.doesNotMatch(hbs, /data-action=/, "not an ApplicationV2 window: no data-action");
});
