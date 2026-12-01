import { MODULE_ID } from "../constants.js";
import { Compat } from "../compat.js";
import { listChange } from "./holders.js";
import { ConditionalEffects } from "./conditional-effects.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/**
 * What an upgrade does counts while it's fitted (Item Compendium: Armor & Shields, Attachments &
 * Mods, Cyberware Enhancements). The compendium carries the numbers; three things in Cyberpunk RED
 * 0.92.4 stood between them and the sheet:
 *
 * - An upgrade's Active Effects. CPR ties an item's effects to how it's "used"; for an upgrade it
 *   only offers Always and Toggled, though its own check honours Installed for anything that goes
 *   into something. The compendium's upgrades now ship as Installed with their effects on, so:
 *   - Installed is offered on an upgrade's sheet too. Without that the sheet's usage list has
 *     nothing selected, shows Always, and writes Always back with the next edit;
 *   - an effect is also held back while what the upgrade is fitted to isn't in use itself (armor,
 *     clothing or gear not worn, chrome not installed), and, for an Enhancement that only takes
 *     the edge off its piece's penalty (Hardpoint Bracing), while that piece has no effect on;
 *   - copies already in a world are brought up to date once per EFFECTS_VERSION: usage, the
 *     effects' on/off, and whatever effects or fixed numbers the compendium's item now has and the
 *     copy lacks (chrome's included). Nothing is taken off a copy, but an effect the compendium's
 *     item gave up because something else now adds it (RETIRED: TeleOptics' +1 at 51 m, which Neon
 *     Combat Manager adds by the distance), and only while it's still as the compendium made it.
 * - A shield's HP. CPR shows a shield's maximum with its upgrades (`modifiers.shieldHp`) but only
 *   gives the points on a Repair: fitting Better Coverage to a whole shield left it 10 of 15. The
 *   shield's HP now moves with its maximum as an upgrade goes on or off, keeping the damage it has
 *   taken.
 *
 * What reads plain data is pure (the tests import it).
 */
export const EFFECTS_SETTING = "upgradeEffectsMigration";
/**
 * 2: install-plan flags, the penalties that wait on a threshold, and the pieces that became weapons.
 * 3: TeleOptics' tick-box goes, chrome that is a gun takes ammo, the other underbarrels are weapons, shields have 4 slots.
 * 4: a Popup Grenade Launcher and a Projectile Launch System are guns, a Launch Capacity Override's 5, and the plans for
 *    RangeGuard, ThermaSkin, Cogito Lattice, Memory Boost and the popup weapon mounts.
 * 5: what Chitin and a Universal Booster add to chrome armor's own mending (chrome-repair.js). How each piece of armor
 *    chrome mends is read off a copy's name where its flag doesn't say, so nothing is rewritten for that.
 */
export const EFFECTS_VERSION = 5;
/** A shield's upgrade slots (Core Rules Ch12; Cyberpunk RED's own default is 3). */
export const SHIELD_SLOTS = 4;
/**
 * Effects the compendium's item no longer has, by item name: [effect name, the only keys it may change]. A copy's
 * effect of that name goes when it changes nothing else (one edited by hand stays).
 */
export const RETIRED = { teleoptics: [["teleoptics (situational)", ["bonuses.singleShot"]]] };
const ITEMS_PACK = `${MODULE_ID}.items-2070`;
const WRAPPED = Symbol.for(`${MODULE_ID}.upgradeEffects`);
const TYPES = new Set(["itemUpgrade", "cyberware"]);

const norm = (s) => String(s ?? "").replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();
const idOf = (i) => i?.id ?? i?._id;
const listOf = (i) => i?.system?.installedItems?.list ?? [];

/* ------------------------------------------ */
/*  A shield's HP                              */
/* ------------------------------------------ */

/** What a shield's upgrades make of its HP, as CPR's getTotalUpgradeValues("shieldHp") adds them: { type, value }. */
export function shieldHpMod(upgrades = []) {
  let sum = 0;
  let over = null;
  for (const u of upgrades) {
    const m = u?.system?.modifiers?.shieldHp;
    if (typeof m?.value !== "number" || m.value === 0) continue;
    if (m.type === "override") over = Math.max(over ?? m.value, m.value);
    else sum += m.value;
  }
  return over === null ? { type: "modifier", value: sum } : { type: "override", value: over };
}

/** A shield's full HP with that. */
export const shieldMax = (base, mod) => Math.max(0, mod?.type === "override" ? Number(mod.value) || 0 : (Number(base) || 0) + (Number(mod?.value) || 0));

/**
 * A shield's HP once its upgrades change: its full HP moves, the damage it has taken stays.
 * @param {{ value: number, max: number }} hp - the shield's own (max without upgrades)
 * @param {{ type: string, value: number }} before - shieldHpMod of what was fitted
 * @param {{ type: string, value: number }} after - and of what is now
 * @returns {number|null} the HP to write, or null when nothing changes
 */
export function shieldAfter(hp, before, after) {
  const was = shieldMax(hp?.max, before);
  const now = shieldMax(hp?.max, after);
  if (was === now) return null;
  const value = Number(hp?.value) || 0;
  const next = Math.max(0, now - Math.max(0, was - value));
  return next === value ? null : next;
}

/* ------------------------------------------ */
/*  Effects while fitted                       */
/* ------------------------------------------ */

/** What an item is fitted to, among its owner's items. */
export const hostOf = (id, items = []) => [...items].find((i) => listOf(i).includes(id)) ?? null;

/**
 * Is what an upgrade is fitted to in use: armor, clothing, gear or a weapon worn or held, chrome
 * installed (in the body, or in another piece), a holder attachment by what it's on in turn?
 * @param {string} id - the upgrade's
 * @param {Iterable<object>} items - its owner's items ({ id, type, system })
 * @param {string[]|null} body - the chrome installed in the owner; null when the owner keeps no such list (a suit on a vehicle sheet)
 */
export function hostInUse(id, items = [], body = [], depth = 0) {
  const host = hostOf(id, items);
  if (!host || depth > 6) return false;
  switch (host.type) {
    case "cyberware":
      return body === null || body.includes(idOf(host)) || !!hostOf(idOf(host), items);
    case "itemUpgrade":
      return hostInUse(idOf(host), items, body, depth + 1);
    case "armor":
    case "clothing":
    case "gear":
    case "weapon":
      return host.system?.equipped === "equipped";
    default:
      return true;
  }
}

/**
 * Should a fitted upgrade's effects be held back, where CPR would let them count?
 * @param {object} upgrade - { id, type, system: { usage }, flags }
 */
export function heldBack(upgrade, items = [], body = []) {
  if (upgrade?.type !== "itemUpgrade" || upgrade.system?.usage !== "installed") return false;
  if (!hostInUse(idOf(upgrade), items, body)) return true;
  if (!upgrade.flags?.[MODULE_ID]?.needsHostEffect) return false;
  return ![...(hostOf(idOf(upgrade), items)?.effects ?? [])].some((e) => !e.disabled);
}

/**
 * An update that would turn a fitted upgrade's usage to Always because its sheet had no Installed to
 * show (see above): the same update without that. Only when the sheet couldn't offer Installed; a
 * usage picked from a list that has it stands.
 * @returns {boolean} whether the usage was taken out of `changes`
 */
export function keepUsage(item, changes) {
  if (item?.type !== "itemUpgrade" || item.system?.usage !== "installed" || !item.flags?.[MODULE_ID]?.fittedEffects) return false;
  if ((item.system?.allowedUsage ?? []).includes("installed")) return false;
  if (changes?.["system.usage"] === "always") delete changes["system.usage"];
  else if (changes?.system?.usage === "always") delete changes.system.usage;
  else return false;
  return true;
}

/* ------------------------------------------ */
/*  Copies already in a world                  */
/* ------------------------------------------ */

const isSwitch = (e) => /\(active\)\s*$/i.test(String(e?.name ?? ""));

/**
 * What a world's copy of a compendium upgrade or piece of chrome lacks, pure.
 * @param {object} copy - { _id, name, type, system, flags, effects: [{ _id, name, disabled }] }
 * @param {object} model - the compendium's item of that name and type, as plain data
 * @returns {{ update: object, toggle: object[], add: object[], drop: string[] }|null} an item update ({ path: value }),
 *   effects to switch on or off ({ _id, disabled }), effects to add, ids of effects to remove (RETIRED); null when
 *   it's up to date or isn't one of ours
 */
export function upgradeFix(copy, model) {
  if (!copy || !model || !TYPES.has(copy.type) || copy.type !== model.type || !copy.flags?.[MODULE_ID]?.source2070) return null;
  const update = {};
  const toggle = [];
  const mine = new Map([...(copy.effects ?? [])].map((e) => [norm(e.name), e]));
  const add = [...(model.effects ?? [])].filter((e) => !mine.has(norm(e.name))).map(({ _key, ...e }) => e);
  const theirs = new Set([...(model.effects ?? [])].map((e) => norm(e.name)));
  const drop = [];
  for (const [name, keys] of RETIRED[norm(copy.name)] ?? []) {
    const own = mine.get(name);
    if (own && !theirs.has(name) && [...(own.changes ?? [])].every((c) => keys.includes(c.key))) drop.push(own._id);
  }
  if (copy.type === "itemUpgrade") {
    // The numbers the compendium's upgrade carries and the copy has none for (a number set by hand stays).
    for (const [key, m] of Object.entries(model.system?.modifiers ?? {})) {
      if (typeof m?.value !== "number" || m.value === 0) continue;
      const has = copy.system?.modifiers?.[key]?.value;
      if (typeof has === "number" && has !== 0) continue;
      update[`system.modifiers.${key}`] = { ...m };
    }
    const f = model.flags?.[MODULE_ID] ?? {};
    if (f.fittedEffects && !copy.flags[MODULE_ID].fittedEffects) {
      update[`flags.${MODULE_ID}.fittedEffects`] = true;
      if (f.needsHostEffect) update[`flags.${MODULE_ID}.needsHostEffect`] = true;
      if (copy.system?.usage !== model.system?.usage) update["system.usage"] = model.system.usage;
      // On while fitted, as the compendium's now are; a switch ("(active)") stays as it was left.
      for (const e of model.effects ?? []) {
        const own = mine.get(norm(e.name));
        if (own && !isSwitch(own) && !!own.disabled !== !!e.disabled) toggle.push({ _id: own._id, disabled: !!e.disabled });
      }
    }
  }
  // What Neon Hub does with the piece when it's fitted (its install plan), and a gun the compendium's now is.
  for (const flag of PLAN_FLAGS) {
    const want = model.flags?.[MODULE_ID]?.[flag];
    if (want !== undefined && copy.flags[MODULE_ID][flag] === undefined) update[`flags.${MODULE_ID}.${flag}`] = want;
  }
  Object.assign(update, weaponFix(copy, model));
  // Chrome that is a gun loads by having its ammo installed in it (CPR's canInstallItems goes by allowedTypes).
  const types = copy.system?.installedItems?.allowedTypes ?? [];
  if (copy.type === "cyberware" && copy.system?.isWeapon && copy.system?.isRanged && (model.system?.installedItems?.allowedTypes ?? []).includes("ammo")
    && !types.includes("ammo") && update["system.installedItems.allowedTypes"] === undefined) update["system.installedItems.allowedTypes"] = [...types, "ammo"];
  // An underbarrel made a weapon before it had no hands of its own (CPR adds an underbarrel's to the gun's).
  if (copy.type === "itemUpgrade" && model.system?.modifiers?.secondaryWeapon?.configured && model.system?.handsReq === 0
    && copy.system?.modifiers?.secondaryWeapon?.configured && Number(copy.system?.handsReq) > 0) update["system.handsReq"] = 0;
  return Object.keys(update).length || toggle.length || add.length || drop.length ? { update, toggle, add, drop } : null;
}

/** A world's copy of one of the compendium's shields with fewer upgrade slots than a shield has: the update, or null. */
export function shieldSlotsFix(copy) {
  if (copy?.type !== "armor" || !copy.system?.isShield || !copy.flags?.[MODULE_ID]?.source2070) return null;
  const ii = copy.system?.installedItems ?? {};
  const out = {};
  if ((Number(ii.slots) || 0) < SHIELD_SLOTS) out["system.installedItems.slots"] = SHIELD_SLOTS;
  if (ii.allowed === false) out["system.installedItems.allowed"] = true;
  return Object.keys(out).length ? out : null;
}

/** The flags an install plan reads (capacity-mods.js, host-mods.js, armor-mods.js, built-ins.js, conditional-effects.js, chrome-armor.js, chrome-repair.js, by-ammo.js, deck-slots.js, popup-mounts.js). */
export const PLAN_FLAGS = ["capacityMod", "hostMod", "armorMod", "builtIns", "effectUnless", "chromeArmor", "chromeArmorMod", "chromeArmorRepair", "burstMod", "underbarrel",
  "byAmmo", "deckSlots", "cybersuite", "popupMount", "popupMountMod"];
const GUN_FIELDS = ["weaponType", "weaponSkill", "isRanged", "damage", "rof", "ammoVariety", "usesType", "dvTable", "fireModes"];

/**
 * A copy of chrome or of an underbarrel the compendium now ships as a weapon (a Popup Shotgun, a Micromissile
 * Underbarrel), and which isn't one yet: the weapon's numbers, pure. Nothing for a copy that's already a weapon.
 */
export function weaponFix(copy, model) {
  const ms = model?.system ?? {};
  const cs = copy?.system ?? {};
  const chrome = copy?.type === "cyberware" && !!ms.isWeapon && !cs.isWeapon;
  const under = copy?.type === "itemUpgrade" && !!ms.modifiers?.secondaryWeapon?.configured && !cs.modifiers?.secondaryWeapon?.configured;
  if (!chrome && !under) return {};
  const out = {};
  for (const f of GUN_FIELDS) if (ms[f] !== undefined) out[`system.${f}`] = ms[f];
  if (ms.magazine) out["system.magazine"] = { value: 0, max: Number(ms.magazine.max) || 0, ammoData: null };
  const types = [...(cs.installedItems?.allowedTypes ?? [])];
  if (chrome) {
    out["system.isWeapon"] = true;
    if (ms.concealable) out["system.concealable"] = { ...ms.concealable };
    if ((ms.installedItems?.allowedTypes ?? []).includes("ammo") && !types.includes("ammo")) out["system.installedItems.allowedTypes"] = [...types, "ammo"];
  } else {
    out["system.modifiers.secondaryWeapon"] = { configured: true };
    if (ms.handsReq !== undefined) out["system.handsReq"] = ms.handsReq;
    out["system.installedItems.allowed"] = true;
    if (!types.includes("ammo")) out["system.installedItems.allowedTypes"] = [...types.filter((t) => t !== "itemUpgrade"), "ammo"];
    if ((Number(cs.installedItems?.slots) || 0) < (Number(ms.installedItems?.slots) || 0)) out["system.installedItems.slots"] = ms.installedItems.slots;
  }
  return out;
}

const plain = (i) => ({ id: i.id, _id: i.id, name: i.name, type: i.type, system: i.system, flags: i.flags, effects: [...(i.effects ?? [])].map((e) => ({ _id: e.id, name: e.name, disabled: !!e.disabled, changes: [...(e.changes ?? [])] })) });

export const UpgradeEffects = {
  init() {
    game.settings.register(MODULE_ID, EFFECTS_SETTING, { scope: "world", config: false, type: Number, default: 0 });
    Hooks.on("preUpdateItem", (item, changes) => {
      try {
        keepUsage(item, changes);
        this.shield(item, changes);
      } catch (err) {
        console.warn(`${MODULE_ID} | upgrade effects`, err);
      }
      return true;
    });
  },

  /** A shield's upgrades are changing: its HP goes along, in the same update. */
  shield(item, changes) {
    const actor = item?.parent;
    if (item?.type !== "armor" || !item.system?.isShield || !actor?.items) return false;
    const change = listChange(changes);
    if (!change) return false;
    if (changes["system.shieldHitPoints.value"] !== undefined || changes["system.shieldHitPoints"]?.value !== undefined || changes.system?.shieldHitPoints?.value !== undefined) return false;
    const fitted = (list) => list.map((id) => actor.items.get(id)).filter((i) => i?.type === "itemUpgrade");
    const hp = shieldAfter(item.system.shieldHitPoints, shieldHpMod(fitted(listOf(item))), shieldHpMod(fitted(change.list)));
    if (hp === null) return false;
    if (change.holder === changes || changes["system.installedItems"] !== undefined) changes["system.shieldHitPoints.value"] = hp;
    else changes.system.shieldHitPoints = { ...(changes.system.shieldHitPoints ?? {}), value: hp };
    return true;
  },

  /**
   * Cyberpunk RED gives each item its methods afresh whenever its data is prepared (loadMixins), and works out
   * there what its sheet may offer as usage: Installed is added for an upgrade. And an effect asks its item
   * whether it's suppressed (determineSuppression): a fitted upgrade's also is while what it's on isn't in use.
   */
  patch(itemProto = CONFIG.Item?.documentClass?.prototype, effectProto = CONFIG.ActiveEffect?.documentClass?.prototype) {
    let done = false;
    if (itemProto && typeof itemProto.loadMixins === "function" && !itemProto[WRAPPED]) {
      itemProto[WRAPPED] = true;
      const load = itemProto.loadMixins;
      itemProto.loadMixins = function (...args) {
        const out = load.apply(this, args);
        if (this.type === "itemUpgrade") {
          const own = this.getAllowedUsage;
          if (typeof own === "function" && !own[WRAPPED]) {
            const wrapped = function (...a) {
              const list = own.apply(this, a);
              return Array.isArray(list) && !list.includes("installed") ? [...list, "installed"] : list;
            };
            wrapped[WRAPPED] = true;
            this.getAllowedUsage = wrapped;
          }
          const allowed = this.system?.allowedUsage;
          if (Array.isArray(allowed) && !allowed.includes("installed")) allowed.push("installed");
        }
        return out;
      };
      done = true;
    }
    if (effectProto && typeof effectProto.determineSuppression === "function" && !effectProto[WRAPPED]) {
      effectProto[WRAPPED] = true;
      const determine = effectProto.determineSuppression;
      effectProto.determineSuppression = function (...args) {
        const out = determine.apply(this, args);
        try {
          if (this.system && !this.system.isSuppressed && !this.disabled && UpgradeEffects.idle(this.parent)) this.system.isSuppressed = true;
        } catch (err) {
          console.warn(`${MODULE_ID} | upgrade effects`, err);
        }
        return out;
      };
      done = true;
    }
    return done;
  },

  /** Is this a fitted upgrade whose effects shouldn't count just now (see heldBack)? */
  idle(item) {
    if (item?.type !== "itemUpgrade" || item.system?.usage !== "installed") return false;
    const actor = item.actor ?? item.parent;
    if (!actor?.items) return false;
    const body = actor.system?.installedItems?.list;
    if (heldBack(item, actor.items, Array.isArray(body) ? body : null)) return true;
    // An Enhancement that takes the edge off its piece's penalty: not while that penalty is waived (BODY 14+, a full conversion).
    return !!item.flags?.[MODULE_ID]?.needsHostEffect && ConditionalEffects.met(hostOf(item.id, actor.items), actor);
  },

  async ready() {
    if (Compat.activeGM?.id !== game.user.id) return;
    if ((Number(game.settings.get(MODULE_ID, EFFECTS_SETTING)) || 0) >= EFFECTS_VERSION) return;
    const n = await this.migrate();
    await game.settings.set(MODULE_ID, EFFECTS_SETTING, EFFECTS_VERSION);
    if (n) ui.notifications?.info(L("NEONHUB.UpgradeEffects.Fixed", { count: n }));
  },

  /**
   * GM: bring the world's copies of the compendium's upgrades and chrome up to date (see upgradeFix). Returns how
   * many were changed. Updates go straight to the database: CPR's own Item#update switches every effect of an item
   * on when its usage changes, a switch ("(active)") included.
   */
  async migrate() {
    const pack = game.packs?.get(ITEMS_PACK);
    if (!game.user.isGM || !pack) return 0;
    const index = new Map([...(await pack.getIndex())].filter((e) => TYPES.has(e.type)).map((e) => [`${e.type}:${norm(e.name)}`, e._id]));
    const models = new Map();
    const modelFor = async (item) => {
      const key = `${item.type}:${norm(item.name)}`;
      if (!index.has(key)) return null;
      if (!models.has(key)) {
        const doc = await pack.getDocument(index.get(key));
        models.set(key, typeof doc?.toObject === "function" ? doc.toObject() : doc ?? null);
      }
      return models.get(key);
    };
    const fixOne = async (item) => {
      const slots = shieldSlotsFix(item);
      if (slots) {
        if (item.parent) await item.parent.updateEmbeddedDocuments("Item", [{ _id: item.id, ...slots }]);
        else await item.constructor.updateDocuments([{ _id: item.id, ...slots }]);
        return true;
      }
      if (!TYPES.has(item.type) || !item.flags?.[MODULE_ID]?.source2070) return false;
      const fix = upgradeFix(plain(item), await modelFor(item));
      if (!fix) return false;
      if (Object.keys(fix.update).length) {
        if (item.parent) await item.parent.updateEmbeddedDocuments("Item", [{ _id: item.id, ...fix.update }]);
        else await item.constructor.updateDocuments([{ _id: item.id, ...fix.update }]);
      }
      if (fix.toggle.length) await item.updateEmbeddedDocuments("ActiveEffect", fix.toggle);
      if (fix.add.length) await item.createEmbeddedDocuments("ActiveEffect", fix.add);
      if (fix.drop.length) await item.deleteEmbeddedDocuments("ActiveEffect", fix.drop);
      return true;
    };
    let n = 0;
    const actors = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) actors.push(tok.actor);
    for (const item of [...(game.items ?? []), ...actors.flatMap((a) => [...(a.items ?? [])])]) {
      try {
        if (await fixOne(item)) n++;
      } catch (err) {
        console.warn(`${MODULE_ID} | upgrade effects: ${item.parent?.name ?? "world"} / ${item.name}`, err);
      }
    }
    return n;
  }
};
