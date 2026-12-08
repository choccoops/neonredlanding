import { MODULE_ID } from "../constants.js";
import { Compat } from "../compat.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
export const VAS_ID = "mmutons-cyberpunk-red-vas";
const ARMOR_IMG = "systems/cyberpunk-red-core/icons/compendium/armor/flak_body.svg";

/**
 * What a vehicle's mounted upgrades do to its numbers (2070 Core Rules Ch.11, Item Compendium
 * Ch. Vehicles), applied for you. A vehicle is an actor with `flags.cpr-neon-hub.vehicle2070`; an
 * upgrade counts while MMuton's vehicle sheet has it mounted (`flags.<VAS>.mounted`).
 *
 * - SDP: Heavy Chassis +20 each, Reinforced Frame +5, Titanic Hull by the vehicle's rooms.
 * - SP: Armored Chassis 13, Light Armored Chassis 10, Cycle Armor 7 (the highest counts); Bulwark
 *   Armor +2 each. It lives where Cyberpunk RED reads SP from: the vehicle's own armor item, kept
 *   at that number, so damage applied to the vehicle is soaked by it.
 * - MOVE: Improved Engine by the vehicle's full SDP (+10 to 50 SDP, +5 to 100, +2 above), twice
 *   that when it's Turbocharged (a Tech's invention for it); each Bulwark Armor past the first -5,
 *   never under 8.
 * - Seats: Seating Upgrade +2 each, Extended Seat +1, on the last seat that isn't the driver's.
 * - Glass: Bulletproof Glass 15 HP a seat, 30 with two (a trike's, 7).
 * - Ablation: with a Stalwart Shell mounted, each ablation of the vehicle's armor is 1 less.
 * - A suit (an ACPA on the same sheet): cyberware the sheet has installed counts as installed to
 *   Cyberpunk RED too, so its effects apply and its built-in weapons work.
 *
 * The vehicle's numbers with nothing mounted are kept on it (`vehicle2070.base`), worked back from
 * what it had when first seen, so a model's printed stats come out the same with its listed
 * upgrades on. A base worked out before an upgrade counted (`vehicle2070.baseV` under BASE_VERSION)
 * is brought up to date the same way, so the vehicle's numbers stay as they were.
 * What reads plain data is pure (the tests import it).
 */
/** How a kept base was worked out. 2: Turbocharged counted (before, a Turbocharged engine's doubled MOVE was left in the base). */
export const BASE_VERSION = 2;
const norm = (s) => String(s ?? "").replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+/g, " ").trim().toLowerCase();

/** Each upgrade that changes a number: what it adds. */
export const EFFECTS = {
  "heavy chassis": { sdp: 20 },
  "reinforced frame": { sdp: 5 },
  "armored chassis": { armor: 13 },
  "light armored chassis": { armor: 10 },
  "cycle armor": { armor: 7 },
  "bulwark armor": { sp: 2, bulwark: 1 },
  "improved engine": { engine: 1 },
  "turbocharged": { turbo: 1 },
  "seating upgrade": { seats: 2 },
  "extended seat": { seats: 1 },
  "bulletproof glass": { glass: 1 },
  "titanic hull": { titanic: 1 },
  "housing capacity": { rooms: 1 },
  "stalwart shell": { stalwart: 1 }
};

/** Titanic Hull's SDP by how many rooms the vehicle has. */
export const titanicSdp = (rooms) => (rooms >= 13 ? 380 : rooms >= 9 ? 250 : rooms >= 5 ? 180 : 100);

/** An upgrade's effect by its name ("Security Upgrade (Advanced)" is a Security Upgrade), or null. */
export function effectOf(name) {
  const raw = String(name ?? "").trim().toLowerCase();
  if (/^bulletproof glass \(bicycle\)$/.test(raw)) return { trikeGlass: 1 };
  return EFFECTS[norm(name)] ?? null;
}

/** An Improved Engine's MOVE, by the vehicle's full SDP. */
export const engineMove = (sdp) => (sdp <= 50 ? 10 : sdp <= 100 ? 5 : 2);

/** What a set of mounted upgrades adds up to. */
export function tally(names = []) {
  const t = { sdp: 0, armor: 0, sp: 0, bulwark: 0, engine: 0, turbo: 0, seats: 0, glass: 0, trikeGlass: 0, titanic: 0, rooms: 0, stalwart: 0 };
  for (const n of names) {
    const e = effectOf(n);
    if (!e) continue;
    t.sdp += e.sdp ?? 0;
    t.armor = Math.max(t.armor, e.armor ?? 0);
    t.sp += e.sp ?? 0;
    t.bulwark += e.bulwark ?? 0;
    t.engine = Math.max(t.engine, e.engine ?? 0);
    t.turbo = Math.max(t.turbo, e.turbo ?? 0);
    t.seats += e.seats ?? 0;
    t.glass += e.glass ?? 0;
    t.trikeGlass = Math.max(t.trikeGlass, e.trikeGlass ?? 0);
    t.titanic = Math.max(t.titanic, e.titanic ?? 0);
    t.rooms += e.rooms ?? 0;
    t.stalwart = Math.max(t.stalwart, e.stalwart ?? 0);
  }
  return t;
}

/** What the engine adds to MOVE: an Improved Engine's bonus, doubled when it's Turbocharged (which is nothing without one). */
export const engineBonus = (t, sdp) => (t.engine ? engineMove(sdp) * (t.turbo ? 2 : 1) : 0);

/**
 * A base kept before Turbocharged counted, brought up to date: the doubled half of the engine's MOVE
 * was left in it, and comes out. `names`: what was mounted when the vehicle's numbers were last right.
 * @returns {object|null} the base to keep, or null when it's current (or nothing changes)
 */
export function baseAt(base, version, names = []) {
  if (!base || (Number(version) || 1) >= BASE_VERSION) return null;
  const t = tally(names);
  if (!t.engine || !t.turbo) return null;
  return { ...base, move: Math.max(0, (Number(base.move) || 0) - engineMove(stats(base, names).sdp)) };
}

/** How thick the glass is: 30 with two installs, 15 with one, a trike's 7, else none. */
export const glassOf = (t) => (t.glass >= 2 ? 30 : t.glass === 1 ? 15 : t.trikeGlass ? 7 : 0);

/**
 * A vehicle's numbers with these upgrades mounted.
 * @param {{ sdp: number, sp: number, move: number, seats: number }} base - with nothing mounted
 * @param {string[]} names - the mounted upgrades
 * @returns {{ sdp: number, sp: number, move: number, seats: number, glass: number }}
 */
export function stats(base, names = []) {
  const t = tally(names);
  const sdp = Math.max(1, (Number(base?.sdp) || 0) + t.sdp + hullSdp(t, base?.rooms));
  const sp = Math.max(Number(base?.sp) || 0, t.armor) + t.sp;
  let move = (Number(base?.move) || 0) + engineBonus(t, sdp);
  if (t.bulwark > 1) move = Math.max(Math.min(move, 8), move - 5 * (t.bulwark - 1));
  return { sdp, sp, move, seats: Math.max(1, (Number(base?.seats) || 1) + t.seats), glass: glassOf(t) };
}

/**
 * The base a vehicle must have had, for its numbers now to be what these upgrades make of it.
 * @param {{ sdp: number, sp: number, move: number, seats: number }} now
 */
export function baseFrom(now, names = []) {
  const t = tally(names);
  const sdpNow = Math.max(1, Number(now?.sdp) || 0);
  const sdp = Math.max(1, sdpNow - t.sdp - hullSdp(t, now?.rooms));
  const spNow = Math.max(0, (Number(now?.sp) || 0) - t.sp);
  // A chassis gives a floor, not a sum: what the vehicle had of its own only shows when it's more.
  const sp = t.armor && spNow <= t.armor ? 0 : spNow;
  const move = Math.max(0, (Number(now?.move) || 0) - engineBonus(t, sdpNow) + (t.bulwark > 1 ? 5 * (t.bulwark - 1) : 0));
  return { sdp, sp, move, seats: Math.max(1, (Number(now?.seats) || 1) - t.seats), ...(Number(now?.rooms) > 0 ? { rooms: Number(now.rooms) } : {}) };
}

/** What a Titanic Hull adds: by the rooms the vehicle is said to have, else by its Housing Capacity installs (at least one). */
function hullSdp(t, rooms) {
  return t.titanic ? titanicSdp(Number(rooms) > 0 ? Number(rooms) : Math.max(1, t.rooms)) : 0;
}

/**
 * Armor ablation with a Stalwart Shell: 1 less each time it's ablated, never below what it was.
 * @param {number} was - ablation before
 * @param {number} next - ablation being written
 */
export const lessAblation = (was, next) => (Number(next) > Number(was) ? Math.max(Number(was), Number(next) - 1) : Number(next));

/** Is this a suit on the vehicle sheet: MMuton's sheet, and not one of the 2070 vehicles. */
export function isSuit(actor) {
  const f = actor?.flags ?? {};
  if (f[MODULE_ID]?.vehicle2070) return false;
  return !!f[MODULE_ID]?.acpa2070 || String(f.core?.sheetClass ?? "").startsWith(`${VAS_ID}.`);
}

/**
 * The seats (MMuton's positions) with a seat count and a glass thickness applied: extra seats go
 * on the last seat that isn't the driver's (a new Passenger Seat when there's only the driver's),
 * and every seat's glass is set, keeping damage it has taken.
 */
export function seatsWith(positions = [], { seats = null, glass = null } = {}) {
  const list = positions.map((p) => ({ ...p }));
  if (glass !== null) {
    for (const p of list) {
      const was = Number(p.glassHpMax) || 0;
      const hurt = Math.max(0, was - (Number(p.glassHp ?? was) || 0));
      p.bulletproofGlass = glass > 0;
      p.glassHpMax = glass;
      p.glassHp = Math.max(0, glass - hurt);
    }
  }
  if (seats !== null && list.length) {
    const others = list.slice(0, -1).reduce((n, p) => n + (Number(p.maxOccupants) || 1), 0);
    if (list.length === 1) {
      const more = seats - (Number(list[0].maxOccupants) || 1);
      if (more > 0) list.push({ ...list[0], id: `${list[0].id}-rear`, name: "Passenger Seat", maxOccupants: more, canControlWeapons: false, grantsTokenControl: false, skills: "Evasion", occupants: [] });
    } else list[list.length - 1].maxOccupants = Math.max(1, seats - others);
  }
  return list;
}

/** The mounted upgrades' names on a vehicle. `items`: plain data ({ name, type, flags }). */
export const mountedNames = (items = []) => items.filter((i) => i.type === "itemUpgrade" && i.flags?.[VAS_ID]?.mounted).map((i) => i.name);

/** The vehicle's own armor among its items: flagged as such, or the generated "… Armor (SPn)". */
export const armorOf = (items = []) => items.find((i) => i.type === "armor" && (i.flags?.[MODULE_ID]?.rideArmor || /\bArmor \(SP\d+\)$/.test(String(i.name ?? "")))) ?? null;

const plain = (i) => ({ id: i.id ?? i._id, name: i.name, type: i.type, flags: i.flags, system: i.system });

export const RideEffects = {
  _queue: new Map(),

  /** Is this one of ours: a 2070 vehicle (not an ACPA or a pet)? */
  fits(actor) {
    return !!actor?.flags?.[MODULE_ID]?.vehicle2070;
  },

  init() {
    const mountChanged = (item, changed) => changed?.flags?.[VAS_ID] !== undefined || "name" in (changed ?? {});
    Hooks.on("updateItem", (item, changed) => {
      if (item.type !== "itemUpgrade" || !this.fits(item.parent) || !mountChanged(item, changed)) return;
      // The mount it had just before, to know the vehicle's numbers with nothing on it.
      const was = changed?.flags?.[VAS_ID] && ("mounted" in changed.flags[VAS_ID] || "-=mounted" in changed.flags[VAS_ID]) ? !item.flags?.[VAS_ID]?.mounted : !!item.flags?.[VAS_ID]?.mounted;
      this.queue(item.parent, { was: { id: item.id, mounted: was } });
    });
    Hooks.on("createItem", (item) => item.type === "itemUpgrade" && this.fits(item.parent) && this.queue(item.parent, { was: { id: item.id, mounted: false } }));
    Hooks.on("deleteItem", (item) => item.type === "itemUpgrade" && this.fits(item.parent) && this.queue(item.parent, { gone: item.flags?.[VAS_ID]?.mounted ? item.name : null }));
    Hooks.on("createActor", (actor) => this.fits(actor) && this.queue(actor));
    // A Stalwart Shell: every ablation of the vehicle's own armor is 1 less.
    Hooks.on("preUpdateItem", (item, changes) => {
      try {
        this.ablate(item, changes);
      } catch (err) {
        console.warn(`${MODULE_ID} | vehicle upgrade effects`, err);
      }
      return true;
    });
    // A suit: cyberware the sheet installs is installed for Cyberpunk RED too.
    Hooks.on("updateItem", (item, changed) => {
      if (item.type !== "cyberware" || changed?.flags?.[VAS_ID] === undefined || !isSuit(item.parent)) return;
      this.syncChrome(item).catch((err) => console.warn(`${MODULE_ID} | suit cyberware`, err));
    });
  },

  /**
   * A vehicle's own armor is being ablated with a Stalwart Shell mounted: 1 less, written into the same update.
   * What it had before comes from the item's stored data: Cyberpunk RED's _ablateArmor changes item.system itself
   * before it sends the update, so that already holds the new number.
   * @returns {boolean} whether the update was changed
   */
  ablate(item, changes) {
    const actor = item?.parent;
    if (item?.type !== "armor" || !this.fits(actor)) return false;
    const items = [...(actor.items ?? [])].map(plain);
    if (armorOf(items)?.id !== item.id || !tally(mountedNames(items)).stalwart) return false;
    let changed = false;
    for (const part of ["bodyLocation", "headLocation"]) {
      const flat = `system.${part}.ablation`;
      const nested = changes?.system?.[part];
      const next = changes?.[flat] ?? nested?.ablation;
      if (next === undefined || next === null) continue;
      const was = item._source?.system?.[part]?.ablation ?? item.system?.[part]?.ablation ?? 0;
      const want = lessAblation(was, next);
      if (want === Number(next)) continue;
      if (changes[flat] !== undefined) changes[flat] = want;
      else nested.ablation = want;
      changed = true;
    }
    return changed;
  },

  /** GM: a suit's cyberware is installed (its effects on, its weapons live) while the sheet has it installed. */
  async syncChrome(item) {
    if (Compat.activeGM?.id !== game.user.id || item?.type !== "cyberware" || !isSuit(item.parent)) return false;
    const on = !!item.flags?.[VAS_ID]?.installed;
    if (!!item.system?.isInstalled === on) return false;
    // Cyberpunk RED works "installed" out from the lists of what's installed where; it isn't a field to set.
    const suit = item.parent;
    const list = suit.system?.installedItems?.list;
    if (!Array.isArray(list)) return false;
    // Installed inside another piece: that piece's list holds it, and the sheet's switch doesn't take it out.
    if (!on && !list.includes(item.id)) return false;
    await suit.update({ "system.installedItems.list": on ? [...list, item.id] : list.filter((id) => id !== item.id) });
    return true;
  },

  /**
   * The GM's client: every vehicle in the world not seen before has its base worked out and its
   * numbers brought to what its upgrades make them (a model listing an Armored Chassis but printed
   * with no SP gets its SP13), once.
   */
  async ready() {
    if (Compat.activeGM?.id !== game.user.id) return 0;
    let n = 0;
    for (const actor of this.vehicles()) {
      const kept = actor.flags[MODULE_ID].vehicle2070;
      // Seen before, and its base is current (or nothing it has mounted is counted differently now).
      if (kept.base && !baseAt(kept.base, kept.baseV, mountedNames([...(actor.items ?? [])].map(plain)))) continue;
      try {
        await this.sync(actor);
        n++;
      } catch (err) {
        console.warn(`${MODULE_ID} | vehicle upgrades: ${actor.name}`, err);
      }
    }
    return n;
  },

  vehicles() {
    const out = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) out.push(tok.actor);
    return out.filter((a) => this.fits(a));
  },

  /** A vehicle's numbers as they stand. */
  now(actor) {
    const items = [...(actor.items ?? [])].map(plain);
    const armor = armorOf(items);
    const seats = (actor.flags?.[VAS_ID]?.positions ?? []).reduce((n, p) => n + (Number(p.maxOccupants) || 1), 0);
    return {
      rooms: Number(actor.flags?.[MODULE_ID]?.vehicle2070?.rooms) || 0,
      sdp: Number(actor.system?.derivedStats?.hp?.max) || 0,
      sp: Number(armor?.system?.bodyLocation?.sp) || 0,
      move: Number(actor.system?.stats?.move?.value) || 0,
      seats: seats || Number(actor.flags?.[MODULE_ID]?.vehicle2070?.seats) || 1
    };
  },

  /** Work out and keep the vehicle's numbers with nothing mounted. `names`: what was mounted when its numbers were as they are. */
  async ensureBase(actor, names = null) {
    if (!this.fits(actor) || actor.flags[MODULE_ID].vehicle2070.base) return false;
    const mounted = names ?? mountedNames([...(actor.items ?? [])].map(plain));
    await actor.update({ [`flags.${MODULE_ID}.vehicle2070.base`]: baseFrom(this.now(actor), mounted), [`flags.${MODULE_ID}.vehicle2070.baseV`]: BASE_VERSION });
    return true;
  },

  /** A change came in: bring the vehicle up to date shortly (the GM's client), once per burst. */
  queue(actor, { was = null, gone = null } = {}) {
    if (Compat.activeGM?.id !== game.user.id) return false;
    const key = actor.uuid ?? actor.id;
    const q = this._queue.get(key) ?? { was: new Map(), gone: [], timer: null };
    if (was && !q.was.has(was.id)) q.was.set(was.id, was.mounted);
    if (gone) q.gone.push(gone);
    clearTimeout(q.timer);
    q.timer = setTimeout(() => {
      this._queue.delete(key);
      this.sync(actor, { was: q.was, gone: q.gone }).catch((err) => console.warn(`${MODULE_ID} | vehicle upgrades`, err));
    }, 150);
    this._queue.set(key, q);
    return true;
  },

  /**
   * GM: set a vehicle's SDP, SP, MOVE, seats and glass to what its mounted upgrades make them.
   * @param {object} [o] - { was: Map<item id, was it mounted before>, gone: names of mounted upgrades just deleted }: the
   *   mounts as they were when the vehicle's numbers were last right, for a vehicle with no base kept yet
   * @returns {Promise<object|null>} the numbers it now has, or null when it isn't a vehicle of ours
   */
  async sync(actor, { was = new Map(), gone = [] } = {}) {
    if (!this.fits(actor) || !game.user.isGM) return null;
    const items = [...(actor.items ?? [])].map(plain);
    const before = () => items.filter((i) => i.type === "itemUpgrade" && (was.has(i.id) ? was.get(i.id) : i.flags?.[VAS_ID]?.mounted)).map((i) => i.name).concat(gone);
    const kept = actor.flags[MODULE_ID].vehicle2070;
    if (!kept.base) await this.ensureBase(actor, before());
    else if ((Number(kept.baseV) || 1) < BASE_VERSION) {
      const fixed = baseAt(kept.base, kept.baseV, before());
      await actor.update({ ...(fixed ? { [`flags.${MODULE_ID}.vehicle2070.base`]: fixed } : {}), [`flags.${MODULE_ID}.vehicle2070.baseV`]: BASE_VERSION });
    }
    const base = actor.flags[MODULE_ID].vehicle2070.base;
    const want = stats(base, mountedNames(items));
    const have = this.now(actor);
    const update = {};
    if (want.sdp !== have.sdp) {
      const hp = Number(actor.system?.derivedStats?.hp?.value) || 0;
      update["system.derivedStats.hp.max"] = want.sdp;
      update["system.derivedStats.hp.value"] = Math.max(0, Math.min(want.sdp, hp + (want.sdp - have.sdp)));
    }
    if (want.move !== have.move) update["system.stats.move.value"] = want.move;
    const positions = actor.flags?.[VAS_ID]?.positions ?? [];
    if (positions.length) {
      const next = seatsWith(positions, { seats: want.seats, glass: want.glass });
      if (JSON.stringify(next) !== JSON.stringify(positions)) update[`flags.${VAS_ID}.positions`] = next;
    }
    if (Object.keys(update).length) await actor.update(update);
    await this._armor(actor, items, want.sp);
    return want;
  },

  /** Keep the vehicle's own armor at its SP: made when it gains one, kept (at SP0) when it loses it. */
  async _armor(actor, items, sp) {
    const armor = armorOf(items);
    const name = `${actor.name} Armor (SP${sp})`;
    if (!armor) {
      if (!(sp > 0)) return null;
      return actor.createEmbeddedDocuments("Item", [{
        name, type: "armor", img: ARMOR_IMG,
        system: { bodyLocation: { sp, ablation: 0 }, headLocation: { sp, ablation: 0 }, isBodyLocation: true, isHeadLocation: true, penalty: 0, equipped: "equipped", usage: "equipped", price: { market: 0 },
          description: { value: `<p>${L("NEONHUB.RideEffects.ArmorText")}</p>` } },
        flags: { [MODULE_ID]: { rideArmor: true } }
      }]);
    }
    if ((Number(armor.system?.bodyLocation?.sp) || 0) === sp && armor.name === name) return null;
    return actor.updateEmbeddedDocuments("Item", [{ _id: armor.id, name, "system.bodyLocation.sp": sp, "system.headLocation.sp": sp, [`flags.${MODULE_ID}.rideArmor`]: true }]);
  },

  /** What a vehicle's upgrades make of it, without changing anything: { base, now, want, mounted }. */
  preview(actor) {
    if (!this.fits(actor)) return null;
    const items = [...(actor.items ?? [])].map(plain);
    const mounted = mountedNames(items);
    const now = this.now(actor);
    const kept = actor.flags[MODULE_ID].vehicle2070;
    const base = kept.base ? baseAt(kept.base, kept.baseV, mounted) ?? kept.base : baseFrom(now, mounted);
    return { base, now, want: stats(base, mounted), mounted };
  }
};
