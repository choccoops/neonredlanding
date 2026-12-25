import { MODULE_ID, SYSTEM_ID } from "../constants.js";
import { Compat, Notify } from "../compat.js";
import { iconNow, neverCrit } from "./v13-data.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/** World setting: the V13_VERSION this world's copies were last brought up to. */
export const V13_SETTING = "v13Migration";
export const V13_VERSION = 1;
/** Cyberpunk RED's data model once its own 0.93 migration is done; ours waits for it. */
const SYSTEM_DATA_MODEL = 50;

const ours = (doc) => !!doc?.flags?.[MODULE_ID];
/** Cyberpunk RED's own crit rule: only a copy that still has it is changed, so a GM's own setting stays. */
const isDefault = (crit) => !crit || (!crit.override && (crit.threshold ?? 0) === 0 && (crit.count ?? 2) === 2 && (crit.bonus ?? 5) === 5);

/**
 * An icon's new path, or null when it's fine. A path in the system that's gone is broken for any item (Street Goods
 * carry no flag); one in the DLC module is only replaced on this module's items.
 */
function iconFix(img, mine) {
  const now = iconNow(img);
  return now !== img && (mine || img.startsWith("systems/")) ? now : null;
}

/**
 * What to change on a world's copy of one of this module's items, or null. The system's own migration brings
 * the rest (sources, the new fields) and repoints some icons to its DLC module, which this puts right.
 * @param {object} item - { name, type, img, flags, system }
 * @param {object|null} actor - who has it: a pack mook's own items carry no flag, the mook does
 */
export function v13Fix(item, actor = null) {
  const mine = ours(item) || ours(actor);
  const fix = {};
  const img = iconFix(item.img, mine);
  if (img) fix.img = img;
  if (!mine) return img ? fix : null;
  const crit = neverCrit(item);
  if (crit) {
    const now = crit.path.split(".").reduce((o, k) => o?.[k], item.system);
    if (isDefault(now)) fix[`system.${crit.path}`] = { ...crit.value };
  }
  return Object.keys(fix).length ? fix : null;
}

/** The items of this module's a world has, brought to Foundry V13 / Cyberpunk RED 0.93 once. */
export const V13Migration = {
  init() {
    game.settings.register(MODULE_ID, V13_SETTING, { scope: "world", config: false, type: Number, default: 0 });
  },

  /** The system's own migration of this world is still to come (or running): it writes whole items, so not at the same time. */
  get systemPending() {
    try {
      const v = parseInt(game.settings.get(SYSTEM_ID, "dataModelVersion"), 10);
      return Number.isFinite(v) && v < SYSTEM_DATA_MODEL;
    } catch {
      return false;
    }
  },

  async ready() {
    if (Compat.activeGM?.id !== game.user.id) return;
    if ((Number(game.settings.get(MODULE_ID, V13_SETTING)) || 0) >= V13_VERSION) return;
    if (this.systemPending) {
      console.log(`${MODULE_ID} | waiting for Cyberpunk RED's own migration; the 2070 items follow on the next load`);
      return;
    }
    const n = await this.migrate();
    await game.settings.set(MODULE_ID, V13_SETTING, V13_VERSION);
    if (n) Notify.info(L("NEONHUB.V13.Fixed", { count: n }));
  },

  /** GM: fix every copy in the sidebar, on actors and on unlinked tokens. Returns how many were changed. */
  async migrate() {
    if (!game.user.isGM) return 0;
    let n = 0;
    const loose = [...(game.items ?? [])].map((i) => ({ _id: i.id, ...v13Fix(i) })).filter((u) => Object.keys(u).length > 1);
    if (loose.length) {
      await CONFIG.Item.documentClass.updateDocuments(loose);
      n += loose.length;
    }
    for (const item of game.items ?? []) await this.effectIcons(item);
    const actors = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) actors.push(tok.actor);
    for (const actor of actors) {
      for (const item of actor.items ?? []) await this.effectIcons(item, actor);
      const updates = [...(actor.items ?? [])].map((i) => ({ _id: i.id, ...v13Fix(i, actor) })).filter((u) => Object.keys(u).length > 1);
      if (!updates.length) continue;
      try {
        await actor.updateEmbeddedDocuments("Item", updates);
        n += updates.length;
      } catch (err) {
        console.warn(`${MODULE_ID} | V13 items: ${actor.name}`, err);
      }
    }
    return n;
  },

  /** The same icons on an item's Active Effects (they show on the token). */
  async effectIcons(item, actor = null) {
    const mine = ours(item) || ours(actor);
    const updates = [...(item.effects ?? [])].map((e) => ({ _id: e.id, img: iconFix(e.img, mine) })).filter((u) => u.img);
    if (!updates.length) return;
    try {
      await item.updateEmbeddedDocuments("ActiveEffect", updates);
    } catch (err) {
      console.warn(`${MODULE_ID} | V13 effect icons: ${item.name}`, err);
    }
  }
};
