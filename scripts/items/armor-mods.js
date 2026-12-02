import { MODULE_ID } from "../constants.js";
import { Compat } from "../compat.js";
import { listChange } from "./holders.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * Armor upgrades that change the armor penalty (Item Compendium, Armor & Shields). Cyberpunk RED keeps one
 * penalty per armor and takes it off REF, DEX and MOVE alike; these upgrades don't: Improved Flexibility lifts
 * it from DEX only, a second set of Superheavy Plates weighs more on DEX and MOVE than on REF. So the penalty
 * is worked out per STAT from the armor and what's fitted to it, and CPR's own question
 * (`actor.getArmorPenaltyMods(stat)`, asked for every Stat, Skill and attack roll) answers with that while a
 * worn armor has one of these on it. The armor's own penalty field is never rewritten, so there is nothing to
 * put back when an upgrade comes off.
 *
 * A Neuro-port in a worn helmet gives the wearer's Neural Link 2 more option slots while it's worn.
 *
 * What reads plain data is pure (the tests import it).
 */
/** Upgrade flag: what it does to its armor's penalty (see ARMOR_MODS). */
export const ARMOR_FLAG = "armorMod";
/** Upgrade flag (Combat Weave): the STAT it was cut for: "ref", "dex" or "move". */
export const WEAVE_STAT = "armorStat";
/** Cyberware flag (a Neural Link): its own slots, while a worn Neuro-port adds to them. */
export const SLOTS_BASE = "slotsBase";
export const PENALTY_STATS = ["ref", "dex", "move"];
const WRAPPED = Symbol.for(`${MODULE_ID}.armorMods`);

/** The book's upgrades by name, for copies made before they carried the flag (a test keeps this in step with the pack). */
export const ARMOR_MODS = {
  "ultralight rebuild": { all: -1 },
  "improved flexibility": { zero: "dex" },
  "improved mobility": { zero: "move" },
  "improved reflexes": { zero: "ref" },
  "combat weave": { pick: -2 },
  "improved combat weave": { pick: "zero", suit: true },
  "servo combat weave": { pick: -3, floor: 1, needs: "neuroPort", suit: true },
  "superheavy plates": { plates: true },
  "neuro-port": { neuralSlots: 2 }
};
/** What each set of Superheavy Plates adds to the penalty; a third set adds nothing. */
export const PLATES = [{ ref: 1, dex: 1, move: 1 }, { ref: 1, dex: 2, move: 2 }];

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const idOf = (i) => i?.id ?? i?._id;
const flagsOf = (doc) => doc?.flags?.[MODULE_ID] ?? {};

/** What an upgrade does to its armor ({ all, zero, pick, plates, neuralSlots, stat, name }), or null. */
export function armorModOf(upgrade) {
  if (upgrade?.type !== "itemUpgrade") return null;
  const flag = flagsOf(upgrade)[ARMOR_FLAG] ?? ARMOR_MODS[norm(upgrade.name)];
  return flag ? { ...flag, name: upgrade.name, stat: flagsOf(upgrade)[WEAVE_STAT] ?? null } : null;
}

/** What a weave leaves of one STAT's penalty: gone ("zero"), or so much less, never under its floor. */
const woven = (penalty, m) => (m.pick === "zero" ? 0 : Math.min(penalty, Math.max(Number(m.floor) || 0, penalty + Number(m.pick))));

/**
 * One armor's penalty per STAT with its upgrades, as positive numbers: { ref, dex, move }.
 * Plates weigh it down first, then what lightens every STAT, then one STAT, then what lifts one altogether.
 * A suit carries one Combat Weave to a STAT (Item Compendium Ch03): of several cut for the same one, the best counts.
 * A Servo Combat Weave only works while the wearer's helmet has a Neuro-port (`ctx.neuroPort`).
 */
export function armorPenalties(armor, upgrades = [], ctx = {}) {
  const base = Math.abs(Number(armor?.system?.penalty) || 0);
  const out = { ref: base, dex: base, move: base };
  const mods = upgrades.map(armorModOf).filter(Boolean);
  mods.filter((m) => m.plates).slice(0, PLATES.length).forEach((m, i) => {
    for (const s of PENALTY_STATS) out[s] += PLATES[i][s];
  });
  for (const m of mods.filter((x) => x.all)) for (const s of PENALTY_STATS) out[s] = Math.max(0, out[s] + m.all);
  for (const s of PENALTY_STATS) {
    const weaves = mods.filter((x) => x.pick && x.stat === s && (!x.needs || ctx[x.needs]));
    if (weaves.length) out[s] = Math.min(...weaves.map((m) => woven(out[s], m)));
  }
  for (const m of mods.filter((x) => PENALTY_STATS.includes(x.zero))) out[m.zero] = 0;
  return out;
}

const worn = (i) => i?.type === "armor" && i.system?.equipped === "equipped" && (i.system.isBodyLocation || i.system.isHeadLocation);
const fittedTo = (armor, byId) => (armor.system?.installedItems?.list ?? []).map((id) => byId.get(id)).filter((u) => u?.type === "itemUpgrade");

/**
 * A wearer's armor penalty per STAT: the worst of what they wear, as CPR takes it. `items`: their items as plain
 * data. Returns { ref, dex, move, changed } (positive numbers); `changed` says whether any worn armor has an
 * upgrade that touches the penalty (without one, CPR's own single number already says it all).
 */
export function wearerPenalties(items = []) {
  const list = [...items];
  const byId = new Map(list.map((i) => [idOf(i), i]));
  const out = { ref: 0, dex: 0, move: 0, changed: false };
  // A Neuro-port in any worn piece (it goes in the helmet) drives the suit's Servo Combat Weaves.
  const neuroPort = list.filter(worn).some((a) => fittedTo(a, byId).some((u) => armorModOf(u)?.neuralSlots));
  // The upper tiers of the Combat Weave line are fitted in the body armor and cover the helmet with it.
  const suit = list.filter(worn).flatMap((a) => fittedTo(a, byId)).filter((u) => armorModOf(u)?.suit);
  for (const armor of list.filter(worn)) {
    const own = fittedTo(armor, byId);
    const ups = [...own, ...suit.filter((u) => !own.includes(u))];
    if (ups.some((u) => {
      const m = armorModOf(u);
      return m && !m.neuralSlots;
    })) out.changed = true;
    const p = armorPenalties(armor, ups, { neuroPort });
    for (const s of PENALTY_STATS) out[s] = Math.max(out[s], p[s]);
  }
  return out;
}

/**
 * A new install list for an armor, with a third set of Superheavy Plates kept out (more sets do nothing, and
 * CPR would still count its SP).
 * @returns {{ list: string[], refused: object[] }}
 */
export function armorPlan(armor, list, resolve) {
  const had = new Set(armor.system?.installedItems?.list ?? []);
  const keep = [];
  const refused = [];
  let plates = list.filter((id) => had.has(id) && armorModOf(resolve(id))?.plates).length;
  for (const id of list) {
    const item = resolve(id);
    if (had.has(id) || !armorModOf(item)?.plates || plates < PLATES.length) {
      keep.push(id);
      if (!had.has(id) && armorModOf(item)?.plates) plates++;
    } else refused.push(item);
  }
  return { list: keep, refused };
}

/** The wearer's Neural Link among their items: installed neuralware that holds options. */
export function neuralLinkOf(items = [], body = []) {
  const list = [...items];
  const links = list.filter((i) => i.type === "cyberware" && i.system?.type === "neuralWare" && i.system?.isFoundational && (body ?? []).includes(idOf(i)));
  return links.find((i) => /neural link/i.test(i.name ?? "")) ?? links[0] ?? null;
}

/**
 * What to write so the wearer's Neural Link has the slots a worn Neuro-port gives it: an item update or null.
 * Its own slots are saved in a flag while it has more, and put back when the helmet comes off.
 */
export function neuralUpdate(items = [], body = []) {
  const list = [...items];
  const byId = new Map(list.map((i) => [idOf(i), i]));
  const add = list.filter(worn).reduce((n, a) => Math.max(n, ...fittedTo(a, byId).map((u) => Number(armorModOf(u)?.neuralSlots) || 0)), 0);
  // Any Neural Link carrying the flag, installed or not, so one taken out gets its own slots back.
  const flagged = list.filter((i) => i.type === "cyberware" && flagsOf(i)[SLOTS_BASE] !== undefined);
  const link = neuralLinkOf(list, body);
  for (const i of flagged) {
    if (link && idOf(i) === idOf(link) && add) continue;
    return { _id: idOf(i), "system.installedItems.slots": Number(flagsOf(i)[SLOTS_BASE]) || 0, [`flags.${MODULE_ID}.-=${SLOTS_BASE}`]: null };
  }
  if (!link || !add) return null;
  const own = flagsOf(link)[SLOTS_BASE];
  const base = own !== undefined ? Number(own) || 0 : Number(link.system?.installedItems?.slots) || 0;
  if ((Number(link.system?.installedItems?.slots) || 0) === base + add && own !== undefined) return null;
  return { _id: idOf(link), "system.installedItems.slots": base + add, [`flags.${MODULE_ID}.${SLOTS_BASE}`]: base };
}

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, flags: i.flags, system: i.system });

export const ArmorMods = {
  init() {
    Hooks.on("preUpdateItem", (item, changes) => {
      try {
        this.onPreUpdate(item, changes);
      } catch (err) {
        console.warn(`${MODULE_ID} | armor upgrades`, err);
      }
      return true;
    });
    const mine = (userId) => userId === game.user.id;
    Hooks.on("updateItem", (item, changes, options, userId) => {
      if (!mine(userId) || item.type !== "armor" || !item.parent?.items) return;
      const sys = changes?.system ?? {};
      const refit = sys.installedItems !== undefined || Object.keys(changes ?? {}).some((k) => k.startsWith("system.installedItems"));
      const touched = refit || "equipped" in sys || "system.equipped" in (changes ?? {});
      if (touched) this.after(item, { ask: refit }).catch((err) => console.warn(`${MODULE_ID} | armor upgrades`, err));
    });
    Hooks.on("deleteItem", (item, options, userId) => {
      if (mine(userId) && item.parent?.items && (item.type === "armor" || armorModOf(item))) this.syncNeural(item.parent).catch((err) => console.warn(`${MODULE_ID} | armor upgrades`, err));
    });
    Hooks.on("updateActor", (actor, changes, options, userId) => {
      if (mine(userId) && changes?.system?.installedItems !== undefined) this.syncNeural(actor).catch((err) => console.warn(`${MODULE_ID} | armor upgrades`, err));
    });
  },

  onPreUpdate(item, changes) {
    if (item?.type !== "armor") return;
    const change = listChange(changes);
    if (!change) return;
    const res = armorPlan(item, change.list, (id) => item.parent?.items?.get(id) ?? game.items?.get(id) ?? null);
    if (!res.refused.length) return;
    change.set(res.list);
    const size = res.refused.reduce((n, r) => n + (Number(r?.system?.size) || 0), 0);
    if (size && change.usedKey && typeof changes[change.usedKey] === "number") changes[change.usedKey] -= size;
    else if (size && typeof change.holder.usedSlots === "number") change.holder.usedSlots -= size;
    for (const r of res.refused) ui.notifications?.warn(L("NEONHUB.ArmorMods.ThirdPlates", { mod: r?.name ?? "", armor: item.name }));
  },

  /** An armor was put on, taken off or refitted: the Neural Link's slots, and (refitted) the STAT a new Combat Weave is cut for. */
  async after(armor, { ask = true } = {}) {
    const actor = armor.parent;
    if (!actor?.isOwner) return;
    await this.syncNeural(actor);
    if (!ask) return;
    for (const id of armor.system?.installedItems?.list ?? []) {
      const up = actor.items.get(id);
      const mod = armorModOf(up);
      if (mod?.pick && !mod.stat) await this.pickStat(up);
    }
  },

  async syncNeural(actor) {
    if (!actor?.items || !actor.isOwner) return false;
    const body = actor.system?.installedItems?.list;
    let n = 0;
    // One Neural Link at a time; a second pass puts back one that lost its helmet.
    for (let i = 0; i < 4; i++) {
      const update = neuralUpdate([...actor.items].map(plain), Array.isArray(body) ? body : []);
      if (!update) break;
      const link = actor.items.get(update._id);
      const slots = update["system.installedItems.slots"];
      if (link && (Number(link.system?.installedItems?.usedSlots) || 0) > slots) ui.notifications?.warn(L("NEONHUB.ArmorMods.NeuralOver", { link: link.name }));
      await actor.updateEmbeddedDocuments("Item", [update]);
      n++;
    }
    return n > 0;
  },

  /**
   * Ask which STAT a fitted Combat Weave is cut for (or take the one named).
   * @returns {Promise<string|null>} "ref", "dex" or "move"; null when nothing was picked
   */
  async pickStat(upgrade, stat = null) {
    if (!armorModOf(upgrade)?.pick) return null;
    const picked = stat ?? (await Compat.DialogV2.wait({
      window: { title: L("NEONHUB.ArmorMods.WeaveTitle", { mod: upgrade.name }) },
      content: `<p>${L("NEONHUB.ArmorMods.WeaveHint", { mod: esc(upgrade.name) })}</p>`,
      buttons: PENALTY_STATS.map((s) => ({ action: s, label: L(`NEONHUB.ArmorMods.Stat.${s}`) })),
      rejectClose: false
    }));
    if (!PENALTY_STATS.includes(picked)) return null;
    await upgrade.update({ [`flags.${MODULE_ID}.${WEAVE_STAT}`]: picked });
    return picked;
  },

  /** A wearer's armor penalty per STAT, as positive numbers: { ref, dex, move } (for other modules). */
  penalties(actor) {
    const out = { ref: 0, dex: 0, move: 0 };
    for (const s of PENALTY_STATS) {
      try {
        out[s] = Math.abs(Number(actor?.getArmorPenaltyMods?.(s)) || 0);
      } catch {
        out[s] = 0;
      }
    }
    return out;
  },

  /**
   * CPR asks an actor for its armor penalty on a STAT (`getArmorPenaltyMods`): while a worn armor has an upgrade
   * that touches the penalty, the answer is that STAT's own.
   */
  patch(proto = CONFIG.Actor?.documentClass?.prototype) {
    if (!proto || typeof proto.getArmorPenaltyMods !== "function" || proto[WRAPPED]) return false;
    proto[WRAPPED] = true;
    const own = proto.getArmorPenaltyMods;
    proto.getArmorPenaltyMods = function (stat, ...rest) {
      const out = own.call(this, stat, ...rest);
      try {
        if (!PENALTY_STATS.includes(stat) || !this.items) return out;
        const p = wearerPenalties([...this.items]);
        return p.changed ? (p[stat] ? -p[stat] : 0) : out;
      } catch (err) {
        console.warn(`${MODULE_ID} | armor upgrades`, err);
        return out;
      }
    };
    return true;
  }
};
