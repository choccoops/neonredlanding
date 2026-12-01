import { MODULE_ID } from "../constants.js";
import { isScope, listChange } from "./holders.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/**
 * Limits the sheet doesn't keep, said out loud (nothing is refused; the table decides):
 * - a piece of chrome has one Enhancement slot (Core Rules Ch09), which is also where its Operating System
 *   goes: a notice when a second upgrade goes into one piece (not for one that "doesn't count against its
 *   enhancements");
 * - a Compatibility Rail's slot only holds a scope: a notice when a weapon with one holds more non-scope
 *   attachments than its own slots take.
 *
 * What reads plain data is pure (the tests import it).
 */
const text = (item) => String(item?.system?.description?.value ?? "").replace(/<[^>]+>/g, " ");
const sizeOf = (item) => Number(item?.system?.size) || 0;

/** Does this upgrade take up its piece's Enhancement slot? */
export const takesEnhancementSlot = (item) => item?.type === "itemUpgrade" && !/doesn['’]t count against (?:its|their) enhancements/i.test(text(item));

/** Is this a Compatibility Rail? */
export const isRail = (item) => item?.type === "itemUpgrade" && /^compatibility rail\b/i.test(String(item.name ?? "").trim());

/**
 * The upgrades in a piece of chrome that share its one Enhancement slot, when a new one makes them more than one.
 * @param {object} chrome - the piece ({ type, system })
 * @param {string[]} list - the installed ids being written
 * @param {(id: string) => object|null} resolve
 * @returns {object[]} the upgrades (2 or more), or [] when there's nothing to say
 */
export function enhancementCrowd(chrome, list, resolve) {
  if (chrome?.type !== "cyberware") return [];
  const had = new Set(chrome.system?.installedItems?.list ?? []);
  const ups = list.map((id) => ({ id, item: resolve(id) })).filter((e) => takesEnhancementSlot(e.item));
  return ups.length > 1 && ups.some((e) => !had.has(e.id)) ? ups.map((e) => e.item) : [];
}

/**
 * The attachment that ends up in a Compatibility Rail's slot without being a scope: a weapon with a rail whose
 * non-scope attachments need more slots than the weapon has of its own.
 * @returns {object|null} the newest such attachment, or null
 */
export function railMisuse(weapon, list, resolve) {
  if (weapon?.type !== "weapon") return null;
  const had = new Set(weapon.system?.installedItems?.list ?? []);
  const items = list.map((id) => ({ id, item: resolve(id) })).filter((e) => e.item?.type === "itemUpgrade");
  if (!items.some((e) => isRail(e.item))) return null;
  const others = items.filter((e) => !isRail(e.item) && !isScope(e.item) && sizeOf(e.item) > 0);
  const need = others.reduce((n, e) => n + sizeOf(e.item), 0);
  const added = items.filter((e) => !had.has(e.id));
  if (!added.length || need <= (Number(weapon.system?.installedItems?.slots) || 0)) return null;
  return (others.filter((e) => !had.has(e.id)).at(-1) ?? others.at(-1))?.item ?? null;
}

export const FitNotices = {
  init() {
    Hooks.on("preUpdateItem", (item, changes) => {
      try {
        const change = item?.type === "cyberware" || item?.type === "weapon" ? listChange(changes) : null;
        if (change) {
          const resolve = (id) => item.parent?.items?.get(id) ?? game.items?.get(id) ?? null;
          const crowd = enhancementCrowd(item, change.list, resolve);
          if (crowd.length) ui.notifications?.warn(L("NEONHUB.FitNotices.Enhancements", { chrome: item.name, count: crowd.length, names: crowd.map((u) => u.name).join(", ") }));
          const stray = railMisuse(item, change.list, resolve);
          if (stray) ui.notifications?.warn(L("NEONHUB.FitNotices.Rail", { weapon: item.name, item: stray.name }));
        }
      } catch (err) {
        console.warn(`${MODULE_ID} | fit notices`, err);
      }
      return true;
    });
  }
};
