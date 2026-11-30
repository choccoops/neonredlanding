/**
 * The Neon Clock's rules, as plain functions (no Foundry), so they can be tested: where it sits, what part of the
 * day it is, who may move the time, which calendar's date it shows, and how it takes over SmallTime's window.
 */
import { DAY_MINUTES } from "./clock-time.js";

/** World setting: "replace" (the Neon Clock, SmallTime's window hidden), "both", or "off" (SmallTime only). */
export const CLOCK_MODES = ["replace", "both", "off"];
export const DEFAULT_MODE = "replace";

/** What each user's clock remembers (client setting): shown or closed, folded to its bar, and where it was left. */
export const DEFAULT_STATE = { open: true, collapsed: false, left: null, top: null };

/** Foundry's user roles (CONST.USER_ROLES). */
export const USER_ROLES = { PLAYER: 1, TRUSTED: 2, ASSISTANT: 3, GAMEMASTER: 4 };

/** A remembered state, with anything missing or broken put back to the default. */
export function normalizeState(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.round(Number(v)) : null);
  return { open: s.open !== false, collapsed: !!s.collapsed, left: num(s.left), top: num(s.top) };
}

/** Keep a box of `size` inside the viewport, `margin` px from every edge. */
export function clampPosition({ left, top }, { width, height }, { vw, vh }, margin = 8) {
  const maxLeft = Math.max(margin, vw - width - margin);
  const maxTop = Math.max(margin, vh - height - margin);
  return {
    left: Math.round(Math.min(maxLeft, Math.max(margin, Number(left) || 0))),
    top: Math.round(Math.min(maxTop, Math.max(margin, Number(top) || 0)))
  };
}

/**
 * Where the clock goes before anyone has moved it: just above the player list (where SmallTime sits), or the bottom
 * left corner when there's no player list to go by.
 */
export function defaultPosition(players, { width, height }, viewport, gap = 8) {
  const at = players && players.height > 0 ? { left: players.left, top: players.top - height - gap } : { left: 16, top: viewport.vh - height - 90 };
  return clampPosition(at, { width, height }, viewport);
}

/** The part of the day, by SmallTime's sunrise and sunset (minutes after midnight). */
export function phaseOfDay(minutes, { sunriseStart, sunriseEnd, sunsetStart, sunsetEnd }) {
  if (minutes >= sunriseStart && minutes < sunriseEnd) return "dawn";
  if (minutes >= sunriseEnd && minutes < sunsetStart) return "day";
  if (minutes >= sunsetStart && minutes < sunsetEnd) return "dusk";
  return "night";
}

/** A time of day as a percentage along the day, for the marker on the sky bar. */
export function dayPercent(minutes) {
  const m = Math.min(DAY_MINUTES, Math.max(0, Number(minutes) || 0));
  return Math.round((m / DAY_MINUTES) * 1000) / 10;
}

/** The sky bar's gradient stops: night, dawn, day, dusk, night, from SmallTime's sunrise and sunset. */
export function skyStops({ sunriseStart, sunriseEnd, sunsetStart, sunsetEnd }) {
  const pct = (m) => `${dayPercent(m)}%`;
  return `--rise-a:${pct(sunriseStart)};--rise-b:${pct(sunriseEnd)};--set-a:${pct(sunsetStart)};--set-b:${pct(sunsetEnd)}`;
}

/**
 * May this user move the world clock? As SmallTime has it: the GM and Assistant GMs, and Trusted Players when
 * SmallTime's "Allow Trusted Player Control" is on. Without SmallTime, only the GM and Assistants.
 */
export function mayControl(role, { smallTime = false, allowTrusted = false } = {}) {
  if (role >= USER_ROLES.ASSISTANT) return true;
  return role === USER_ROLES.TRUSTED && smallTime && allowTrusted;
}

/**
 * Which calendar's date the clock shows: of the calendars that move with the clock and this user can see, the one
 * their character lives by, else the first. Null when none follows the clock.
 */
export function leadCalendar(followers, preferredId = null) {
  if (!followers?.length) return null;
  return followers.find((c) => c.id === preferredId) ?? followers[0];
}

/**
 * Put the Neon Clock in front of SmallTime's window. SmallTime opens, closes and toggles its window through one
 * static method (its scene-control button, its Shift+S hotkey and its own load all go through it). While `replacing()`
 * is true a toggle shows or hides the Neon Clock instead and nothing else opens SmallTime's window; otherwise
 * SmallTime does what it always did. Returns SmallTime's own method (to call it directly), or null without SmallTime.
 */
export function takeOverSmallTime(SmallTimeApp, { replacing, toggle }) {
  if (!SmallTimeApp || typeof SmallTimeApp.toggleAppVis !== "function") return null;
  if (SmallTimeApp.__neonHubOriginal) return SmallTimeApp.__neonHubOriginal;
  const original = SmallTimeApp.toggleAppVis;
  Object.defineProperty(SmallTimeApp, "__neonHubOriginal", { value: original, configurable: true });
  SmallTimeApp.toggleAppVis = async function (mode) {
    if (replacing()) {
      if (mode === "toggle") return toggle();
      return undefined;
    }
    return original.call(this, mode);
  };
  return original;
}
