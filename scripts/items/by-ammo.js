import { MODULE_ID } from "../constants.js";
import { listChange } from "./holders.js";

/**
 * Chrome that is one gun or another by what's loaded (Item Compendium, Cyberware): a Projectile Launch System
 * is a Rocket Launcher or a Grenade Launcher "by ammo". Cyberpunk RED keeps a weapon's class, damage and range
 * table on the weapon, so they're rewritten as the ammo goes in (CPR loads a gun by installing its ammo in it),
 * in the same update. Unloaded, it stays what it last was.
 *
 * What reads plain data is pure (the tests import it).
 */
/** Chrome flag: { <ammo variety>: { weaponType, damage, dvTable } }. */
export const BY_AMMO_FLAG = "byAmmo";

/** The book's pieces by name, for copies made before they carried the flag (a test keeps this in step with the pack). */
export const BY_AMMO = {
  "projectile launch system": {
    grenade: { weaponType: "grenadeLauncher", damage: "6d6", dvTable: "DV Grenade Launcher" },
    rocket: { weaponType: "rocketLauncher", damage: "8d6", dvTable: "DV Rocket Launcher" }
  }
};
const FIELDS = ["weaponType", "damage", "dvTable"];
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** What a piece of chrome is by its ammo ({ variety: { weaponType, damage, dvTable } }), or null. */
export function byAmmoOf(item) {
  if (item?.type !== "cyberware") return null;
  return item.flags?.[MODULE_ID]?.[BY_AMMO_FLAG] ?? BY_AMMO[norm(item.name)] ?? null;
}

/**
 * What to write on the chrome for the install list it's getting, pure.
 * @param {object} item - the chrome ({ type, name, flags, system })
 * @param {string[]} list - the installed ids being written
 * @param {(id: string) => object|null} resolve
 * @returns {object|null} { weaponType?, damage?, dvTable? }: only what changes; null when nothing does
 */
export function byAmmoUpdate(item, list, resolve) {
  const table = byAmmoOf(item);
  if (!table) return null;
  const ammo = (list ?? []).map(resolve).find((i) => i?.type === "ammo");
  const want = ammo ? table[String(ammo.system?.variety ?? "")] : null;
  if (!want) return null;
  const out = {};
  for (const f of FIELDS) if (want[f] !== undefined && item.system?.[f] !== want[f]) out[f] = want[f];
  return Object.keys(out).length ? out : null;
}

export const ByAmmo = {
  init() {
    Hooks.on("preUpdateItem", (item, changes) => {
      try {
        this.loading(item, changes);
      } catch (err) {
        console.warn(`${MODULE_ID} | chrome by its ammo`, err);
      }
      return true;
    });
  },

  /** Ammo is going into the chrome: what it then is goes along, in the same update. */
  loading(item, changes) {
    if (!byAmmoOf(item)) return false;
    const change = listChange(changes);
    if (!change) return false;
    const resolve = (id) => item.parent?.items?.get(id) ?? game.items?.get(id) ?? null;
    const update = byAmmoUpdate(item, change.list, resolve);
    if (!update) return false;
    const flat = change.holder === changes || changes["system.installedItems"] !== undefined;
    for (const [k, v] of Object.entries(update)) {
      if (flat) changes[`system.${k}`] = v;
      else changes.system[k] = v;
    }
    return true;
  }
};
