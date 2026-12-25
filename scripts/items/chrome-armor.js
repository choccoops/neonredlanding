import { MODULE_ID, countsAs } from "../constants.js";
import { Compat, Notify } from "../compat.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/**
 * Armor that is chrome (Core Rules Ch09; Item Compendium, Cyberware): Skin Weave, Subdermal Armor, a set of
 * Dragoon Plating. Cyberpunk RED reads SP from armor items only, so chrome gave none. While such a piece is
 * installed, its owner now also has an armor item for it: worn, body and head at the chrome's SP, no penalty,
 * linked to the chrome by a flag and gone when the chrome comes out. CPR does the rest the way the book puts
 * it: the SP in a location is the highest of what's worn there, and everything worn there ablates together.
 *
 * On top of that armor item:
 * - what changes its SP: a Para Bellum fitted to the chrome (+1), Rara Avis (+4);
 * - what changes how it ablates: Nano-Plating and SkinProtect (1 less each time), Rara Avis (the first
 *   ablation from full takes 1 more), RangeGuard (1 less from a ranged hit that isn't acid: Cyberpunk RED's
 *   ablation doesn't say what hit, so whoever applies the damage says it first, see `hit`);
 * - what it does about fire (a ThermaSkin: halved at SP11 or lower, can't be set On Fire at SP12+): only said
 *   here (`fire`), for whoever knows that damage is fire;
 * - for other modules: repair it to full, and a named temporary SP bonus that isn't ablated away.
 *
 * What reads plain data is pure (the tests import it).
 */
export const CHROME_ARMOR_SETTING = "chromeArmorMigration";
/** 2: the armor items learn what a RangeGuard or a ThermaSkin on their chrome does. */
export const CHROME_ARMOR_VERSION = 2;
/** Chrome flag: { sp, kind, less?, repair? }: it's armor (`repair`: how it mends itself, see chrome-repair.js). */
export const SOURCE_FLAG = "chromeArmor";
/** Chrome or Enhancement flag: { sp?, less?, lessRanged?, firstFromFull?, therma?, kinds }: it changes the armor of chrome of those kinds. */
export const MOD_FLAG = "chromeArmorMod";
/** Armor flag: the id of the chrome it stands for. */
export const OF_FLAG = "chromeArmorOf";
/** Armor flag: { sp, less, firstExtra, lessRanged?, therma? }: what it was made with (its SP without temporary bonuses). */
export const STATE_FLAG = "chromeArmorState";
/** Armor flag: { key: sp }: temporary SP bonuses. */
export const BONUS_FLAG = "chromeArmorBonus";
const LOCATIONS = ["body", "head"];

/** The book's armor chrome by name, for copies made before they carried the flag and for CPR's own (a test keeps this in step with the pack). */
export const CHROME_ARMOR = {
  "skin weave": { sp: 7, kind: "skinweave", repair: "healing" },
  skinweave: { sp: 7, kind: "skinweave", repair: "healing" },
  "sycust fleshweave": { sp: 7, kind: "skinweave" },
  "subdermal armor": { sp: 11, kind: "subdermal", repair: "healing" },
  "nano-plating": { sp: 12, kind: "subdermal", less: 1, repair: "quiet" },
  "heavy subdermal plating": { sp: 13, kind: "plating", repair: "healing" },
  "dragoon plating": { sp: 15, kind: "dragoon", repair: "day" },
  "dragoon plating, metalgear": { sp: 18, kind: "dragoon", repair: "day" }
};
/** What changes that armor, by name (a name that starts with one of these). */
export const CHROME_ARMOR_MODS = {
  "rara avis": { sp: 4, firstFromFull: 1, kinds: ["skinweave", "subdermal"] },
  // Its "SP 13 or higher" make is for Heavy Subdermal Plating (the Militech Kratos has one: SP14); only Dragoon Plating takes none.
  "para bellum": { sp: 1, kinds: ["skinweave", "subdermal", "plating"] },
  skinprotect: { less: 1, kinds: ["skinweave"] },
  rangeguard: { lessRanged: 1, kinds: ["subdermal", "plating"] },
  thermaskin: { therma: true, kinds: ["subdermal", "plating"] }
};
/** A ThermaSkin keeps fire from catching on armor of this SP or more; below it, fire damage is halved. */
export const THERMA_SP = 12;
/** How long what was said of a hit stands, when nobody takes it back. */
const HIT_MS = 10000;

const norm = (s) => String(s ?? "").replace(/[‘’`]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
const idOf = (i) => i?.id ?? i?._id;
const flagsOf = (doc) => doc?.flags?.[MODULE_ID] ?? {};
const listOf = (i) => i?.system?.installedItems?.list ?? [];

/** What armor a piece of chrome is ({ sp, kind, less }), or null. */
export function chromeArmorOf(item) {
  if (item?.type !== "cyberware") return null;
  return flagsOf(item)[SOURCE_FLAG] ?? CHROME_ARMOR[norm(countsAs(item))] ?? null;
}

/** What a piece of chrome or an Enhancement does to chrome armor ({ sp, less, firstFromFull, kinds }), or null. */
export function chromeArmorModOf(item) {
  if (item?.type !== "cyberware" && item?.type !== "itemUpgrade") return null;
  const flag = flagsOf(item)[MOD_FLAG];
  if (flag) return flag;
  const name = norm(item.name);
  const key = Object.keys(CHROME_ARMOR_MODS).find((k) => name === k || name.startsWith(`${k} `));
  return key ? CHROME_ARMOR_MODS[key] : null;
}

/** Is this item in its owner's body: installed in them, or in a piece that is? */
export function inBody(id, items = [], body = [], depth = 0) {
  if ((body ?? []).includes(id)) return true;
  if (depth > 6) return false;
  const host = [...items].find((i) => i.type === "cyberware" && listOf(i).includes(id));
  return host ? inBody(idOf(host), items, body, depth + 1) : false;
}

/**
 * The armor items a character's chrome calls for, pure.
 * @param {Iterable<object>} items - their items ({ id, name, type, img, flags, system })
 * @param {string[]} body - the chrome installed in them (actor.system.installedItems.list)
 * @returns {{ source: string, name: string, img: string, sp: number, less: number, firstExtra: number, lessRanged?: number, therma?: boolean }[]}
 */
export function companionPlan(items = [], body = []) {
  const list = [...items];
  const byId = new Map(list.map((i) => [idOf(i), i]));
  const plans = list.filter((i) => chromeArmorOf(i) && inBody(idOf(i), list, body)).map((i) => {
    const a = chromeArmorOf(i);
    return { source: idOf(i), name: i.name, img: i.img, kind: a.kind, sp: Number(a.sp) || 0, less: Number(a.less) || 0, firstExtra: 0 };
  });
  const apply = (p, mod) => {
    p.sp += Number(mod.sp) || 0;
    p.less += Number(mod.less) || 0;
    p.firstExtra += Number(mod.firstFromFull) || 0;
    if (Number(mod.lessRanged)) p.lessRanged = (p.lessRanged || 0) + Number(mod.lessRanged);
    if (mod.therma) p.therma = true;
  };
  const fitted = new Set();
  // What's fitted to the chrome itself (a Para Bellum, SkinProtect) works on that piece.
  for (const p of plans) {
    for (const id of listOf(byId.get(p.source))) {
      const mod = chromeArmorModOf(byId.get(id));
      if (!mod) continue;
      fitted.add(id);
      if ((mod.kinds ?? []).includes(p.kind)) apply(p, mod);
    }
  }
  // What's installed beside it (Rara Avis) works on the best piece it suits, once.
  for (const i of list.filter((x) => x.type === "cyberware" && chromeArmorModOf(x) && !fitted.has(idOf(x)) && inBody(idOf(x), list, body))) {
    const mod = chromeArmorModOf(i);
    const best = plans.filter((p) => (mod.kinds ?? []).includes(p.kind)).sort((a, b) => b.sp - a.sp)[0];
    if (best) apply(best, mod);
  }
  return plans.map(({ kind, ...p }) => p);
}

const bonusOf = (armor) => Object.values(flagsOf(armor)[BONUS_FLAG] ?? {}).reduce((n, v) => n + (Number(v) || 0), 0);

/** The armor item for one piece of chrome. */
export function companionData(plan, name = plan.name) {
  return {
    name, type: "armor", img: plan.img || "icons/svg/shield.svg",
    system: {
      isBodyLocation: true, isHeadLocation: true, isShield: false, penalty: 0, equipped: "equipped", usage: "equipped",
      bodyLocation: { sp: plan.sp, ablation: 0 }, headLocation: { sp: plan.sp, ablation: 0 }, shieldHitPoints: { value: 0, max: 0 },
      price: { market: 0 }, installedItems: { allowed: false, allowedTypes: ["itemUpgrade"], list: [], slots: 0, usedSlots: 0 },
      concealable: { concealable: false, isConcealed: false }
    },
    flags: { [MODULE_ID]: { [OF_FLAG]: plan.source, [STATE_FLAG]: stateOf(plan) } }
  };
}

/** What an armor item keeps of its plan (the two newer rules only where the chrome has them). */
export function stateOf(plan) {
  const st = { sp: plan.sp, less: plan.less, firstExtra: plan.firstExtra };
  if (plan.lessRanged) st.lessRanged = plan.lessRanged;
  if (plan.therma) st.therma = true;
  return st;
}

/**
 * What to do so a character's armor items match their chrome, pure.
 * @param {Iterable<object>} items - their items
 * @param {string[]} body
 * @returns {{ create: object[], update: object[], remove: string[] }} plans to make armor for, item updates, ids to delete
 */
export function companionChanges(items = [], body = []) {
  const list = [...items];
  const plans = companionPlan(list, body);
  const mine = list.filter((i) => i.type === "armor" && flagsOf(i)[OF_FLAG]);
  const out = { create: [], update: [], remove: [] };
  const seen = new Set();
  for (const armor of mine) {
    const plan = plans.find((p) => p.source === flagsOf(armor)[OF_FLAG]);
    if (!plan || seen.has(plan.source)) {
      out.remove.push(idOf(armor));
      continue;
    }
    seen.add(plan.source);
    const st = flagsOf(armor)[STATE_FLAG] ?? {};
    const sp = plan.sp + bonusOf(armor);
    const u = {};
    for (const loc of LOCATIONS) {
      const place = armor.system?.[`${loc}Location`] ?? {};
      if ((Number(place.sp) || 0) !== sp) u[`system.${loc}Location.sp`] = sp;
      if ((Number(place.ablation) || 0) > sp) u[`system.${loc}Location.ablation`] = sp;
    }
    if (st.sp !== plan.sp || (Number(st.less) || 0) !== plan.less || (Number(st.firstExtra) || 0) !== plan.firstExtra
      || (Number(st.lessRanged) || 0) !== (plan.lessRanged || 0) || !!st.therma !== !!plan.therma) u[`flags.${MODULE_ID}.${STATE_FLAG}`] = stateOf(plan);
    if (Object.keys(u).length) out.update.push({ _id: idOf(armor), ...u });
  }
  // A mook written up with its chrome's armor as an armor item of that name already has it.
  const letters = (n) => String(n ?? "").toLowerCase().replace(/[^a-z]/g, "");
  const own = new Set(list.filter((i) => i.type === "armor" && !flagsOf(i)[OF_FLAG]).map((i) => letters(i.name)));
  out.create = plans.filter((p) => !seen.has(p.source) && !own.has(letters(p.name)));
  return out;
}

/**
 * Ablation being written on chrome armor: `less` off each time it goes up (never below what it was), and
 * `firstExtra` more when it goes up from none.
 * @param {number} was - ablation before
 * @param {number} next - ablation being written
 * @param {{ less?: number, firstExtra?: number, sp?: number }} rule
 */
export function chromeAblation(was, next, { less = 0, firstExtra = 0, sp = Infinity } = {}) {
  const a = Number(was) || 0;
  const b = Number(next);
  if (!(b > a)) return b;
  let step = Math.max(0, b - a - (Number(less) || 0));
  if (step > 0 && a === 0) step += Number(firstExtra) || 0;
  return Math.min(a + step, Math.max(a, Number(sp) || 0));
}

/**
 * What a ThermaSkin does about fire for armor of this SP (the chrome's own, with what's fitted to it; not what
 * ablation left): "immune" (can't be set On Fire) from SP12, "halve" (fire damage halved) below it.
 */
export const thermaRule = (sp) => ((Number(sp) || 0) >= THERMA_SP ? "immune" : "halve");

/** The ablation rule for one write: the armor's own, with a RangeGuard's 1 less when the hit is ranged and not acid. */
export function hitRule(st = {}, hit = null) {
  const ranged = !!hit?.ranged && !hit?.acid ? Number(st.lessRanged) || 0 : 0;
  return { less: (Number(st.less) || 0) + ranged, firstExtra: Number(st.firstExtra) || 0, ranged };
}

/** A piece of chrome armor's SP now: { head, body } (after ablation). */
export function companionSp(armor) {
  const out = {};
  for (const loc of LOCATIONS) {
    const place = armor?.system?.[`${loc}Location`] ?? {};
    out[loc] = Math.max(0, (Number(place.sp) || 0) - Math.max(0, Number(place.ablation) || 0));
  }
  return out;
}

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, img: i.img, flags: i.flags, system: i.system });
const TRACK = { body: "currentArmorBody", head: "currentArmorHead" };

const keyOf = (actor) => actor?.uuid ?? actor?.id ?? null;

export const ChromeArmor = {
  _busy: new Map(),
  /** actor -> { ranged, acid, used, at }: what's known of the hit being applied to them (see `hit`). */
  _hits: new Map(),

  init() {
    game.settings.register(MODULE_ID, CHROME_ARMOR_SETTING, { scope: "world", config: false, type: Number, default: 0 });
    const mine = (userId) => userId === game.user.id;
    const later = (actor) => this.sync(actor).catch((err) => console.warn(`${MODULE_ID} | chrome armor`, err));
    const matters = (item) => item?.type === "cyberware" || (item?.type === "itemUpgrade" && !!chromeArmorModOf(item));
    Hooks.on("preUpdateItem", (item, changes) => {
      try {
        this.ablate(item, changes);
      } catch (err) {
        console.warn(`${MODULE_ID} | chrome armor`, err);
      }
      return true;
    });
    Hooks.on("updateActor", (actor, changes, options, userId) => {
      if (!mine(userId)) return;
      if (changes?.system?.installedItems !== undefined) later(actor);
      else if (changes?.system?.externalData !== undefined) this.track(actor).catch((err) => console.warn(`${MODULE_ID} | chrome armor`, err));
    });
    Hooks.on("updateItem", (item, changes, options, userId) => {
      if (!mine(userId) || !item.parent?.items) return;
      if (matters(item) && (changes?.system?.installedItems !== undefined || changes?.flags?.[MODULE_ID] !== undefined || "name" in (changes ?? {}))) later(item.parent);
      else if (item.type === "armor" && flagsOf(item)[OF_FLAG]) this.track(item.parent).catch((err) => console.warn(`${MODULE_ID} | chrome armor`, err));
    });
    // A character made with the chrome already in (a mook from a compendium).
    Hooks.on("createActor", (actor, options, userId) => {
      if (mine(userId) && [...(actor.items ?? [])].some((i) => chromeArmorOf(i))) later(actor);
    });
    Hooks.on("createItem", (item, options, userId) => mine(userId) && item.parent?.items && matters(item) && inBody(item.id, [...item.parent.items], item.parent.system?.installedItems?.list ?? []) && later(item.parent));
    Hooks.on("deleteItem", (item, options, userId) => mine(userId) && item.parent?.items && (matters(item) || !!flagsOf(item)[OF_FLAG]) && later(item.parent));
  },

  /** Chrome armor is being ablated: its own rules (see chromeAblation), written into the same update. */
  ablate(item, changes) {
    if (item?.type !== "armor" || !flagsOf(item)[OF_FLAG]) return false;
    const st = flagsOf(item)[STATE_FLAG] ?? {};
    const hit = this.hitFor(item.parent);
    const rule = hitRule(st, hit);
    if (!rule.less && !rule.firstExtra) return false;
    let changed = false;
    for (const loc of LOCATIONS) {
      const part = `${loc}Location`;
      const flat = `system.${part}.ablation`;
      const nested = changes?.system?.[part];
      const next = changes?.[flat] ?? nested?.ablation;
      if (next === undefined || next === null) continue;
      // What it had before this write: CPR changes the item's own data before it sends the update.
      const was = item._source?.system?.[part]?.ablation ?? item.system?.[part]?.ablation ?? 0;
      const sp = Number(changes?.[`system.${part}.sp`] ?? nested?.sp ?? item.system?.[part]?.sp) || 0;
      const want = chromeAblation(was, next, { less: rule.less, firstExtra: rule.firstExtra, sp });
      // A RangeGuard took its 1 off (and not only what the armor always takes off).
      if (hit && rule.ranged && Number(next) > Number(was) && want < chromeAblation(was, next, { less: rule.less - rule.ranged, firstExtra: rule.firstExtra, sp })) hit.used += 1;
      if (want === Number(next)) continue;
      if (changes[flat] !== undefined) changes[flat] = want;
      else nested.ablation = want;
      changed = true;
    }
    return changed;
  },

  /**
   * Say what the damage about to be applied to a character is, so their chrome armor's ablation can go by it
   * (a RangeGuard: 1 less from a ranged hit that isn't acid). Cyberpunk RED ablates armor without saying what
   * hit, so only damage applied by something that says so counts: Neon Combat Manager does, for damage applied
   * from one of its damage cards or areas. Call `done()` on what comes back once the damage is applied; `used`
   * on it is how many ablations a RangeGuard cut short meanwhile.
   * @param {Actor} actor
   * @param {{ ranged?: boolean, acid?: boolean }} what
   * @returns {{ ranged: boolean, acid: boolean, used: number, done: () => void }}
   */
  hit(actor, { ranged = false, acid = false } = {}) {
    const key = keyOf(actor);
    const rec = { ranged: !!ranged, acid: !!acid, used: 0, at: Date.now(), done: () => { if (this._hits.get(key) === rec) this._hits.delete(key); } };
    if (key) this._hits.set(key, rec);
    return rec;
  },

  /** What was said of the hit being applied to a character, or null (nothing said, or said too long ago). */
  hitFor(actor) {
    const key = keyOf(actor);
    const rec = key ? this._hits.get(key) : null;
    if (!rec) return null;
    if (Date.now() - rec.at > HIT_MS) {
      this._hits.delete(key);
      return null;
    }
    return rec;
  },

  /** Does a character's worn chrome armor cut a ranged hit's ablation (a RangeGuard)? By how much. */
  rangedLess(actor) {
    return this.companions(actor).filter((a) => a.system?.equipped === "equipped").reduce((n, a) => Math.max(n, Number(flagsOf(a)[STATE_FLAG]?.lessRanged) || 0), 0);
  },

  /**
   * What a character's chrome armor does about fire (a ThermaSkin): "immune" (they can't be set On Fire; fire
   * weapons still hurt), "halve" (fire damage to them is halved), or null. By the armor's SP as built, not as ablated.
   */
  fire(actor) {
    const rules = this.companions(actor).filter((a) => a.system?.equipped === "equipped" && flagsOf(a)[STATE_FLAG]?.therma).map((a) => thermaRule(flagsOf(a)[STATE_FLAG].sp));
    return rules.includes("immune") ? "immune" : rules.includes("halve") ? "halve" : null;
  },

  /** A character's chrome armor items. */
  companions(actor) {
    return [...(actor?.items ?? [])].filter((i) => i.type === "armor" && flagsOf(i)[OF_FLAG]);
  },

  /** The best SP a character's chrome armor gives now: { head, body } (0 without any, or while it isn't worn). */
  sp(actor) {
    const out = { head: 0, body: 0 };
    for (const armor of this.companions(actor).filter((a) => a.system?.equipped === "equipped")) {
      const sp = companionSp(armor);
      for (const loc of LOCATIONS) out[loc] = Math.max(out[loc], sp[loc]);
    }
    return out;
  },

  /** Make a character's armor items match their chrome (whoever changed the chrome does it). One at a time per character. */
  sync(actor) {
    if (!actor?.items || !actor.isOwner || !Array.isArray(actor.system?.installedItems?.list)) return Promise.resolve(0);
    const next = (this._busy.get(actor.id) ?? Promise.resolve()).catch(() => {}).then(() => this._sync(actor));
    this._busy.set(actor.id, next);
    return next;
  },

  async _sync(actor) {
    const res = companionChanges([...actor.items].map(plain), actor.system.installedItems.list);
    if (res.remove.length) await actor.deleteEmbeddedDocuments("Item", res.remove);
    if (res.update.length) await actor.updateEmbeddedDocuments("Item", res.update);
    if (res.create.length) {
      const data = res.create.map((p) => companionData(p, L("NEONHUB.ChromeArmor.Name", { chrome: p.name })));
      await actor.createEmbeddedDocuments("Item", data, { createInstalled: false, CPRsplitStack: true, cprSkipMookAutoInstall: true });
    }
    const n = res.remove.length + res.update.length + res.create.length;
    if (n) await this.track(actor);
    return n;
  },

  /**
   * The SP Cyberpunk RED tracks on the character (the token's armor bars): with nothing else tracked in a
   * location it follows the chrome armor, and a tracked chrome armor's number is kept to what the item has
   * (CPR takes every ablation off it in full, whatever the armor's own rules made of it).
   */
  async track(actor) {
    const ext = actor?.system?.externalData;
    if (!ext || !actor.isOwner) return false;
    const update = {};
    for (const loc of LOCATIONS) {
      const cur = ext[TRACK[loc]] ?? {};
      const item = cur.id ? actor.items.get(cur.id) : null;
      const ok = !!item && item.type === "armor" && item.system?.equipped === "equipped";
      let armor = ok ? item : null;
      if (!ok) armor = this.companions(actor).filter((a) => a.system?.equipped === "equipped").sort((a, b) => companionSp(b)[loc] - companionSp(a)[loc])[0] ?? null;
      if (!armor) {
        // What was tracked is gone (the chrome came out and its armor with it): nothing is.
        if (cur.id && !item) update[`system.externalData.${TRACK[loc]}`] = { id: null, value: 0, max: 0 };
        continue;
      }
      if (!flagsOf(armor)[OF_FLAG]) continue;
      const value = companionSp(armor)[loc];
      const max = Number(armor.system?.[`${loc}Location`]?.sp) || 0;
      if (cur.id === armor.id && Number(cur.value) === value && Number(cur.max) === max) continue;
      update[`system.externalData.${TRACK[loc]}`] = { id: armor.id, value, max };
    }
    if (!Object.keys(update).length) return false;
    await actor.update(update);
    return true;
  },

  /**
   * Repair a character's chrome armor (a Sycust Fleshweave after 10 minutes' rest, a Trauma Response Nanomatrix).
   * @param {Actor} actor
   * @param {object} [options]
   * @param {string} [options.source] - only the armor of this chrome (its id, or its name)
   * @param {number} [options.amount] - SP to give back per location; all of it when left out
   * @returns {Promise<number>} how many armor items were repaired
   */
  async repair(actor, { source = null, amount = null } = {}) {
    if (!actor?.items) return 0;
    const updates = [];
    for (const armor of this.companions(actor)) {
      const of = flagsOf(armor)[OF_FLAG];
      if (source && of !== source && ![actor.items.get(of)?.name, countsAs(actor.items.get(of))].some((n) => norm(n) === norm(source))) continue;
      const u = {};
      for (const loc of LOCATIONS) {
        const now = Number(armor.system?.[`${loc}Location`]?.ablation) || 0;
        const next = amount === null ? 0 : Math.max(0, now - (Number(amount) || 0));
        if (next !== now) u[`system.${loc}Location.ablation`] = next;
      }
      if (Object.keys(u).length) updates.push({ _id: armor.id, ...u });
    }
    if (updates.length) {
      await actor.updateEmbeddedDocuments("Item", updates);
      await this.track(actor);
    }
    return updates.length;
  },

  /**
   * A temporary SP bonus on a character's chrome armor (a Scarab's +2 until their next Turn). It raises the
   * armor's SP and leaves its ablation alone, so it's never ablated away; calling it again with the same key
   * replaces it, and 0 takes it off. On the best piece, or the one named.
   * @param {Actor} actor
   * @param {string} key - whose bonus it is ("scarab")
   * @param {number} sp - the bonus; 0 or null removes it
   * @param {object} [options]
   * @param {string} [options.source] - the chrome whose armor gets it (id or name)
   * @returns {Promise<boolean>} whether an armor item was changed
   */
  async bonus(actor, key, sp, { source = null } = {}) {
    if (!actor?.items || !key) return false;
    let list = this.companions(actor);
    if (source) list = list.filter((a) => flagsOf(a)[OF_FLAG] === source || [actor.items.get(flagsOf(a)[OF_FLAG])?.name, countsAs(actor.items.get(flagsOf(a)[OF_FLAG]))].some((n) => norm(n) === norm(source)));
    const n = Number(sp) || 0;
    // Taking it off: from whichever piece has it. Putting it on: the best piece.
    const targets = n ? list.sort((a, b) => (Number(b.system?.bodyLocation?.sp) || 0) - (Number(a.system?.bodyLocation?.sp) || 0)).slice(0, 1) : list.filter((a) => flagsOf(a)[BONUS_FLAG]?.[key] !== undefined);
    const updates = [];
    for (const armor of targets) {
      const had = Number(flagsOf(armor)[BONUS_FLAG]?.[key]) || 0;
      if (had === n && (n || flagsOf(armor)[BONUS_FLAG]?.[key] === undefined)) continue;
      const u = { _id: armor.id };
      if (n) u[`flags.${MODULE_ID}.${BONUS_FLAG}.${key}`] = n;
      else u[`flags.${MODULE_ID}.${BONUS_FLAG}.-=${key}`] = null;
      for (const loc of LOCATIONS) {
        const place = armor.system?.[`${loc}Location`] ?? {};
        const next = Math.max(0, (Number(place.sp) || 0) - had + n);
        u[`system.${loc}Location.sp`] = next;
        if ((Number(place.ablation) || 0) > next) u[`system.${loc}Location.ablation`] = next;
      }
      updates.push(u);
    }
    if (!updates.length) return false;
    await actor.updateEmbeddedDocuments("Item", updates);
    await this.track(actor);
    return true;
  },

  async ready() {
    if (Compat.activeGM?.id !== game.user.id) return;
    if ((Number(game.settings.get(MODULE_ID, CHROME_ARMOR_SETTING)) || 0) >= CHROME_ARMOR_VERSION) return;
    const n = await this.migrate();
    await game.settings.set(MODULE_ID, CHROME_ARMOR_SETTING, CHROME_ARMOR_VERSION);
    if (n) Notify.info(L("NEONHUB.ChromeArmor.Fixed", { count: n }));
  },

  /** GM: every character and token with armor chrome installed gets its armor items. Returns how many characters changed. */
  async migrate() {
    if (!game.user.isGM) return 0;
    let n = 0;
    const actors = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) actors.push(tok.actor);
    for (const actor of actors) {
      if (!Array.isArray(actor.system?.installedItems?.list)) continue;
      try {
        if (await this._sync(actor)) n++;
      } catch (err) {
        console.warn(`${MODULE_ID} | chrome armor: ${actor.name}`, err);
      }
    }
    return n;
  }
};
