import { MODULE_ID } from "../constants.js";
import { baseTable, flagsOf } from "./range-mods.js";

/**
 * Capacity attachments (Item Compendium, Attachments & Mods: the Capacity Chart). An Extended, Drum, Belt Box
 * or Backpack Magazine adds rounds by the kind of weapon it's on, an Expanded Battery adds the Extended amount
 * in charges, a Kinetic Recycler halves what the gun holds. The chart's value is written on the attachment
 * itself as CPR's own magazine modifier (`system.modifiers.magazine`) once it's in a weapon, and cleared when
 * it comes out: CPR then loads, shows and gives back the rounds by itself.
 *
 * What reads plain data is pure (the tests import it).
 */
/** Upgrade flag: { column } for a magazine, { column: "extended", battery: true } for an Expanded Battery, { halve: true } for a Kinetic Recycler. */
export const CAP_FLAG = "capacityMod";

/** The Capacity Chart: rounds added, by weapon class and attachment (a test keeps it in step with the book and the pack). */
export const CAPACITY = {
  pistol: { extended: 6, drum: 18, beltBox: 38, backpack: 76 },
  smg: { extended: 10, drum: 20, beltBox: 40, backpack: 80 },
  crossbow: { extended: 5, drum: 11, beltBox: 19, backpack: 39 },
  shotgun: { extended: 4, drum: 12, beltBox: 24, backpack: 48 },
  assaultRifle: { extended: 10, drum: 25, beltBox: 50, backpack: 100 },
  machineGun: { extended: 20, drum: 40, beltBox: 80, backpack: 160 },
  sniperRifle: { extended: 4, drum: 8, beltBox: 16, backpack: 32 },
  grenadeLauncher: { extended: 2, drum: 4, beltBox: 8, backpack: 16 },
  rocketLauncher: { extended: 1, drum: 2, beltBox: 4, backpack: 8 }
};

/** The chart's row names as the book prints them. */
export const ROW_LABEL = {
  "pistol (all)": "pistol", "smg (all)": "smg", crossbow: "crossbow", shotgun: "shotgun", "assault rifle": "assaultRifle",
  "machine gun": "machineGun", "sniper rifle": "sniperRifle", "grenade launcher": "grenadeLauncher", "rocket launcher": "rocketLauncher"
};

/** The attachments by name, for copies made before they carried the flag. */
export const BY_NAME = {
  "extended magazine": { column: "extended" },
  "drum magazine": { column: "drum" },
  "belt box": { column: "beltBox" },
  "backpack magazine": { column: "backpack" },
  "expanded battery": { column: "extended", battery: true },
  "kinetic recycler": { halve: true }
};

const TYPE_ROW = {
  medPistol: "pistol", heavyPistol: "pistol", vHeavyPistol: "pistol", smg: "smg", heavySmg: "smg", shotgun: "shotgun",
  assaultRifle: "assaultRifle", sniperRifle: "sniperRifle", grenadeLauncher: "grenadeLauncher", rocketLauncher: "rocketLauncher"
};
// What a card's Class line calls the weapon, most specific first.
const CLASS_WORDS = [
  [/crossbow/i, "crossbow"], [/machine gun/i, "machineGun"], [/sniper rifle/i, "sniperRifle"], [/assault rifle/i, "assaultRifle"],
  [/grenade launcher/i, "grenadeLauncher"], [/rocket launcher|missile launcher/i, "rocketLauncher"], [/shotgun/i, "shotgun"],
  [/\bsmg\b|submachine/i, "smg"], [/pistol/i, "pistol"]
];
const CAPACITY_NAMES = /extended magazine|drum magazine|belt box|backpack magazine|expanded battery/i;

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const html = (weapon) => String(weapon?.system?.description?.value ?? "");
const words = (weapon) => html(weapon).replace(/<[^>]+>/g, " ");

/** What an upgrade does to a gun's capacity ({ column, battery?, halve?, name }), or null. */
export function capacityModOf(upgrade) {
  if (upgrade?.type !== "itemUpgrade") return null;
  const flag = flagsOf(upgrade)[CAP_FLAG] ?? BY_NAME[norm(upgrade.name)];
  return flag ? { ...flag, name: upgrade.name } : null;
}

/** A weapon card's Class line ("Exotic Very Heavy Pistol", "Crossbow • POWER"), or "". */
export const classLine = (weapon) => /<strong>Class:<\/strong>\s*([^<]*)/i.exec(html(weapon))?.[1]?.trim() ?? "";

/** Does the weapon run on a battery (a Microwaver, a Shrieker)? By its own words. */
export const isBatteryWeapon = (weapon) => /\bbatter(?:y|ies)\b/i.test(words(weapon));

/** What the weapon comes with, by its card. */
const builtIn = (weapon) => /<strong>Built-in:<\/strong>\s*([^<]*)/i.exec(html(weapon))?.[1] ?? "";

/**
 * The Capacity Chart row a weapon reads, or a reason key when it has none.
 * - Its card's Class line decides first (a crossbow typed as a bow, a machine gun typed as an assault rifle).
 * - An Exotic whose Class line names nothing on the chart has no row; nor does a plain bow, or the generic
 *   "Bow / Crossbow" (which doesn't say which it is).
 * - A battery weapon takes no magazine; an Expanded Battery reads the row of the weapon's own type.
 * @returns {{ row?: string, reason?: string }}
 */
export function capacityRow(weapon, { battery = false } = {}) {
  const s = weapon?.system ?? {};
  if (weapon?.type !== "weapon" || !s.isRanged) return { reason: "CapNoRow" };
  const byType = () => (s.weaponType === "assaultRifle" && /machine gun/i.test(baseTable(weapon)) ? "machineGun" : TYPE_ROW[s.weaponType] ?? null);
  if (battery) {
    if (!isBatteryWeapon(weapon)) return { reason: "CapNotBattery" };
    const row = byType();
    return row ? { row } : { reason: "CapNoRow" };
  }
  if (isBatteryWeapon(weapon)) return { reason: "CapBattery" };
  const line = classLine(weapon);
  const named = CLASS_WORDS.find(([re]) => re.test(line))?.[1];
  if (named) return { row: named };
  if (/exotic/i.test(line)) return { reason: "CapNoRow" };
  if (s.weaponType === "bow") {
    const name = String(weapon.name ?? "");
    return /crossbow/i.test(name) && !/\bbow\s*\/\s*crossbow/i.test(name) ? { row: "crossbow" } : { reason: "CapNoRow" };
  }
  const row = byType();
  return row ? { row } : { reason: "CapNoRow" };
}

/**
 * What an install-list change means for capacity attachments, like the range plan: { list, refused }.
 * One capacity attachment per weapon (one built in counts); one that has no row for this weapon stays out.
 */
export function capacityPlan(weapon, list, resolve) {
  const before = new Set(weapon.system?.installedItems?.list ?? []);
  const out = { list: [...list], refused: [] };
  const items = list.map((id) => ({ id, item: resolve(id) })).map((e) => ({ ...e, mod: capacityModOf(e.item) })).filter((e) => e.mod?.column);
  const fitted = items.filter((e) => before.has(e.id));
  for (const e of items.filter((x) => !before.has(x.id))) {
    let reason = null;
    let other = null;
    if (fitted.length) [reason, other] = ["CapOne", fitted[0].item];
    else if (CAPACITY_NAMES.test(builtIn(weapon))) [reason, other] = ["CapOne", { name: CAPACITY_NAMES.exec(builtIn(weapon))[0] }];
    else reason = capacityRow(weapon, { battery: !!e.mod.battery }).reason ?? null;
    if (reason) {
      out.refused.push({ item: e.item, reason, other });
      out.list.splice(out.list.indexOf(e.id), 1);
    } else fitted.push(e);
  }
  return out;
}

/**
 * The magazine modifier each capacity attachment in a weapon should carry: Map(id -> rounds). A magazine adds its
 * chart value; a Kinetic Recycler takes half of what the gun then holds (the half left is rounded up).
 */
export function capacityValues(weapon, list, resolve) {
  const out = new Map();
  const max = Number(weapon?.system?.magazine?.max) || 0;
  const items = (list ?? []).map((id) => ({ id, mod: capacityModOf(resolve(id)) })).filter((e) => e.mod);
  let add = 0;
  for (const e of items.filter((x) => x.mod.column)) {
    const { row } = capacityRow(weapon, { battery: !!e.mod.battery });
    const n = row ? CAPACITY[row]?.[e.mod.column] ?? 0 : 0;
    out.set(e.id, n);
    add += n;
  }
  let halved = false;
  for (const e of items.filter((x) => x.mod.halve)) {
    out.set(e.id, halved ? 0 : -Math.floor((max + add) / 2));
    halved = true;
  }
  return out;
}

/**
 * What to write so every capacity attachment among these items carries the right number: in a weapon its chart
 * value, loose 0. `items` is an owner's items as plain data ({ id, type, name, flags, system }).
 * @returns {object[]} item updates ({ _id, "system.modifiers.magazine": {...} })
 */
export function capacityUpdates(items = []) {
  const byId = new Map(items.map((i) => [i.id ?? i._id, i]));
  const resolve = (id) => byId.get(id) ?? null;
  const want = new Map();
  for (const w of items.filter((i) => i.type === "weapon")) {
    for (const [id, n] of capacityValues(w, w.system?.installedItems?.list ?? [], resolve)) want.set(id, n);
  }
  const updates = [];
  for (const i of items) {
    if (!capacityModOf(i)) continue;
    const id = i.id ?? i._id;
    const now = i.system?.modifiers?.magazine ?? {};
    const value = want.get(id) ?? 0;
    if ((Number(now.value) || 0) === value && (value === 0 || now.type === "modifier")) continue;
    updates.push({ _id: id, "system.modifiers.magazine": { type: "modifier", value, isSituational: false, onByDefault: false } });
  }
  return updates;
}

/** A weapon holding more than it now can (a Kinetic Recycler went in loaded): { value, surplus } or null. */
export function overfull(weapon, total) {
  const mag = weapon?.system?.magazine ?? {};
  const cap = Math.max(0, (Number(mag.max) || 0) + (Number(total) || 0));
  const value = Number(mag.value) || 0;
  return value > cap ? { value: cap, surplus: value - cap } : null;
}

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, flags: i.flags, system: i.system });

export const Capacity = {
  _busy: new Map(),

  /** Bring an owner's capacity attachments up to date (the one who changed the weapon does it). One at a time per owner. */
  sync(actor) {
    if (!actor?.items || !actor.isOwner) return Promise.resolve(0);
    const next = (this._busy.get(actor.id) ?? Promise.resolve()).catch(() => {}).then(() => this._sync(actor));
    this._busy.set(actor.id, next);
    return next;
  },

  async _sync(actor) {
    const items = [...actor.items].map(plain);
    const updates = capacityUpdates(items);
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
    // A gun that now holds less than is in it: the rest goes back to the ammo it was loaded from.
    const back = [];
    for (const w of [...actor.items].filter((i) => i.type === "weapon")) {
      const halves = (w.system?.installedItems?.list ?? []).map((id) => actor.items.get(id)).filter((u) => capacityModOf(u)?.halve);
      if (!halves.length) continue;
      const total = (w.system.installedItems.list ?? []).map((id) => actor.items.get(id)).reduce((n, u) => n + (u?.type === "itemUpgrade" ? Number(u.system?.modifiers?.magazine?.value) || 0 : 0), 0);
      const over = overfull(w, total);
      if (!over) continue;
      back.push({ _id: w.id, "system.magazine.value": over.value });
      const ammo = w.system?.loadedAmmo;
      if (ammo?.id && actor.items.get(ammo.id)) back.push({ _id: ammo.id, "system.amount": (Number(ammo.system?.amount) || 0) + over.surplus });
    }
    if (back.length) await actor.updateEmbeddedDocuments("Item", back);
    return updates.length;
  },

  /** GM: every character's and token's capacity attachments (for worlds that had them fitted before this). */
  async migrate() {
    if (!game.user.isGM) return 0;
    let n = 0;
    const actors = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) actors.push(tok.actor);
    for (const actor of actors) {
      try {
        n += await this._sync(actor);
      } catch (err) {
        console.warn(`${MODULE_ID} | capacity attachments: ${actor.name}`, err);
      }
    }
    return n;
  }
};
