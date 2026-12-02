import { MODULE_ID, countsAs } from "../constants.js";
import { Compat } from "../compat.js";
import { dayNumber } from "../calendar/cal-dates.js";
import { dayIndex } from "../calendar/clock-time.js";
import { ChromeArmor, chromeArmorOf, inBody, CHROME_ARMOR, OF_FLAG } from "./chrome-armor.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * Armor that is chrome mends itself (Core Rules Ch09; Item Compendium, Cyberware and Iconics). How, by the piece
 * (its `chromeArmor.repair`):
 *   "healing"  1 SP in each location for every day of natural healing: Skin Weave, Subdermal Armor, Heavy Subdermal Plating
 *   "day"      1 SP every day: Dragoon Plating
 *   "quiet"    1 SP at the end of every day in which it lost none: Nano-Plating
 * A Sycust Fleshweave mends in ten minutes' rest instead (Neon Combat Manager's Action HUD), so it has no rule here.
 * On top, from other chrome in the body (`chromeArmorRepair`): Chitin, 1 more whenever chrome armor mends by itself;
 * a Universal Booster, 1 more for Skinweave and Subdermal Armor on a day of natural healing.
 *
 * A day is a day on the calendar the character lives by (it follows the world clock when it's set to, and the GM
 * can move it by hand); with no calendars, a midnight of world time. Each piece is mended once for each day: its
 * armor item remembers the last day counted, so a date set back and forward again mends nothing twice.
 * Whether a day that passes is a day of natural healing is a world setting: every day (the bearer not Mortally
 * Wounded), or only days of rest that another module reports (`healed`: Neon At Home's Rest).
 *
 * What reads plain data is pure (the tests import it).
 */
export const REPAIR_SETTING = "chromeArmorHealing";
/** Chrome flag: { add, on?: rules, kinds?: armor kinds }: it adds to what chrome armor mends by itself. */
export const REPAIR_FLAG = "chromeArmorRepair";
/** Armor flag: { cal, day }: the last day it lost SP. */
export const HURT_FLAG = "chromeArmorHurt";
/** Armor flag: { cal, day }: the days before this one have been counted. */
export const MENDED_FLAG = "chromeArmorMended";
export const RULES = ["healing", "day", "quiet"];
const LOCATIONS = ["body", "head"];

/** What adds to the mending, by name, for copies made before they carried the flag (a test keeps this in step with the pack). */
export const CHROME_REPAIR_MODS = {
  chitin: { add: 1 },
  "universal booster": { add: 1, on: ["healing"], kinds: ["skinweave", "subdermal"] }
};

const norm = (s) => String(s ?? "").replace(/[‘’`]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
const idOf = (i) => i?.id ?? i?._id;
const flagsOf = (doc) => doc?.flags?.[MODULE_ID] ?? {};

/** How a piece of armor chrome mends itself ("healing" | "day" | "quiet"), or null. An older copy goes by its name. */
export function repairRuleOf(item) {
  const armor = chromeArmorOf(item);
  if (!armor) return null;
  const rule = armor.repair ?? CHROME_ARMOR[norm(countsAs(item))]?.repair ?? null;
  return RULES.includes(rule) ? rule : null;
}

/** What a piece of chrome adds to that mending ({ add, on?, kinds? }), or null. */
export function repairModOf(item) {
  if (item?.type !== "cyberware") return null;
  return flagsOf(item)[REPAIR_FLAG] ?? CHROME_REPAIR_MODS[norm(countsAs(item))] ?? null;
}

/**
 * What a character's armor chrome mends by itself, pure.
 * @param {Iterable<object>} items - their items
 * @param {string[]} body - the chrome installed in them
 * @returns {{ source: string, name: string, kind: string, rule: string, amount: number, with: string[] }[]} per piece:
 *   SP for each day that counts, and the chrome that adds to it
 */
export function repairPlan(items = [], body = []) {
  const list = [...items];
  const inside = (i) => inBody(idOf(i), list, body);
  const mods = list.filter((i) => repairModOf(i) && inside(i));
  return list.filter((i) => repairRuleOf(i) && inside(i)).map((i) => {
    const rule = repairRuleOf(i);
    const kind = chromeArmorOf(i).kind;
    const adds = mods.filter((m) => {
      const mod = repairModOf(m);
      return (!mod.on || mod.on.includes(rule)) && (!mod.kinds || mod.kinds.includes(kind));
    });
    return { source: idOf(i), name: i.name, kind, rule, amount: 1 + adds.reduce((n, m) => n + (Number(repairModOf(m).add) || 0), 0), with: adds.map((m) => m.name) };
  });
}

/**
 * How many of the days that just ended mend a piece, pure. The days ended are from..to-1.
 * @param {string} rule
 * @param {object} span - { cal, from, to }: the calendar and its day numbers before and after
 * @param {object} [marks] - { mended: { cal, day }, hurt: { cal, day } } as the armor item keeps them
 */
export function daysMending(rule, { cal = null, from = 0, to = 0 } = {}, { mended = null, hurt = null } = {}) {
  let start = Number(from);
  if (mended && mended.cal === cal && Number.isFinite(Number(mended.day))) start = Math.max(start, Number(mended.day));
  const end = Number(to);
  if (!(end > start)) return 0;
  let n = end - start;
  // The day it lost SP mends nothing.
  if (rule === "quiet" && hurt && hurt.cal === cal && Number(hurt.day) >= start && Number(hurt.day) < end) n -= 1;
  return Math.max(0, n);
}

/** The SP a repair gives back to an armor item, per location: { body, head }. */
export function restored(armor, amount) {
  const out = {};
  for (const loc of LOCATIONS) out[loc] = Math.max(0, Math.min(Number(armor?.system?.[`${loc}Location`]?.ablation) || 0, Number(amount) || 0));
  return out;
}

export const ChromeRepair = {
  /** Days are counted one character after another, in order. */
  queue: Promise.resolve(),
  /** calendar id -> its day number, as last seen. */
  seen: new Map(),
  /** Where the calendars are (main.js hands them over): { all(): calendars, forActor(actor): calendar | null }. */
  calendars: { all: () => [], forActor: () => null },

  init({ calendars = null } = {}) {
    if (calendars) this.calendars = calendars;
    game.settings.register(MODULE_ID, REPAIR_SETTING, {
      name: "NEONHUB.ChromeRepair.Setting.Name",
      hint: "NEONHUB.ChromeRepair.Setting.Hint",
      scope: "world",
      config: true,
      type: String,
      choices: { day: "NEONHUB.ChromeRepair.Setting.Day", rest: "NEONHUB.ChromeRepair.Setting.Rest" },
      default: "day"
    });
    // After chrome armor's own hook, so the ablation read here is what its rules left of it.
    Hooks.on("preUpdateItem", (item, changes) => {
      try {
        this.markHurt(item, changes);
      } catch (err) {
        console.warn(`${MODULE_ID} | chrome armor repair`, err);
      }
      return true;
    });
    Hooks.on(`${MODULE_ID}.calendarChanged`, (list) => list && this.onCalendars());
    Hooks.on("updateWorldTime", (worldTime, delta) => this.onTime(worldTime, delta));
  },

  ready() {
    this.snapshot();
  },

  get lead() {
    return Compat.activeGM?.id === game.user.id;
  },

  get healingMode() {
    try {
      return game.settings.get(MODULE_ID, REPAIR_SETTING) === "rest" ? "rest" : "day";
    } catch {
      return "day";
    }
  },

  snapshot() {
    const before = this.seen;
    this.seen = new Map(this.calendars.all().map((c) => [c.id, dayNumber(c)]));
    return before;
  },

  /** The day it is for a character: { cal, day } on their calendar, or by the world clock without one. */
  today(actor) {
    const cal = this.calendars.forActor(actor);
    return cal ? { cal: cal.id, day: dayNumber(cal) } : { cal: "world", day: dayIndex(game.time?.worldTime ?? 0) };
  },

  /** Chrome armor that minds a day without damage (Nano-Plating) is losing SP: the day is written into the same update. */
  markHurt(item, changes) {
    if (item?.type !== "armor" || !flagsOf(item)[OF_FLAG] || !item.parent?.items) return false;
    if (repairRuleOf(item.parent.items.get(flagsOf(item)[OF_FLAG])) !== "quiet") return false;
    const lost = LOCATIONS.some((loc) => {
      const part = `${loc}Location`;
      const next = changes?.[`system.${part}.ablation`] ?? changes?.system?.[part]?.ablation;
      if (next === undefined || next === null) return false;
      const was = item._source?.system?.[part]?.ablation ?? item.system?.[part]?.ablation ?? 0;
      return Number(next) > Number(was);
    });
    if (!lost) return false;
    changes[`flags.${MODULE_ID}.${HURT_FLAG}`] = this.today(item.parent);
    return true;
  },

  /** Everyone who could have armor chrome: the world's characters, and tokens that aren't linked to one. */
  bearers() {
    const actors = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) actors.push(tok.actor);
    return actors.filter((a) => ChromeArmor.companions(a).length);
  },

  /** A calendar's date changed (the active GM): the days it went forward mend those who live by it. */
  onCalendars() {
    if (!this.lead) return this.snapshot();
    const before = this.snapshot();
    const moved = [...this.seen].filter(([id, day]) => before.has(id) && day > before.get(id)).map(([id, day]) => ({ cal: id, from: before.get(id), to: day }));
    if (!moved.length) return null;
    return this.enqueue(async () => {
      for (const actor of this.bearers()) {
        const span = moved.find((m) => m.cal === this.calendars.forActor(actor)?.id);
        if (span) await this.daysPassed(actor, span);
      }
    });
  },

  /** The world clock passed midnight (the active GM) in a world with no calendars. */
  onTime(worldTime, delta) {
    if (!delta || !this.lead || this.calendars.all().length) return null;
    const span = { cal: "world", from: dayIndex(worldTime - delta), to: dayIndex(worldTime) };
    if (!(span.to > span.from)) return null;
    return this.enqueue(async () => {
      for (const actor of this.bearers()) await this.daysPassed(actor, span);
    });
  },

  enqueue(work) {
    this.queue = this.queue.then(work).catch((err) => console.error(`${MODULE_ID} | chrome armor repair`, err));
    return this.queue;
  },

  /**
   * Days went by for a character: each piece of armor chrome mends what its rule gives for them, once a day.
   * @param {Actor} actor
   * @param {{ cal: string, from: number, to: number }} span
   * @returns {Promise<object[]>} what was mended: [{ name, days, body, head, with }]
   */
  async daysPassed(actor, span) {
    if (!actor?.items || !Array.isArray(actor.system?.installedItems?.list)) return [];
    const plan = repairPlan([...actor.items], actor.system.installedItems.list);
    if (!plan.length) return [];
    const down = (Number(actor.system?.derivedStats?.hp?.value) || 0) < 1;
    const lines = [];
    const marks = [];
    for (const piece of plan) {
      const armor = ChromeArmor.companions(actor).find((a) => flagsOf(a)[OF_FLAG] === piece.source);
      if (!armor) continue;
      let days = daysMending(piece.rule, span, { mended: flagsOf(armor)[MENDED_FLAG], hurt: flagsOf(armor)[HURT_FLAG] });
      // A day of natural healing: not while Mortally Wounded, and not at all when only days of rest count.
      if (piece.rule === "healing" && (this.healingMode !== "day" || down)) days = 0;
      marks.push({ _id: armor.id, [`flags.${MODULE_ID}.${MENDED_FLAG}`]: { cal: span.cal, day: span.to } });
      const line = await this.mend(actor, piece, armor, days);
      if (line) lines.push(line);
    }
    if (marks.length) await actor.updateEmbeddedDocuments("Item", marks);
    if (lines.length) await this.card(actor, lines);
    return lines;
  },

  /**
   * Days of natural healing reported by another module (Neon At Home's Rest), for worlds where only those count:
   * Skin Weave, Subdermal Armor and Heavy Subdermal Plating mend for each. Nothing where every day counts already.
   * @returns {Promise<object[]>} what was mended
   */
  async healed(actor, days = 1) {
    const n = Math.max(0, Math.floor(Number(days) || 0));
    if (!n || this.healingMode !== "rest" || !actor?.items || !Array.isArray(actor.system?.installedItems?.list)) return [];
    const lines = [];
    for (const piece of repairPlan([...actor.items], actor.system.installedItems.list).filter((p) => p.rule === "healing")) {
      const armor = ChromeArmor.companions(actor).find((a) => flagsOf(a)[OF_FLAG] === piece.source);
      const line = armor ? await this.mend(actor, piece, armor, n) : null;
      if (line) lines.push(line);
    }
    if (lines.length) await this.card(actor, lines);
    return lines;
  },

  /** Give a piece its SP back for so many days (through chrome armor's own repair). Null when there was nothing to mend. */
  async mend(actor, piece, armor, days) {
    const amount = days * piece.amount;
    const back = restored(armor, amount);
    if (!(amount > 0) || !(back.body || back.head)) return null;
    await ChromeArmor.repair(actor, { source: piece.source, amount });
    return { name: piece.name, days, body: back.body, head: back.head, with: piece.with };
  },

  /** What was mended, whispered to the GMs. */
  card(actor, lines) {
    const rows = lines.map((l) => `<li><b>${esc(l.name)}</b>: ${L("NEONHUB.ChromeRepair.Line", { body: l.body, head: l.head })}${l.with.length ? ` <em>${L("NEONHUB.ChromeRepair.With", { names: esc(l.with.join(", ")) })}</em>` : ""}</li>`).join("");
    const days = Math.max(...lines.map((l) => l.days));
    const content = `<div class="nh-cal-card"><div class="nh-cal-card-kicker">// ${L("NEONHUB.ChromeRepair.Kicker")}</div><div class="nh-cal-card-name">${esc(actor.name)}</div><p>${L(days > 1 ? "NEONHUB.ChromeRepair.Days" : "NEONHUB.ChromeRepair.Day", { n: days })}</p><ul>${rows}</ul></div>`;
    return ChatMessage.create({ content, speaker: { alias: actor.name }, whisper: game.users.filter((u) => u.isGM).map((u) => u.id) });
  }
};
