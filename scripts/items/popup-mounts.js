import { MODULE_ID, countsAs } from "../constants.js";
import { Compat } from "../compat.js";
import { listChange } from "./holders.js";
import { inBody } from "./chrome-armor.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));

/**
 * Chrome that holds a weapon its owner supplies (Item Compendium, Cyberware): a Popup Melee Weapon, a Popup
 * Ranged Weapon, and the cyberleg versions of both. Cyberpunk RED can't install a weapon in anything (only
 * cyberware, ammo, upgrades, cyberdecks and Programs are installable, and a piece's allowed types can't name
 * anything else), so the weapon stays an item of its own and the two are linked by flags: the mount's
 * `flags.cpr-neon-hub.popup` is the weapon's id, the weapon's `popupOf` the mount's.
 *
 * While linked the weapon is concealed and stays on its owner: marked concealable (what it was is kept, and put
 * back when the link goes), and a write that would leave it merely Owned keeps it Carried. Stowed is Carried,
 * drawn is Equipped; drawing and stowing are free, which is the table's to remember. The link goes when the
 * mount comes out of the body, or when either item is deleted.
 *
 * The mount's own limits are kept: one-handed; for a melee mount a Light, Medium or Heavy Melee Weapon (Very
 * Heavy with a Knee Mounting fitted); for a ranged mount a ranged weapon. A weapon outside them is refused with
 * a notice (a GM can link it anyway: `force`).
 *
 * When a mount goes into a body it asks which carried weapon it holds; the same question can be asked again
 * (`pick`), from Neon Combat Manager's Action HUD too.
 *
 * What reads plain data is pure (the tests import it).
 */
/** Chrome flag: { kind: "melee" | "ranged", limb: "arm" | "leg" }: it holds a weapon. */
export const MOUNT_FLAG = "popupMount";
/** Enhancement flag: { veryHeavy: true }: its mount takes a Very Heavy Melee Weapon. */
export const MOUNT_MOD_FLAG = "popupMountMod";
/** Chrome flag: the id of the weapon it holds. */
export const POPUP_FLAG = "popup";
/** Weapon flag: the id of the mount it's in. */
export const OF_FLAG = "popupOf";
/** Weapon flag: { concealable }: what it was before it went in. */
export const BASE_FLAG = "popupBase";

/** The book's mounts by name, for copies made before they carried the flag (a test keeps this in step with the pack). */
export const POPUP_MOUNTS = {
  "popup melee weapon": { kind: "melee", limb: "arm" },
  "popup melee weapon (cyberleg)": { kind: "melee", limb: "leg" },
  "popup ranged weapon": { kind: "ranged", limb: "arm" },
  "popup ranged weapon (cyberleg)": { kind: "ranged", limb: "leg" }
};
export const POPUP_MOUNT_MODS = { "knee mounting": { veryHeavy: true } };
const MELEE = ["lightMelee", "medMelee", "heavyMelee"];
const VERY_HEAVY = "vHeavyMelee";
const ADDED = `${MODULE_ID}PopupAdded`;
const REMOVED = `${MODULE_ID}PopupRemoved`;

const norm = (s) => String(s ?? "").replace(/[‘’`]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
const idOf = (i) => i?.id ?? i?._id;
const flagsOf = (doc) => doc?.flags?.[MODULE_ID] ?? {};
const listOf = (i) => i?.system?.installedItems?.list ?? [];

/** What a piece of chrome holds ({ kind, limb }), or null when it isn't a mount. */
export function popupMountOf(item) {
  if (item?.type !== "cyberware") return null;
  return flagsOf(item)[MOUNT_FLAG] ?? POPUP_MOUNTS[norm(countsAs(item))] ?? null;
}

/** Does a mount take a Very Heavy Melee Weapon (a Knee Mounting fitted to it)? `resolve`: id -> item. */
export function takesVeryHeavy(mount, resolve) {
  return listOf(mount).map(resolve).some((u) => u?.type === "itemUpgrade" && !!(flagsOf(u)[MOUNT_MOD_FLAG] ?? POPUP_MOUNT_MODS[norm(u.name)])?.veryHeavy);
}

/**
 * Why a weapon can't go in a mount, pure: a reason key, or null when it can.
 * @param {{ kind: string }} mount - popupMountOf of the chrome
 * @param {object} weapon - { type, system: { isRanged, weaponType, handsReq } }
 * @param {{ veryHeavy?: boolean }} options - a Knee Mounting is fitted
 */
export function mountRefuses(mount, weapon, { veryHeavy = false } = {}) {
  if (!mount) return "notMount";
  if (weapon?.type !== "weapon") return "notWeapon";
  const s = weapon.system ?? {};
  if ((Number(s.handsReq) || 1) > 1) return "twoHanded";
  if (mount.kind === "ranged") return s.isRanged ? null : "notRanged";
  if (s.isRanged) return "notMelee";
  if (MELEE.includes(s.weaponType)) return null;
  if (s.weaponType === VERY_HEAVY) return veryHeavy ? null : "veryHeavy";
  return "notMelee";
}

/** The weapon a mount holds, among its owner's items (the mount's flag and the weapon's have to agree), or null. */
export function weaponIn(mount, items = []) {
  const id = flagsOf(mount)[POPUP_FLAG];
  if (!id) return null;
  return [...items].find((i) => idOf(i) === id && i.type === "weapon" && flagsOf(i)[OF_FLAG] === idOf(mount)) ?? null;
}

/**
 * The mount a weapon is in, among its owner's items: only one that is in their body.
 * @param {string[]|null} body - the chrome installed in the owner; null: don't ask
 */
export function mountOf(weapon, items = [], body = null) {
  const id = weapon?.type === "weapon" ? flagsOf(weapon)[OF_FLAG] : null;
  if (!id) return null;
  const list = [...items];
  const mount = list.find((i) => idOf(i) === id && popupMountOf(i) && flagsOf(i)[POPUP_FLAG] === idOf(weapon)) ?? null;
  if (!mount || (body && !inBody(id, list, body))) return null;
  return mount;
}

/** The weapons a character carries that a mount could hold: those in no mount yet, each with why it can't ({ weapon, reason }). */
export function candidates(mount, items = []) {
  const list = [...items];
  const m = popupMountOf(mount);
  const veryHeavy = takesVeryHeavy(mount, (id) => list.find((i) => idOf(i) === id) ?? null);
  return list.filter((i) => i.type === "weapon" && !flagsOf(i)[OF_FLAG]).map((weapon) => ({ weapon, reason: mountRefuses(m, weapon, { veryHeavy }) }));
}

/** The item updates that link a weapon to a mount (and let go of what the mount held), pure. */
export function linkUpdates(mount, weapon, items = []) {
  const out = [];
  const old = weaponIn(mount, items);
  if (old && idOf(old) !== idOf(weapon)) out.push(unlinkWeapon(old));
  out.push({ _id: idOf(mount), [`flags.${MODULE_ID}.${POPUP_FLAG}`]: idOf(weapon) });
  const u = { _id: idOf(weapon), [`flags.${MODULE_ID}.${OF_FLAG}`]: idOf(mount) };
  const c = weapon.system?.concealable ?? {};
  if (!flagsOf(weapon)[BASE_FLAG]) u[`flags.${MODULE_ID}.${BASE_FLAG}`] = { concealable: !!c.concealable };
  if (!c.concealable) u["system.concealable.concealable"] = true;
  // In the mount is on its owner: stowed (Carried) unless it's already in hand.
  if (weapon.system?.equipped === "owned") u["system.equipped"] = "carried";
  out.push(u);
  return out;
}

/** The update that takes a weapon out of its mount: the flags go, and it's as concealable as it was. */
export function unlinkWeapon(weapon) {
  const u = { _id: idOf(weapon), [`flags.${MODULE_ID}.-=${OF_FLAG}`]: null, [`flags.${MODULE_ID}.-=${BASE_FLAG}`]: null };
  const base = flagsOf(weapon)[BASE_FLAG];
  if (base && !!weapon.system?.concealable?.concealable !== !!base.concealable) u["system.concealable.concealable"] = !!base.concealable;
  return u;
}

/** The mounts whose link has to go: out of the body, or holding a weapon that's gone. Returns item updates. */
export function staleLinks(items = [], body = []) {
  const list = [...items];
  const out = [];
  for (const mount of list.filter((i) => popupMountOf(i) && flagsOf(i)[POPUP_FLAG])) {
    const weapon = weaponIn(mount, list);
    if (weapon && inBody(idOf(mount), list, body)) continue;
    out.push({ _id: idOf(mount), [`flags.${MODULE_ID}.-=${POPUP_FLAG}`]: null });
    if (weapon) out.push(unlinkWeapon(weapon));
  }
  // A weapon that says it's in a mount that doesn't hold it (the mount was deleted).
  for (const weapon of list.filter((i) => i.type === "weapon" && flagsOf(i)[OF_FLAG])) {
    const mount = list.find((i) => idOf(i) === flagsOf(weapon)[OF_FLAG]);
    if (!mount || flagsOf(mount)[POPUP_FLAG] !== idOf(weapon)) out.push(unlinkWeapon(weapon));
  }
  return out;
}

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, flags: i.flags, system: i.system });
const bodyOf = (actor) => actor?.system?.installedItems?.list ?? [];

export const PopupMounts = {
  init() {
    const mine = (userId) => userId === game.user.id;
    const warn = (err) => console.warn(`${MODULE_ID} | popup mounts`, err);
    Hooks.on("preUpdateItem", (item, changes, options) => {
      try {
        this.keepCarried(item, changes);
        // What goes into or comes out of a piece of chrome: asked about once the update is through.
        const change = item?.type === "cyberware" && item.parent?.items ? listChange(changes) : null;
        if (change && options) {
          const had = new Set(listOf(item));
          const now = new Set(change.list);
          options[ADDED] = change.list.filter((id) => !had.has(id));
          options[REMOVED] = [...had].filter((id) => !now.has(id));
        }
      } catch (err) {
        warn(err);
      }
      return true;
    });
    Hooks.on("updateItem", (item, changes, options, userId) => {
      if (!mine(userId) || !item.parent?.items) return;
      const actor = item.parent;
      if (options?.[REMOVED]?.length) this.tidy(actor).catch(warn);
      for (const id of options?.[ADDED] ?? []) {
        const mount = actor.items.get(id);
        if (popupMountOf(mount) && !weaponIn(mount, actor.items)) this.pick(mount, { quiet: true }).catch(warn);
      }
    });
    Hooks.on("updateActor", (actor, changes, options, userId) => mine(userId) && changes?.system?.installedItems !== undefined && this.tidy(actor).catch(warn));
    Hooks.on("deleteItem", (item, options, userId) => {
      if (mine(userId) && item.parent?.items && (popupMountOf(item) || flagsOf(item)[OF_FLAG])) this.tidy(item.parent).catch(warn);
    });
  },

  /** A weapon in a mount stays on its owner: a write that would leave it merely Owned keeps it Carried, with a notice. */
  keepCarried(item, changes) {
    if (item?.type !== "weapon" || !flagsOf(item)[OF_FLAG] || !item.parent?.items) return false;
    const flat = changes?.["system.equipped"];
    const nested = changes?.system?.equipped;
    if ((flat ?? nested) !== "owned") return false;
    // Being taken out in this same update: let it go.
    const going = changes?.flags?.[MODULE_ID]?.[`-=${OF_FLAG}`] === null || changes?.[`flags.${MODULE_ID}.-=${OF_FLAG}`] === null;
    if (going || !mountOf(item, item.parent.items, bodyOf(item.parent))) return false;
    if (flat !== undefined) changes["system.equipped"] = "carried";
    else changes.system.equipped = "carried";
    ui.notifications?.info(L("NEONHUB.Popup.Stays", { weapon: item.name }));
    return true;
  },

  /** The mount a weapon is in (installed in its owner), or null. */
  of(weapon) {
    const actor = weapon?.parent;
    return actor?.items ? mountOf(weapon, actor.items, bodyOf(actor)) : null;
  },

  /** The weapon a mount holds, or null. */
  weapon(mount) {
    return mount?.parent?.items ? weaponIn(mount, mount.parent.items) : null;
  },

  /** A character's mounts that are installed: [{ mount, kind, limb, weapon }]. */
  mounts(actor) {
    const list = [...(actor?.items ?? [])];
    return list.filter((i) => popupMountOf(i) && inBody(i.id, list, bodyOf(actor))).map((mount) => ({ mount, ...popupMountOf(mount), weapon: weaponIn(mount, list) }));
  },

  /**
   * Put a weapon in a mount. Refused with a notice when the mount's entry doesn't take it (`force`: anyway).
   * @returns {Promise<boolean>} whether it went in
   */
  async link(mount, weapon, { force = false } = {}) {
    const actor = mount?.parent;
    const w = typeof weapon === "string" ? actor?.items?.get(weapon) : weapon;
    if (!actor?.items || !actor.isOwner || !w || w.parent !== actor) return false;
    const veryHeavy = takesVeryHeavy(mount, (id) => actor.items.get(id));
    const reason = mountRefuses(popupMountOf(mount), w, { veryHeavy }) ?? (flagsOf(w)[OF_FLAG] && flagsOf(w)[OF_FLAG] !== mount.id ? "taken" : null);
    if (reason) {
      ui.notifications?.warn(L(`NEONHUB.Popup.Refused.${reason}`, { weapon: w.name, mount: mount.name }));
      if (!force || ["notMount", "notWeapon", "taken"].includes(reason)) return false;
    }
    await actor.updateEmbeddedDocuments("Item", linkUpdates(plain(mount), plain(w), [...actor.items].map(plain)));
    ui.notifications?.info(L("NEONHUB.Popup.Linked", { weapon: w.name, mount: mount.name }));
    return true;
  },

  /** Take the weapon out of a mount (it stays with its owner). */
  async unlink(mount) {
    const actor = mount?.parent;
    if (!actor?.items || !actor.isOwner || !flagsOf(mount)[POPUP_FLAG]) return false;
    const w = weaponIn(mount, actor.items);
    await actor.updateEmbeddedDocuments("Item", [{ _id: mount.id, [`flags.${MODULE_ID}.-=${POPUP_FLAG}`]: null }, ...(w ? [unlinkWeapon(plain(w))] : [])]);
    return true;
  },

  /** Let go of every link that no longer holds on a character (a mount pulled, an item deleted). Returns how many items changed. */
  async tidy(actor) {
    if (!actor?.items || !actor.isOwner) return 0;
    const updates = staleLinks([...actor.items].map(plain), bodyOf(actor)).filter((u) => actor.items.get(u._id));
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
    return updates.length;
  },

  /**
   * Ask which carried weapon a mount holds, and link it. `quiet`: say nothing when there's no weapon to offer.
   * @returns {Promise<Item|null>} the weapon, or null
   */
  async pick(mount, { quiet = false } = {}) {
    const actor = mount?.parent;
    const m = popupMountOf(mount);
    if (!m || !actor?.items || !actor.isOwner) return null;
    const all = candidates(plain(mount), [...actor.items].map(plain));
    const fits = all.filter((c) => !c.reason);
    const held = weaponIn(mount, actor.items);
    if (!fits.length && !held) {
      if (!quiet || all.length) ui.notifications?.warn(L(`NEONHUB.Popup.None.${m.kind}`, { mount: mount.name }));
      return null;
    }
    const buttons = fits.map((c) => ({ action: c.weapon.id, label: c.weapon.name }));
    if (held) buttons.push({ action: "-empty-", label: L("NEONHUB.Popup.Empty", { weapon: held.name }) });
    const out = await Compat.DialogV2.wait({
      window: { title: L("NEONHUB.Popup.Title", { mount: mount.name }) },
      content: `<p>${L(`NEONHUB.Popup.Hint.${m.kind}`, { mount: esc(mount.name) })}${held ? ` ${L("NEONHUB.Popup.Holds", { weapon: esc(held.name) })}` : ""}</p>`,
      buttons,
      rejectClose: false
    });
    if (out === "-empty-") {
      await this.unlink(mount);
      return null;
    }
    const weapon = typeof out === "string" ? actor.items.get(out) : null;
    return weapon && (await this.link(mount, weapon)) ? weapon : null;
  }
};
