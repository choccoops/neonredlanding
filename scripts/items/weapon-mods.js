import { MODULE_ID } from "../constants.js";
import { Compat, Notify } from "../compat.js";
import { ArmorMods } from "./armor-mods.js";
import { DELETE, plan, rangeSets, baseTable } from "./range-mods.js";
import { autofirePlan, autofireTableOf } from "./autofire-mods.js";
import { capacityPlan, capacityModOf, Capacity } from "./capacity-mods.js";
import { hostPlan, hostModOf, isRebuild, HostMods } from "./host-mods.js";
import { switchesOn, SWITCH_HOOK } from "./switches.js";
import { hostSkillOf, Underbarrels } from "./underbarrels.js";
import { Variants } from "./variants.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/** Update option: this update already carries the weapon's changes. */
const DONE = `${MODULE_ID}.rangeMods`;
/** Update option: once this update is in, attachments of the weapon need their own numbers written. */
const FOLLOW = `${MODULE_ID}.weaponFollow`;

/** The installed list an update writes, and where to put a filtered one back. */
function listChange(changes) {
  const flat = changes["system.installedItems"];
  if (Array.isArray(flat?.list)) return { list: flat.list, holder: flat, set: (l) => (flat.list = l) };
  if (Array.isArray(changes["system.installedItems.list"])) {
    return { list: changes["system.installedItems.list"], holder: changes, usedKey: "system.installedItems.usedSlots", set: (l) => (changes["system.installedItems.list"] = l) };
  }
  const nested = changes.system?.installedItems;
  if (Array.isArray(nested?.list)) return { list: nested.list, holder: nested, set: (l) => (nested.list = l) };
  return null;
}

/**
 * Write planned changes ({ path: value }, DELETE removes a flag) into update data, in the same (flat or
 * nested) shape the update uses.
 */
export function writeSets(changes, sets) {
  const nested = changes.system && typeof changes.system === "object";
  for (const [path, value] of Object.entries(sets)) {
    const parts = path.split(".");
    if (value === DELETE) parts[parts.length - 1] = `-=${parts.at(-1)}`;
    const v = value === DELETE ? null : value;
    if (!nested) {
      changes[parts.join(".")] = v;
      continue;
    }
    let at = changes;
    for (const p of parts.slice(0, -1)) at = at[p] && typeof at[p] === "object" ? at[p] : (at[p] = {});
    at[parts.at(-1)] = v;
  }
  return changes;
}

/** A range plan written into update data (kept for the range table's own callers). */
export const writeInto = (changes, result) => writeSets(changes, rangeSets(result));

const resolverFor = (weapon, extra = null) => (id) => (extra?.id === id ? extra : null) ?? weapon.parent?.items?.get(id) ?? game.items?.get(id) ?? null;

/**
 * Every plan for a new install list: the range table first, then Autofire, capacity attachments and what
 * rewrites the weapon itself, each on what the one before left in.
 */
export function weaponPlan(weapon, list, resolve, switches = null) {
  const range = plan(weapon, list, resolve);
  const auto = autofirePlan(weapon, range.list, resolve, baseTable(weapon));
  const cap = capacityPlan(weapon, auto.list, resolve);
  const host = hostPlan(weapon, cap.list, resolve, switches);
  return {
    list: host.list, refused: [...range.refused, ...auto.refused, ...cap.refused, ...host.refused], legacy: range.legacy, misfits: host.misfits, barred: host.barred,
    sets: { ...rangeSets(range), ...auto.sets, ...host.sets }
  };
}

/** Does this attachment need something written after the weapon's own update (its magazine number, a Rebuild's size, a handle picked, the gun's Skill)? */
const follows = (item) => !!capacityModOf(item) || !!hostModOf(item) || isRebuild(item) || hostSkillOf(item);

/**
 * What Neon Hub's weapon upgrades change on the weapon itself, so CPR's attack, its Autofire switch, DV
 * displays and Neon Combat Manager all follow. Range Table Modifications set its range table (system.dvTable).
 * Autofire attachments set its Autofire rating and Suppressive Fire (system.fireModes) and the Autofire table
 * (flags.cpr-neon-hub.autofireTable). Taking one out, or deleting it, puts the weapon back. One at a time,
 * only in weapons they fit.
 */
export const PLANS_SETTING = "installPlansMigration";
/** 2: an underbarrel fired with its gun's own Skill gets that Skill. */
export const PLANS_VERSION = 2;

export const WeaponMods = {
  init() {
    game.settings.register(MODULE_ID, PLANS_SETTING, { scope: "world", config: false, type: Number, default: 0 });
    Hooks.on("preUpdateItem", (item, changes, options) => {
      this.onPreUpdate(item, changes, options);
    });
    Hooks.on("updateItem", (item, changes, options, userId) => {
      if (userId === game.user.id) this.onUpdate(item, changes, options).catch((err) => console.warn(`${MODULE_ID} | weapon upgrades`, err));
    });
    Hooks.on("deleteItem", (item, options, userId) => {
      if (userId === game.user.id) this.onDelete(item).catch((err) => console.warn(`${MODULE_ID} | weapon upgrade restore failed`, err));
    });
    // A weapon's switch flipped in Neon Combat Manager (a Folding Structure folded or unfolded).
    Hooks.on(SWITCH_HOOK, (actor, item, id, on) => {
      HostMods.onSwitch(actor, item, id, on).catch((err) => console.warn(`${MODULE_ID} | weapon switch`, err));
    });
    // An option picked on a fitted attachment (Burst Mod Internals) may change the weapon.
    Variants.reapply = (weapon) => this.reapply(weapon);
  },

  /** Write every plan's changes for the weapon as it's fitted now (after an attachment's option was picked). */
  async reapply(weapon) {
    const actor = weapon?.parent;
    if (weapon?.type !== "weapon") return false;
    const res = weaponPlan(weapon, [...(weapon.system?.installedItems?.list ?? [])], resolverFor(weapon), switchesOn(actor, weapon.id));
    if (!Object.keys(res.sets).length) return false;
    const update = writeSets({ _id: weapon.id }, res.sets);
    if (actor) await actor.updateEmbeddedDocuments("Item", [update], { [DONE]: true });
    else await weapon.update(update, { [DONE]: true });
    return true;
  },

  async ready() {
    if (Compat.activeGM?.id !== game.user.id) return;
    if ((Number(game.settings.get(MODULE_ID, PLANS_SETTING)) || 0) >= PLANS_VERSION) return;
    const n = await this.migrate();
    await game.settings.set(MODULE_ID, PLANS_SETTING, PLANS_VERSION);
    if (n) Notify.info(L("NEONHUB.HostMods.Fixed", { count: n }));
  },

  /**
   * GM: what was fitted before Neon Hub wrote anything for it. Every character's capacity attachments get their
   * number, weapons the dice, ROF, hands and concealability their attachments make, Rebuilds beside a Rebuild
   * Reduction their size, and a Neural Link the slots of a worn Neuro-port. Returns how many characters changed.
   */
  async migrate() {
    if (!game.user.isGM) return 0;
    let n = 0;
    const actors = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) actors.push(tok.actor);
    for (const actor of actors) {
      try {
        let changed = (await Capacity.sync(actor)) > 0;
        for (const w of [...(actor.items ?? [])].filter((i) => i.type === "weapon" && (i.system?.installedItems?.list ?? []).length)) changed = (await HostMods.apply(w)) || changed;
        changed = (await HostMods.syncRebuilds(actor)) > 0 || changed;
        changed = (await Underbarrels.sync(actor)) > 0 || changed;
        changed = (await ArmorMods.syncNeural(actor)) || changed;
        if (changed) n++;
      } catch (err) {
        console.warn(`${MODULE_ID} | install plans: ${actor.name}`, err);
      }
    }
    return n;
  },

  /** Why this upgrade can't go in this weapon, as a message, or null if it can (the Weaponbench asks before it moves anything). */
  check(weapon, upgrade) {
    const list = [...(weapon?.system?.installedItems?.list ?? [])];
    if (!weapon || !upgrade || list.includes(upgrade.id)) return null;
    const res = weaponPlan(weapon, [...list, upgrade.id], resolverFor(weapon, upgrade), switchesOn(weapon.parent, weapon.id));
    return res.refused.length ? this.message(weapon, res.refused[0]) : null;
  },

  message(weapon, { item, reason, other }) {
    return L(`NEONHUB.RangeMods.${reason}`, {
      mod: item?.name ?? "", weapon: weapon.name, other: other?.name ?? "", table: baseTable(weapon) || "—", autofire: autofireTableOf(weapon) ?? "—"
    });
  },

  onPreUpdate(item, changes, options) {
    if (item.type !== "weapon" || options?.[DONE]) return;
    const change = listChange(changes);
    if (!change) return;
    const res = weaponPlan(item, change.list, resolverFor(item), switchesOn(item.parent, item.id));
    if (res.refused.length) {
      change.set(res.list);
      // Refused items give their slots back (most of these have none; a Conversion Kit does).
      const size = res.refused.reduce((n, r) => n + (Number(r.item?.system?.size) || 0), 0);
      if (size && change.usedKey && typeof changes[change.usedKey] === "number") changes[change.usedKey] -= size;
      else if (size && typeof change.holder.usedSlots === "number") change.holder.usedSlots -= size;
      for (const r of res.refused) Notify.warn(this.message(item, r));
    }
    for (const up of res.legacy) Notify.info(L("NEONHUB.RangeMods.Legacy", { mod: up.name, weapon: item.name }));
    for (const up of res.misfits) Notify.warn(L("NEONHUB.HostMods.Misfit", { mod: up.name, weapon: item.name }));
    for (const b of res.barred ?? []) Notify.warn(L("NEONHUB.HostMods.Barred", { mod: b.item.name, weapon: item.name, other: b.other.replace(/\b\w/g, (c) => c.toUpperCase()) }));
    writeSets(changes, res.sets);
    // What has to be written on other items once this update is in (see onUpdate).
    const resolve = resolverFor(item);
    const touched = [...new Set([...(item.system?.installedItems?.list ?? []), ...res.list])].some((id) => follows(resolve(id)));
    if (touched && options) options[FOLLOW] = true;
  },

  /** A weapon's attachments changed: the magazine number on its capacity attachments, its Rebuild's size, a handle to pick. */
  async onUpdate(item, changes, options) {
    if (item.type !== "weapon" || !item.parent?.items || !options?.[FOLLOW]) return;
    await Capacity.sync(item.parent);
    await Underbarrels.sync(item.parent);
    await HostMods.after(item);
  },

  /** An upgrade deleted while still in a weapon (not through CPR's sheet, which takes it out first): take it out. */
  async onDelete(upgrade) {
    if (upgrade.type !== "itemUpgrade") return;
    if (upgrade.parent?.items && follows(upgrade)) {
      await Capacity.sync(upgrade.parent);
      await HostMods.syncRebuilds(upgrade.parent);
    }
    const holders = upgrade.parent ? [...upgrade.parent.items] : [...(game.items ?? [])];
    for (const w of holders.filter((i) => i.type === "weapon" && (i.system?.installedItems?.list ?? []).includes(upgrade.id))) {
      const list = w.system.installedItems.list.filter((id) => id !== upgrade.id);
      const res = weaponPlan(w, list, resolverFor(w, upgrade), switchesOn(w.parent, w.id));
      // Always: the dead id comes out and its slots come back, whether or not the weapon's numbers change.
      const used = list.reduce((n, id) => n + (Number(holders.find((i) => i.id === id)?.system?.size) || 0), 0);
      const update = writeSets({ _id: w.id, "system.installedItems.list": list, "system.installedItems.usedSlots": used }, res.sets);
      if (w.parent) await w.parent.updateEmbeddedDocuments("Item", [update], { [DONE]: true });
      else await w.update(update, { [DONE]: true });
    }
  }
};
