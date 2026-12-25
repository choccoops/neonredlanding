import { MODULE_ID, countsAs } from "../constants.js";
import { Compat, Notify } from "../compat.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/**
 * Chrome that comes with options already in it (Item Compendium, Cyberware): a pair of Oracle Cybereyes has
 * Color Shift and Image Enhance fixed in, an N-Tech Barrage Cyberarm its Projectile Launch System. When such a
 * piece lands on a character, each fixed option is added from the compendium and installed in it at no
 * Humanity Loss and no slot, once (the piece is marked, so moving it to another sheet doesn't add them again).
 * A piece sold as a pair gets one of each: the one item stands for both.
 * An entry may instead be { name, type?, size?, humanityLoss? }: a piece fitted as the compendium's own is, taking
 * its slots and carrying its Humanity Loss (Cyberpunk RED adds that to its host's when the host is installed), unless
 * the entry says otherwise; type "itemUpgrade" for an Enhancement. Corpochrome is sold so (a Militech Cannonade's
 * Popup Shotgun, a Zetatech Superarmor's Para Bellum).
 *
 * What reads plain data is pure (the tests import it).
 */
export const BUILTINS_SETTING = "builtInsMigration";
export const BUILTINS_VERSION = 1;
/** Chrome flag: the options fixed in it, by their compendium names. */
export const BUILTINS_FLAG = "builtIns";
/** Chrome flag: its fixed options were added. */
export const DONE_FLAG = "builtInsDone";
/** Option flag: the id of the piece it came fixed in. */
export const OF_FLAG = "builtInOf";
const ITEMS_PACK = `${MODULE_ID}.items-2070`;

/** The book's pieces by name, for copies made before they carried the flag (a test keeps this in step with the pack). */
export const BUILT_INS = {
  "hausstock-w arms": ["Gorilla Arm", "Reinforced Cyberlimb Upgrade"],
  "cockatrice optics": ["Color Shift", "Image Enhance", "Low Light / Infrared / UV"],
  "oracle cybereyes": ["Color Shift", "Image Enhance"],
  xtremsight: ["MicroOptics", "Opti-Zoom", "TeleOptics"],
  "rocklin augmentics skydrivers": ["Jump Booster"],
  "wyzard romanova cyberlegs": ["Talon Foot"],
  "n-tech barrage cyberarm": ["Projectile Launch System"],
  "neo-soviet cyberarm": ["Standard Hand"]
};

const norm = (s) => String(s ?? "").replace(/[‘’`]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
const flagsOf = (doc) => doc?.flags?.[MODULE_ID] ?? {};
/** A fixed option's compendium name, and its item type. */
export const builtInName = (entry) => (typeof entry === "string" ? entry : entry?.name ?? "");
const builtInType = (entry) => (typeof entry === "string" ? "cyberware" : entry?.type ?? "cyberware");

/** The options fixed in a piece of chrome (compendium names), or []. */
export function builtInsOf(item) {
  if (item?.type !== "cyberware") return [];
  const flag = flagsOf(item)[BUILTINS_FLAG];
  return Array.isArray(flag) ? flag : BUILT_INS[norm(countsAs(item))] ?? [];
}

/**
 * Which fixed options a piece still lacks, pure. `installed`: what's in it now ({ name, flags }).
 * A piece already marked lacks none (its owner may have pulled one on purpose).
 */
export function missingBuiltIns(item, installed = []) {
  const want = builtInsOf(item);
  if (!want.length || flagsOf(item)[DONE_FLAG]) return [];
  const have = new Set(installed.map((i) => norm(i?.name)));
  return want.filter((n) => !have.has(norm(builtInName(n))));
}

/**
 * A fixed option as it goes into its piece: the compendium's item at no Humanity Loss, no slot and no price; one
 * fitted as it is ({ name } entry) keeps its own slots and Humanity Loss, or takes the entry's.
 */
export function builtInData(model, hostId, entry = null) {
  const fitted = !!entry && typeof entry === "object";
  const data = JSON.parse(JSON.stringify(model));
  delete data._id;
  delete data._key;
  delete data.folder;
  delete data.ownership;
  data.system = data.system ?? {};
  data.system.size = fitted ? Number(entry.size ?? data.system.size) || 0 : 0;
  if (data.type !== "itemUpgrade") data.system.humanityLoss = fitted ? { ...(entry.humanityLoss ?? data.system.humanityLoss ?? { static: 0, roll: "0" }) } : { static: 0, roll: "0" };
  data.system.price = { ...(data.system.price ?? {}), market: 0 };
  if (data.system.installedItems) data.system.installedItems = { ...data.system.installedItems, list: [], usedSlots: 0 };
  data.flags = { ...(data.flags ?? {}), [MODULE_ID]: { ...(data.flags?.[MODULE_ID] ?? {}), [OF_FLAG]: hostId } };
  return data;
}

/** Fixed options that belong to a piece but aren't in its list (an install that got lost): their ids. */
export function strayBuiltIns(item, items = []) {
  const list = new Set(item?.system?.installedItems?.list ?? []);
  const id = item?.id ?? item?._id;
  return [...items].filter((i) => flagsOf(i)[OF_FLAG] === id && !list.has(i.id ?? i._id) && ![...items].some((h) => (h.system?.installedItems?.list ?? []).includes(i.id ?? i._id))).map((i) => i.id ?? i._id);
}

export const BuiltIns = {
  _busy: new Map(),

  init() {
    game.settings.register(MODULE_ID, BUILTINS_SETTING, { scope: "world", config: false, type: Number, default: 0 });
    Hooks.on("createItem", (item, options, userId) => {
      if (userId !== game.user.id || !item.parent?.items || !builtInsOf(item).length) return;
      this.add(item).catch((err) => console.warn(`${MODULE_ID} | built-in options: ${item.name}`, err));
    });
    // A character made with the piece already in (a mook from a compendium).
    Hooks.on("createActor", (actor, options, userId) => {
      if (userId !== game.user.id) return;
      for (const item of [...(actor.items ?? [])].filter((i) => builtInsOf(i).length)) this.add(item).catch((err) => console.warn(`${MODULE_ID} | built-in options: ${item.name}`, err));
    });
  },

  /** Give a piece of chrome on a sheet its fixed options. Returns how many were added. One piece at a time per owner. */
  add(item) {
    const actor = item?.parent;
    if (!actor?.items || !actor.isOwner) return Promise.resolve(0);
    const next = (this._busy.get(actor.id) ?? Promise.resolve()).catch(() => {}).then(() => this._add(actor, item.id));
    this._busy.set(actor.id, next);
    return next;
  },

  async _add(actor, id) {
    const item = actor.items.get(id);
    if (!item) return 0;
    const inside = (item.system?.installedItems?.list ?? []).map((x) => actor.items.get(x)).filter(Boolean);
    const stray = strayBuiltIns(item, [...actor.items]);
    const names = missingBuiltIns(item, [...inside, ...stray.map((x) => actor.items.get(x))]);
    const pack = game.packs?.get(ITEMS_PACK);
    const created = [];
    if (names.length && pack) {
      const index = [...(await pack.getIndex())];
      const data = [];
      for (const want of names) {
        const name = builtInName(want);
        const entry = index.find((e) => e.type === builtInType(want) && norm(e.name) === norm(name));
        const doc = entry ? await pack.getDocument(entry._id) : null;
        if (!doc) {
          console.warn(`${MODULE_ID} | built-in options: ${name} isn't in the Item Compendium`);
          continue;
        }
        data.push(builtInData(typeof doc.toObject === "function" ? doc.toObject() : doc, item.id, want));
      }
      // Plain items: nothing inside them to copy, and never stacked onto one the character already has.
      // Made through Foundry itself, not the actor's own create: with a mook sheet open, Cyberpunk RED treats
      // everything created that way as dragged onto the sheet, and asks to install each option (or deletes it).
      if (data.length) {
        const cls = typeof CONFIG === "undefined" ? null : CONFIG.Item?.documentClass;
        created.push(...(typeof cls?.createDocuments === "function"
          ? await cls.createDocuments(data, { parent: actor })
          : await actor.createEmbeddedDocuments("Item", data, { createInstalled: false, CPRsplitStack: true, cprSkipMookAutoInstall: true })));
      }
    }
    // Only what's really there: an option something else removed meanwhile isn't listed.
    const ids = [...created.map((c) => c.id ?? c._id).filter((x) => x && actor.items.get(x)), ...stray];
    const done = !!flagsOf(item)[DONE_FLAG];
    if (!ids.length && (done || !builtInsOf(item).length)) return 0;
    // The piece as it is now: CPR may have written its list meanwhile.
    const list = [...(actor.items.get(id)?.system?.installedItems?.list ?? [])];
    const all = [...list, ...ids.filter((x) => !list.includes(x))];
    const update = { _id: id, "system.installedItems.list": all, [`flags.${MODULE_ID}.${DONE_FLAG}`]: true };
    // Pieces fitted with their own slots take them, as Cyberpunk RED counts its installs.
    const used = all.reduce((n, x) => n + (Number(actor.items.get(x)?.system?.size) || 0), 0);
    if (used !== (Number(actor.items.get(id)?.system?.installedItems?.usedSlots) || 0)) update["system.installedItems.usedSlots"] = used;
    await actor.updateEmbeddedDocuments("Item", [update]);
    return created.length;
  },

  async ready() {
    if (Compat.activeGM?.id !== game.user.id) return;
    if ((Number(game.settings.get(MODULE_ID, BUILTINS_SETTING)) || 0) >= BUILTINS_VERSION) return;
    const n = await this.migrate();
    await game.settings.set(MODULE_ID, BUILTINS_SETTING, BUILTINS_VERSION);
    if (n) Notify.info(L("NEONHUB.BuiltIns.Fixed", { count: n }));
  },

  /** GM: every character's chrome that comes with fixed options and hasn't got them. Returns how many options were added. */
  async migrate() {
    if (!game.user.isGM) return 0;
    let n = 0;
    const actors = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) actors.push(tok.actor);
    for (const actor of actors) {
      for (const item of [...(actor.items ?? [])].filter((i) => builtInsOf(i).length)) {
        try {
          n += await this._add(actor, item.id);
        } catch (err) {
          console.warn(`${MODULE_ID} | built-in options: ${actor.name} / ${item.name}`, err);
        }
      }
    }
    return n;
  }
};
