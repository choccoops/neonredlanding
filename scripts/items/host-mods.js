import { MODULE_ID } from "../constants.js";
import { Compat } from "../compat.js";
import { DELETE, flagsOf } from "./range-mods.js";
import { writeSets } from "./weapon-mods.js";
import { switchesOn } from "./switches.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * Attachments that rewrite the weapon they go in (Item Compendium, Attachments & Mods): a Reinforced String or
 * a Rechamber adds a damage die up to a cap, Rapid Fire a point of ROF, a Sawn Off or a Folding Structure makes
 * it concealable, a Chainsaw Grip two-handed, a Melee Range Modification changes what the handle allows. The
 * weapon's own numbers are saved on it (flags.cpr-neon-hub.hostBase) the first time one changes them, and put
 * back when the last attachment that changed them comes out. A Rebuild Reduction makes the Rebuild beside it a
 * 1-slot attachment while it's in.
 *
 * A Sawn Off never makes a weapon with Upsized Power concealable, fitted beside it or among the weapon's own mods
 * (Item Compendium, Chapter 02).
 *
 * A Folding Structure only makes its weapon concealable while it's folded: that's a switch Neon Combat Manager
 * keeps on the weapon ("folded", see switches.js), and the weapon is rewritten when it's flipped. Where nothing
 * keeps switches, fitted is folded.
 *
 * What reads plain data is pure (the tests import it).
 */
/** Upgrade flag: what it does to its weapon (see HOST_MODS). */
export const HOST_FLAG = "hostMod";
/** Weapon flag: its own damage, rof, handsReq, concealable or dvTable, for each of those an attachment changed. */
export const HOST_BASE = "hostBase";
/** Upgrade flag: the handle a Melee Range Modification is cut to. */
export const RANGE_OPTION = "meleeRange";
/** Upgrade flag (a Rebuild): its own slot size, while a Rebuild Reduction has it at 1. */
export const SIZE_BASE = "sizeBase";

const MELEE = ["lightMelee", "medMelee", "heavyMelee", "vHeavyMelee"];
const SHELLS = ["shotgunShell", "shotgunSlug"];

/** The book's attachments by name, for copies made before they carried the flag (a test keeps this in step with the pack). */
export const HOST_MODS = {
  "reinforced string": { dice: { add: 1, max: 5 }, hands: 2, fits: "bow" },
  "shotgun rechamber": { dice: { add: 1, max: 5 }, hands: 2, fits: "shells" },
  "sniper rifle rechamber": { dice: { add: 1, max: 6 }, fits: "sniperRifle" },
  "rapid fire": { rof: { add: 1, max: 2 } },
  "sawn off": { concealable: true, notWith: ["upsized power"] },
  "chainsaw grip": { hands: 2 },
  "folding structure": { concealable: true, switch: "folded", notWith: ["drum magazine", "belt box"] },
  "melee range modification": { meleeRange: true, fits: "melee" },
  "rebuild reduction": { rebuildSize: 1 }
};

/** A Melee Range Modification's handles: what each does, and which weapons take it. */
export const MELEE_RANGE = {
  throwing: { types: ["lightMelee", "medMelee"], dvTable: "DV Shortbow" },
  short: { types: MELEE },
  long: { types: MELEE, concealable: false },
  veryLong: { types: MELEE, concealable: false, rof: 1, dvTable: "DV Bow" },
  chain: { types: ["lightMelee", "medMelee"] }
};

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const FIELDS = { damage: "system.damage", rof: "system.rof", handsReq: "system.handsReq", concealable: "system.concealable.concealable", dvTable: "system.dvTable" };
const read = (weapon, field) => FIELDS[field].split(".").reduce((o, k) => o?.[k], weapon);

/** What an upgrade does to its weapon ({ dice, rof, hands, concealable, meleeRange, rebuildSize, fits, name }), or null. */
export function hostModOf(upgrade) {
  if (upgrade?.type !== "itemUpgrade") return null;
  const byName = HOST_MODS[norm(upgrade.name)];
  const flag = flagsOf(upgrade)[HOST_FLAG] ?? byName;
  // A copy flagged before its attachment waited on a switch, or stood aside for another, still does.
  return flag ? { ...(byName?.switch ? { switch: byName.switch } : {}), ...(byName?.notWith ? { notWith: byName.notWith } : {}), ...flag, name: upgrade.name, option: flagsOf(upgrade)[RANGE_OPTION] ?? null } : null;
}

/** Is this one of the Rebuilds (Power, Smart, Tech)? */
export const isRebuild = (item) => item?.type === "itemUpgrade" && (!!flagsOf(item).rebuild2070 || /\b(?:power|smart|tech) rebuild\b/i.test(String(item.name ?? "")));

/** Is this the kind of weapon the attachment is for? One that isn't changes nothing on it. */
export function hostFits(weapon, mod) {
  const s = weapon?.system ?? {};
  switch (mod?.fits) {
    case "bow":
      return s.weaponType === "bow";
    case "shells":
      return [...(s.ammoVariety ?? [])].some((a) => SHELLS.includes(a));
    case "sniperRifle":
      return s.weaponType === "sniperRifle";
    case "melee":
      return !s.isRanged && MELEE.includes(s.weaponType);
    default:
      return true;
  }
}

/** The mods a weapon comes with, as its card lists them ("Mods: Upsized Power"), by name. */
export function ownMods(weapon) {
  const m = /<strong>Mods:<\/strong>\s*([^<]*)/i.exec(String(weapon?.system?.description?.value ?? ""));
  return m ? m[1].split(/,\s*/).map(norm).filter(Boolean) : [];
}

/** The handles a weapon's Melee Range Modification can be cut to. */
export const meleeRangeOptions = (weapon) => Object.entries(MELEE_RANGE).filter(([, o]) => o.types.includes(weapon?.system?.weaponType)).map(([k]) => k);

/** Damage with dice added up to a cap; a weapon already at or over the cap keeps its own. Dice that drop their lowest still do. */
export function addDice(damage, { add = 0, max = Infinity } = {}) {
  const m = /^\s*(\d+)d6(dl\d+)?\s*$/i.exec(String(damage ?? ""));
  if (!m) return damage;
  const n = Number(m[1]);
  return `${Math.max(n, Math.min(max, n + add))}d6${(m[2] ?? "").toLowerCase()}`;
}

/** The weapon's own value of a field: what was saved when an attachment changed it, else what it has. */
export function hostBase(weapon, field) {
  const saved = flagsOf(weapon)[HOST_BASE];
  return saved && saved[field] !== undefined ? saved[field] : read(weapon, field);
}

/**
 * What an install-list change does to the weapon itself, like the range plan: { list, refused, sets, misfits, barred }.
 * `sets` are update paths (DELETE removes a flag); `misfits` are attachments that are in but change nothing here;
 * `barred`, those that change nothing beside another (`other`, by name: a Sawn Off beside Upsized Power).
 * `switches`: the ids of the weapon's switches that are on (switches.js), or null where nothing keeps switches.
 */
export function hostPlan(weapon, list, resolve, switches = null) {
  const before = new Set(weapon.system?.installedItems?.list ?? []);
  const out = { list: [...list], refused: [], sets: {}, misfits: [], barred: [] };
  let items = list.map((id) => ({ id, item: resolve(id) })).map((e) => ({ ...e, mod: hostModOf(e.item) }));
  // A Rebuild Reduction works on the Rebuild that's in the weapon: without one it has nothing to do.
  for (const e of items.filter((x) => x.mod?.rebuildSize && !before.has(x.id))) {
    if (items.some((x) => isRebuild(x.item))) continue;
    out.refused.push({ item: e.item, reason: "NeedsRebuild", other: null });
    out.list.splice(out.list.indexOf(e.id), 1);
  }
  items = items.filter((e) => e.mod && out.list.includes(e.id));
  const names = new Set([...list.map((id) => norm(resolve(id)?.name)), ...ownMods(weapon)]);

  const want = Object.fromEntries(Object.keys(FIELDS).map((f) => [f, hostBase(weapon, f)]));
  for (const { item, mod, id } of items) {
    if (!hostFits(weapon, mod)) {
      if (!before.has(id)) out.misfits.push(item);
      continue;
    }
    if (mod.dice) want.damage = addDice(want.damage, mod.dice);
    if (mod.rof) want.rof = Math.max(Number(want.rof) || 0, Math.min(mod.rof.max, (Number(want.rof) || 0) + mod.rof.add));
    if (mod.hands) want.handsReq = Math.max(Number(want.handsReq) || 0, mod.hands);
    const folded = !mod.switch || switches === null || switches.includes(mod.switch);
    const barred = (mod.notWith ?? []).some((n) => names.has(n));
    if (mod.concealable && folded && !barred) want.concealable = true;
    // A Sawn Off going into a weapon with Upsized Power changes nothing: said as it goes in.
    if (mod.concealable && barred && !mod.switch && !before.has(id)) out.barred.push({ item, other: mod.notWith.find((n) => names.has(n)) });
  }
  // A long handle wins over anything that would make the weapon concealable.
  for (const { mod } of items) {
    const handle = mod.meleeRange && hostFits(weapon, mod) ? MELEE_RANGE[mod.option] : null;
    if (!handle || !handle.types.includes(weapon.system?.weaponType)) continue;
    if (handle.concealable === false) want.concealable = false;
    if (handle.rof) want.rof = handle.rof;
    if (handle.dvTable) want.dvTable = handle.dvTable;
  }

  const saved = flagsOf(weapon)[HOST_BASE] ?? null;
  const keep = {};
  for (const [field, path] of Object.entries(FIELDS)) {
    const base = hostBase(weapon, field);
    if (want[field] !== read(weapon, field) && want[field] !== undefined) out.sets[path] = want[field];
    if (want[field] !== base && base !== undefined) keep[field] = base;
  }
  if (!Object.keys(keep).length) {
    if (saved) out.sets[`flags.${MODULE_ID}.${HOST_BASE}`] = DELETE;
    return out;
  }
  for (const field of Object.keys(FIELDS)) {
    if (field in keep && saved?.[field] === undefined) out.sets[`flags.${MODULE_ID}.${HOST_BASE}.${field}`] = keep[field];
    else if (!(field in keep) && saved?.[field] !== undefined) out.sets[`flags.${MODULE_ID}.${HOST_BASE}.${field}`] = DELETE;
  }
  return out;
}

/**
 * What to write so every Rebuild among these items has the right slot size: 1 beside a Rebuild Reduction, its
 * own otherwise, with the weapon's used slots moved by the difference. `items`: an owner's items as plain data.
 * @returns {object[]} item updates
 */
export function rebuildUpdates(items = []) {
  const byId = new Map(items.map((i) => [i.id ?? i._id, i]));
  const hostOf = (id) => items.find((i) => i.type === "weapon" && (i.system?.installedItems?.list ?? []).includes(id)) ?? null;
  const updates = [];
  const used = new Map();
  for (const r of items.filter(isRebuild)) {
    const id = r.id ?? r._id;
    const host = hostOf(id);
    const reduced = !!host && (host.system.installedItems.list ?? []).some((x) => hostModOf(byId.get(x))?.rebuildSize);
    const own = flagsOf(r)[SIZE_BASE];
    const size = Number(r.system?.size) || 0;
    if (reduced && own === undefined && size > 1) {
      updates.push({ _id: id, "system.size": 1, [`flags.${MODULE_ID}.${SIZE_BASE}`]: size });
      used.set(host, (used.get(host) ?? 0) - (size - 1));
    } else if (!reduced && own !== undefined) {
      updates.push({ _id: id, "system.size": Number(own) || size, [`flags.${MODULE_ID}.-=${SIZE_BASE}`]: null });
      if (host) used.set(host, (used.get(host) ?? 0) + ((Number(own) || size) - size));
    }
  }
  for (const [host, delta] of used) {
    if (delta) updates.push({ _id: host.id ?? host._id, "system.installedItems.usedSlots": Math.max(0, (Number(host.system.installedItems.usedSlots) || 0) + delta) });
  }
  return updates;
}

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, flags: i.flags, system: i.system });

export const HostMods = {
  /** Update option: this update already carries the weapon's changes (weapon-mods.js reads the same one). */
  DONE: `${MODULE_ID}.rangeMods`,

  /** After a weapon's attachments changed: its Rebuild's size, and the handle a new Melee Range Modification is cut to. */
  async after(weapon) {
    const actor = weapon?.parent;
    if (!actor?.items || !actor.isOwner) return;
    const updates = rebuildUpdates([...actor.items].map(plain));
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates, { [this.DONE]: true });
    for (const id of weapon.system?.installedItems?.list ?? []) {
      const up = actor.items.get(id);
      const mod = hostModOf(up);
      if (mod?.meleeRange && !mod.option && hostFits(weapon, mod)) await this.pickMeleeRange(up);
    }
  },

  /** An owner's Rebuilds, with no weapon in particular (after a delete, or for worlds that had one fitted before this). */
  async syncRebuilds(actor) {
    if (!actor?.items || !actor.isOwner) return 0;
    const updates = rebuildUpdates([...actor.items].map(plain));
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates, { [this.DONE]: true });
    return updates.length;
  },

  /**
   * Write what the weapon's attachments make of it now (after a handle was picked or a switch flipped, or to repair one).
   * `flipped`: { id: on } for a switch that was just flipped.
   */
  async apply(weapon, flipped = null) {
    const actor = weapon?.parent;
    const resolve = (id) => actor?.items?.get(id) ?? game.items?.get(id) ?? null;
    const res = hostPlan(weapon, [...(weapon.system?.installedItems?.list ?? [])], resolve, switchesOn(actor, weapon.id, flipped));
    if (!Object.keys(res.sets).length) return false;
    const update = writeSets({ _id: weapon.id }, res.sets);
    if (actor) await actor.updateEmbeddedDocuments("Item", [update], { [this.DONE]: true });
    else await weapon.update(update, { [this.DONE]: true });
    return true;
  },

  /**
   * Ask which handle a fitted Melee Range Modification is cut to (or take the one named), and change the weapon.
   * @returns {Promise<string|null>} the handle, or null when it isn't in a melee weapon or nothing was picked
   */
  async pickMeleeRange(upgrade, option = null) {
    const actor = upgrade?.parent;
    const weapon = actor ? [...actor.items].find((i) => i.type === "weapon" && (i.system?.installedItems?.list ?? []).includes(upgrade.id)) : null;
    if (!hostModOf(upgrade)?.meleeRange || !weapon) return null;
    const choices = meleeRangeOptions(weapon);
    if (!choices.length) return null;
    const picked = option ?? (await Compat.DialogV2.wait({
      window: { title: L("NEONHUB.HostMods.RangeTitle", { weapon: weapon.name }) },
      content: `<p>${L("NEONHUB.HostMods.RangeHint", { weapon: esc(weapon.name) })}</p>`,
      buttons: choices.map((c) => ({ action: c, label: L(`NEONHUB.HostMods.Range.${c}`) })),
      rejectClose: false
    }));
    if (!picked || !choices.includes(picked)) return null;
    await upgrade.update({ [`flags.${MODULE_ID}.${RANGE_OPTION}`]: picked });
    await this.apply(weapon);
    return picked;
  },

  /** One of a weapon's switches was flipped (Neon Combat Manager's hook): rewrite the weapon if an attachment waits on it. */
  async onSwitch(actor, weapon, id, on) {
    if (weapon?.type !== "weapon" || !actor?.isOwner) return false;
    const waits = (weapon.system?.installedItems?.list ?? []).some((x) => hostModOf(actor.items?.get(x))?.switch === id);
    return waits ? this.apply(weapon, { [id]: !!on }) : false;
  }
};
