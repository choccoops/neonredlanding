import { MODULE_ID } from "../constants.js";
import { Compat } from "../compat.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/**
 * Attachments that hold other things (Item Compendium, Attachments & Mods): a Variable Scope Mount
 * adds 3 slots for scopes only, a Magrail Kit 2 slots for 1-slot attachments that don't change
 * capacity, a Smart Scope holds 2 Cybereye Options. Cyberpunk RED lets an upgrade hold installed
 * items like a weapon does, when its "installed items" is switched on and given slots: the pack
 * ships them that way, copies already in a world are brought up to date, and what goes into one is
 * checked against what it's for.
 *
 * What reads plain data is pure (the tests import it).
 */
export const HOLDER_SETTING = "holderMigration";
export const HOLDER_VERSION = 1;
export const HOLDERS = {
  "variable scope mount": { only: "scope", types: ["itemUpgrade"], slots: 3 },
  "magrail kit": { only: "oneSlot", types: ["itemUpgrade"], slots: 2 },
  "smart scope": { only: "cybereyeOption", types: ["cyberware"], slots: 2 }
};

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const text = (item) => `${item?.name ?? ""} ${String(item?.system?.description?.value ?? "").replace(/<[^>]+>/g, " ")}`;

/** What kind of holder an item is ({ only, types, slots }), or null. */
export function holderOf(item) {
  if (item?.type !== "itemUpgrade") return null;
  const flag = item.flags?.[MODULE_ID]?.holder;
  const byName = HOLDERS[norm(item.name)] ?? null;
  return flag ? { ...(byName ?? {}), ...flag, types: byName?.types ?? ["itemUpgrade"] } : byName;
}

/** Is this a scope or sight to look through or aim by (not the mount itself)? */
export const isScope = (item) => item?.type === "itemUpgrade" && /\b(scope|sight|optics?)\b/i.test(String(item.name ?? "")) && !/mount/i.test(String(item.name ?? ""));

/** Does this attachment change how much a gun holds? */
export const changesCapacity = (item) => /\b(magazine|drum|belt|capacity|autoloader|magwell)\b/i.test(text(item));

/**
 * Does an item fit a holder of this kind? "scope": a scope or sight; "oneSlot": a 1-slot weapon
 * attachment that doesn't change capacity (and isn't a holder itself); "cybereyeOption": a
 * cybereye option, not the eye.
 */
export function fitsHolder(only, item) {
  switch (only) {
    case "scope":
      return isScope(item);
    case "oneSlot":
      return item?.type === "itemUpgrade" && item.system?.type === "weapon" && Number(item.system?.size) <= 1 && !changesCapacity(item) && !holderOf(item);
    case "cybereyeOption":
      return item?.type === "cyberware" && item.system?.type === "cyberEye" && !item.system?.isFoundational;
    default:
      return true;
  }
}

/** What to change on a holder so it takes its items: an update ({ path: value }) or null when it's already right. */
export function holderFix(item) {
  const h = holderOf(item);
  if (!h) return null;
  const ii = item.system?.installedItems ?? {};
  const out = {};
  if (!ii.allowed) out["system.installedItems.allowed"] = true;
  if (JSON.stringify(ii.allowedTypes ?? []) !== JSON.stringify(h.types)) out["system.installedItems.allowedTypes"] = h.types;
  if ((Number(ii.slots) || 0) < h.slots) out["system.installedItems.slots"] = h.slots;
  return Object.keys(out).length ? out : null;
}

/** The installed list an update writes, and where to put a filtered one back. */
export function listChange(changes) {
  const flat = changes["system.installedItems"];
  if (Array.isArray(flat?.list)) return { list: flat.list, holder: flat, set: (l) => (flat.list = l) };
  if (Array.isArray(changes["system.installedItems.list"])) return { list: changes["system.installedItems.list"], holder: changes, usedKey: "system.installedItems.usedSlots", set: (l) => (changes["system.installedItems.list"] = l) };
  const nested = changes.system?.installedItems;
  if (Array.isArray(nested?.list)) return { list: nested.list, holder: nested, set: (l) => (nested.list = l) };
  return null;
}

/**
 * A new install list for a holder, with what doesn't belong taken out.
 * @param {object} holder - the holder item ({ type, name, flags, system })
 * @param {string[]} list - the ids being written
 * @param {(id: string) => object|null} resolve
 * @returns {{ list: string[], refused: object[] }}
 */
export function holderPlan(holder, list, resolve) {
  const h = holderOf(holder);
  if (!h) return { list, refused: [] };
  const had = new Set(holder.system?.installedItems?.list ?? []);
  const keep = [];
  const refused = [];
  for (const id of list) {
    const item = resolve(id);
    if (had.has(id) || !item || fitsHolder(h.only, item)) keep.push(id);
    else refused.push(item);
  }
  return { list: keep, refused };
}

export const Holders = {
  init() {
    game.settings.register(MODULE_ID, HOLDER_SETTING, { scope: "world", config: false, type: Number, default: 0 });
    // An older copy arriving on a sheet or in the sidebar.
    Hooks.on("preCreateItem", (item) => {
      const fix = holderFix(item);
      if (fix) item.updateSource(fix);
    });
    Hooks.on("preUpdateItem", (item, changes) => {
      const h = holderOf(item);
      const change = h ? listChange(changes) : null;
      if (!change) return true;
      const res = holderPlan(item, change.list, (id) => item.parent?.items?.get(id) ?? game.items?.get(id) ?? null);
      if (!res.refused.length) return true;
      change.set(res.list);
      const size = res.refused.reduce((n, r) => n + (Number(r.system?.size) || 0), 0);
      if (size && change.usedKey && typeof changes[change.usedKey] === "number") changes[change.usedKey] -= size;
      else if (size && typeof change.holder.usedSlots === "number") change.holder.usedSlots -= size;
      for (const r of res.refused) ui.notifications?.warn(L(`NEONHUB.Holders.Only.${h.only}`, { item: r.name, holder: item.name }));
      return true;
    });
  },

  async ready() {
    if (Compat.activeGM?.id !== game.user.id) return;
    if ((Number(game.settings.get(MODULE_ID, HOLDER_SETTING)) || 0) >= HOLDER_VERSION) return;
    const n = await this.migrate();
    await game.settings.set(MODULE_ID, HOLDER_SETTING, HOLDER_VERSION);
    if (n) ui.notifications?.info(L("NEONHUB.Holders.Fixed", { count: n }));
  },

  /** GM: give every holder attachment in the world its slots. Returns how many were changed. */
  async migrate() {
    if (!game.user.isGM) return 0;
    let n = 0;
    for (const item of game.items ?? []) {
      const fix = holderFix(item);
      if (!fix) continue;
      await item.update(fix);
      n++;
    }
    const actors = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) actors.push(tok.actor);
    for (const actor of actors) {
      const updates = [...(actor.items ?? [])].map((i) => ({ id: i.id, fix: holderFix(i) })).filter((u) => u.fix).map((u) => ({ _id: u.id, ...u.fix }));
      if (!updates.length) continue;
      try {
        await actor.updateEmbeddedDocuments("Item", updates);
        n += updates.length;
      } catch (err) {
        console.warn(`${MODULE_ID} | holder attachments: ${actor.name}`, err);
      }
    }
    return n;
  }
};
