import { moonDays } from "../calendar/moon.js";

/**
 * Animated screens: the plain data behind them. Nothing here touches Foundry or PIXI.
 *
 * A screen is an ordinary Scene with a painted background. Its motion comes from effect tiles:
 * tiles carrying flags.cpr-neon-hub.fx = { type, ...options }, which the module paints live on each
 * player's own screen (see screens.js). A tile is the effect's frame: move it, resize it, hide it,
 * fade it with the tile's own opacity, or delete it.
 *
 *   flags.cpr-neon-hub.screen  on the Scene: { kind: "title" | "living", calendar, start, startMode }
 *     calendar   the calendar whose date the Moon follows ("" = the one each player lives by)
 *     start      uuid of the scene the Start button opens; startMode "view" | "everyone" | "activate"
 *   flags.cpr-neon-hub.fx      on a Tile: an effect, below
 *   flags.cpr-neon-hub.start   on a Tile: true on the Start button
 */
export const SCREEN_FLAG = "screen";
export const FX_FLAG = "fx";
export const START_FLAG = "start";
export const SCREEN_KINDS = ["title", "living"];
export const START_MODES = ["view", "everyone", "activate"];

/** Largest side of the texture an effect is painted into, whatever the tile's size. */
export const FX_MAX_SIDE = 2048;

const COLOR = "color";
const NUMBER = "number";
const TEXT = "text";

/**
 * Every effect: how often it's repainted and the options it takes ([kind, default, min, max]).
 * fps 0 means it only repaints when something changes.
 */
export const FX_TYPES = {
  /** The Moon, in the phase of the screen's calendar. The tile is its frame; the disc fills 60% of it. */
  moon: { fps: 12, options: { glow: [NUMBER, 1, 0, 2], clouds: [NUMBER, 1, 0, 3], tint: [COLOR, 0xf4f1e6] } },
  /** Falling rain. angle in degrees from vertical (positive leans right). */
  rain: { fps: 30, options: { density: [NUMBER, 1, 0.1, 4], angle: [NUMBER, 12, -45, 45], speed: [NUMBER, 1, 0.2, 3], color: [COLOR, 0xbfd4ff], alpha: [NUMBER, 0.55, 0, 1] } },
  /** Slow drifting fog. */
  haze: { fps: 15, options: { color: [COLOR, 0x7a5cff], alpha: [NUMBER, 0.28, 0, 1], speed: [NUMBER, 1, 0, 4], count: [NUMBER, 6, 1, 14] } },
  /** Running lights of AVs crossing the frame. */
  traffic: { fps: 30, options: { count: [NUMBER, 5, 1, 20], speed: [NUMBER, 1, 0.2, 4], color: [COLOR, 0xffe9c4], blink: [COLOR, 0xff3b3b] } },
  /** A sign's light stuttering: a glow over the painted sign that flares and cuts out. */
  neon: { fps: 20, options: { color: [COLOR, 0xff2a6d], alpha: [NUMBER, 0.5, 0, 1], rate: [NUMBER, 1, 0.1, 4] } },
  /** A slow breathing glow: an image (src), a soft plate, or a four-point star. */
  pulse: { fps: 20, options: { src: [TEXT, ""], shape: [TEXT, "glow"], color: [COLOR, 0x05d9e8], min: [NUMBER, 0.35, 0, 1], max: [NUMBER, 1, 0, 1], period: [NUMBER, 4, 0.5, 30] } },
  /** A field of twinkling stars, with the odd shooting star. */
  stars: { fps: 20, options: { density: [NUMBER, 1, 0.1, 4], color: [COLOR, 0xffffff], shooting: [NUMBER, 1, 0, 4] } },
  /** Embers rising from a fire at the bottom of the frame. */
  sparks: { fps: 30, options: { count: [NUMBER, 26, 1, 80], color: [COLOR, 0xffa040], glow: [NUMBER, 1, 0, 2] } },
  /** Steam rising from the bottom of the frame. */
  steam: { fps: 20, options: { count: [NUMBER, 7, 1, 20], color: [COLOR, 0xcfd6e6], alpha: [NUMBER, 0.22, 0, 1] } },
  /** Glints on water or wet ground. */
  glints: { fps: 15, options: { count: [NUMBER, 40, 1, 200], color: [COLOR, 0x7ff6ff] } }
};

export const PULSE_SHAPES = ["glow", "star", "image"];

/** "#ff2a6d", "ff2a6d" or a number, as a number; fallback if it's none of those. */
export function colorOf(value, fallback = 0xffffff) {
  if (Number.isInteger(value) && value >= 0 && value <= 0xffffff) return value;
  if (typeof value === "string") {
    const m = /^#?([0-9a-f]{6})$/i.exec(value.trim());
    if (m) return parseInt(m[1], 16);
  }
  return fallback;
}

/**
 * An effect tile's flag, made safe: a known type, every option present and inside its range.
 * @returns {{ type: string, fps: number, [option: string]: any } | null}
 */
export function normalizeFx(raw) {
  const def = FX_TYPES[raw?.type];
  if (!def) return null;
  const out = { type: raw.type, fps: def.fps };
  for (const [key, [kind, fallback, min, max]] of Object.entries(def.options)) {
    const value = raw[key];
    if (kind === COLOR) out[key] = colorOf(value, fallback);
    else if (kind === TEXT) out[key] = typeof value === "string" ? value : fallback;
    else {
      const n = Number(value);
      out[key] = value === undefined || value === null || value === "" || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(min, n));
    }
  }
  if (out.type === "pulse") {
    if (!PULSE_SHAPES.includes(out.shape)) out.shape = "glow";
    if (out.src) out.shape = "image";
    else if (out.shape === "image") out.shape = "glow";
    if (out.min > out.max) [out.min, out.max] = [out.max, out.min];
  }
  return out;
}

/** A screen scene's flag, made safe. null when the scene isn't a screen. */
/* ------------------------------------------ */
/*  Homes                                     */
/* ------------------------------------------ */

/** The homes a living screen can stand for: one scene of the pack each. */
export const HOME_KEYS = ["street", "vehicle", "ship", "cube", "pod", "studio", "twobed", "conapt", "penthouse", "estate"];

/** Lifestyle's housing, both eras, by name (letters only, lower case). */
const HOME_NAMES = {
  livingonthestreet: "street",
  livinginavehicle: "vehicle",
  vehiclewithahousingupgrade: "vehicle",
  livinginaship: "ship",
  cubehotel: "cube",
  cargocontainer: "pod",
  megabuildingpod: "pod",
  studioapartment: "studio",
  twobedroomapartment: "twobed",
  corporateconapt: "conapt",
  upscaleconapt: "conapt",
  luxurypenthouse: "penthouse",
  northoakestatehouse: "estate",
  northoakestatemcmansion: "estate",
  northoakhouse: "estate",
  northoakmcmansion: "estate",
  corporatebeavervillehouse: "estate",
  corporatebeavervillemcmansion: "estate"
};
const HOME_ENVS = { streets: "street", vehicle: "vehicle", ship: "ship" };
/** A home Lifestyle doesn't know by name (homebrew, a household the GM named): the nearest by its rent. */
const HOME_RENTS = [[500, "cube"], [1000, "pod"], [1500, "studio"], [2500, "twobed"], [7500, "conapt"], [15000, "penthouse"]];

/**
 * Which living screen a home is: by its name, else by where it is (the street, a vehicle, a ship), else by its
 * rent; a home with no rent (a perk) goes by how many it sleeps.
 * @param {object|null} home - a described housing item: { name, env, monthly, sleeps }
 * @returns {string} one of HOME_KEYS, or "" for no home
 */
export function homeKey(home) {
  if (!home || typeof home !== "object") return "";
  const named = HOME_NAMES[String(home.name ?? "").toLowerCase().replace(/[^a-z]/g, "")];
  if (named) return named;
  if (HOME_ENVS[home.env]) return HOME_ENVS[home.env];
  const rent = Number(home.monthly) || 0;
  if (rent > 0) return HOME_RENTS.find(([most]) => rent <= most)?.[1] ?? "estate";
  const sleeps = Number(home.sleeps) || 0;
  return sleeps >= 4 ? "estate" : sleeps === 3 ? "conapt" : sleeps === 2 ? "studio" : "cube";
}

/**
 * Whether a button that's for one Role is this viewer's to see: the GM sees every button; a player sees it
 * when their character has the Role (by any of its names: a "Rockerboy" is a Rocker).
 * @param {string} role - the Role the button is for ("" or missing: everyone's)
 * @param {string[]} roles - the Roles the viewer's character has
 */
export function roleAllows(role, roles = [], isGM = false) {
  const want = String(role ?? "").trim().toLowerCase();
  if (!want || isGM) return true;
  return (roles ?? []).some((r) => String(r).trim().toLowerCase() === want);
}

export function normalizeScreen(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    kind: SCREEN_KINDS.includes(raw.kind) ? raw.kind : "living",
    home: HOME_KEYS.includes(raw.home) ? raw.home : "",
    calendar: typeof raw.calendar === "string" ? raw.calendar : "",
    start: typeof raw.start === "string" ? raw.start : "",
    startMode: START_MODES.includes(raw.startMode) ? raw.startMode : "view",
    asked: raw.asked === true
  };
}

/** The size of the texture an effect on a w by h tile is painted into. */
export function fxSize(width, height) {
  const w = Math.max(8, Math.abs(Number(width)) || 0);
  const h = Math.max(8, Math.abs(Number(height)) || 0);
  const k = Math.min(1, FX_MAX_SIDE / Math.max(w, h));
  return { width: Math.round(w * k), height: Math.round(h * k) };
}

/* ------------------------------------------ */
/*  The Moon                                  */
/* ------------------------------------------ */

/**
 * The calendar a screen's Moon follows: the one the screen names, else the viewer's own, else the first.
 * @param {object[]} calendars - the calendars this user can see
 * @param {string} wanted - the screen's calendar id or name ("" for none)
 * @param {string|null} preferred - the viewer's own calendar id
 */
export function pickCalendar(calendars = [], wanted = "", preferred = null) {
  const by = (key) => (key ? calendars.find((c) => c.id === key) ?? calendars.find((c) => c.name === key) : null);
  return by(wanted) ?? by(preferred) ?? calendars[0] ?? null;
}

/**
 * The Moon on a date. fraction is the lit part of the disc (0 new, 1 full).
 * @param {{ year: number, month: number, day: number }} date
 * @returns {{ fraction: number, waxing: boolean, phase: string }}
 */
export function moonOn(date, zone = "UTC") {
  try {
    const [m] = moonDays([{ year: Number(date.year), month: Number(date.month), day: Number(date.day) }], zone);
    if (m && Number.isFinite(m.fraction)) return { fraction: Math.min(1, Math.max(0, m.fraction)), waxing: !!m.waxing, phase: m.phase };
  } catch { /* a date the ephemeris can't place */ }
  return { fraction: 1, waxing: true, phase: "full" };
}

/** Whether two Moons would be painted alike. */
export function sameMoon(a, b) {
  return !!a && !!b && a.waxing === b.waxing && Math.abs(a.fraction - b.fraction) < 0.004;
}

/**
 * The lit part of a disc of radius r centred on 0,0, as a closed outline of [x, y] points, seen from the
 * northern hemisphere (waxing: lit on the right). The limb is a half circle; the terminator is a half
 * ellipse that bulges toward the limb for a crescent and away from it for a gibbous Moon.
 */
export function litOutline(fraction, waxing, r = 1, steps = 24) {
  const f = Math.min(1, Math.max(0, fraction));
  const side = waxing ? 1 : -1;
  const rx = Math.abs(1 - 2 * f) * r;
  const bulge = f < 0.5 ? side : -side;
  const points = [];
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / steps;
    points.push([side * r * Math.cos(a), r * Math.sin(a)]);
  }
  for (let i = 1; i < steps; i++) {
    const a = Math.PI / 2 - (Math.PI * i) / steps;
    points.push([bulge * rx * Math.cos(a), r * Math.sin(a)]);
  }
  return points;
}

/* ------------------------------------------ */
/*  Motion                                    */
/* ------------------------------------------ */

/** A small repeatable random source (mulberry32): the same seed lays an effect out the same way every time. */
export function seeded(seed = 1) {
  let a = (Number(seed) || 1) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number from a string, for seeding an effect from its tile's id. */
export function seedOf(text) {
  let h = 2166136261;
  for (const ch of String(text ?? "")) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

const hash01 = (n, seed) => {
  let t = (Math.imul(n | 0, 0x9e3779b1) ^ (seed >>> 0)) >>> 0;
  t = Math.imul(t ^ (t >>> 16), 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
};

/**
 * How bright a stuttering sign is at time t (seconds), 0 to 1: a low hum most of the time, short flares,
 * and now and then a second where it cuts out and catches again.
 */
export function flicker(t, seed = 1, rate = 1) {
  const time = Math.max(0, Number(t) || 0) * (Number(rate) || 1);
  const beat = Math.floor(time * 14);
  const spell = Math.floor(time / 1.3);
  const hum = 0.32 + 0.1 * Math.sin(time * 2.1 + (seed % 7));
  // About one 1.3 s spell in six is a bad one: the sign stutters between dark and full.
  if (hash01(spell, seed ^ 0x51ed) < 0.17) return hash01(beat, seed) < 0.45 ? 0 : 1;
  const r = hash01(beat, seed);
  if (r < 0.04) return 0.05;
  if (r > 0.93) return 0.9;
  return Math.min(1, Math.max(0, hum + (r - 0.5) * 0.12));
}

/** A breathing value between min and max with the given period, lowest at t = 0. */
export function breathe(t, min = 0, max = 1, period = 4) {
  const p = Math.max(0.01, Number(period) || 4);
  return min + (max - min) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (Number(t) || 0)) / p));
}

/** A 0 to 1 to 0 envelope across p = 0..1, for things that fade in, cross and fade out. */
export function envelope(p, edge = 0.2) {
  const x = Math.min(1, Math.max(0, p));
  const e = Math.min(0.5, Math.max(0.001, edge));
  return Math.min(1, x / e, (1 - x) / e);
}

/* ------------------------------------------ */
/*  The Start button                          */
/* ------------------------------------------ */

/** The hub button a Start tile stands for: what MATT.buildActions turns into the "go to scene" action. */
export function startButton(screen) {
  if (!screen?.start) return null;
  return { action: { type: "scene", target: screen.start, sceneMode: screen.startMode === "view" ? "view" : screen.startMode } };
}
