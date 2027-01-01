import { MODULE_ID } from "../constants.js";
import { Compat, Notify } from "../compat.js";
import { VehicleSource } from "../vehicle-source.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/**
 * A vehicle's listed upgrades, on its sheet. Until 1.28.0 the rides compendium wrote each model's
 * upgrades into its description only: the vehicle sheet's upgrades (itemUpgrades marked as mounted) were empty, and anything counting them (NOS tanks, a Combat Plow)
 * found none. The compendium now ships them mounted; this fits the copies already in a world, once
 * per FIT_VERSION, from the compendium's model of the same source or name.
 */
export const FIT_SETTING = "rideUpgradesMigration";
/** 5: a gun on a Vehicle Heavy Weapon Mount comes loaded too. 4: those guns come loaded (a Rocket Pod with Armor-Piercing rockets, the rockets' basic grade). 3: the guns an upgrade is (an Onboard Machine Gun's rifle, a Rocket Pod's launcher) and their first load are added. 2: an upgrade whose text was another upgrade's (Bulletproof Glass read as the trike's) is corrected from the model. */
export const FIT_VERSION = 5;
export const RIDES_PACK = `${MODULE_ID}.rides-2070`;
/** Creation option: don't ask the GM for a weapon for a mount made this way (ride-mounts.js). */
export const NO_ASK = "neonHubNoMountMenu";

const norm = (s) => String(s ?? "").replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();

/**
 * The upgrades a world's copy of a vehicle still lacks, pure: the compendium model's mounted
 * upgrades, less the ones (by name, counting copies) the copy already has, mounted or in its cargo.
 * @param {object[]} have - the copy's items as plain data ({ name, type })
 * @param {object[]} want - the compendium model's items as plain data
 * @returns {object[]} the items to create
 */
export function missingUpgrades(have = [], want = []) {
  const left = new Map();
  for (const i of have) if (i?.type === "itemUpgrade") left.set(norm(i.name), (left.get(norm(i.name)) ?? 0) + 1);
  const out = [];
  for (const i of want) {
    if (i?.type !== "itemUpgrade" || !VehicleSource.isFitted(i)) continue;
    const n = left.get(norm(i.name)) ?? 0;
    if (n > 0) left.set(norm(i.name), n - 1);
    else out.push(i);
  }
  return out;
}

/**
 * The guns an upgrade is, and their first load, that a world's copy lacks: the model's items
 * flagged `onboard`, less what the copy has of that name and type (counting guns, not rounds).
 */
export function missingOnboard(have = [], want = []) {
  const left = new Map();
  for (const i of have) left.set(`${i?.type}:${norm(i?.name)}`, (left.get(`${i?.type}:${norm(i?.name)}`) ?? 0) + 1);
  const out = [];
  for (const i of want) {
    if (!i?.flags?.[MODULE_ID]?.onboard) continue;
    const key = `${i.type}:${norm(i.name)}`;
    const n = left.get(key) ?? 0;
    if (n > 0) left.set(key, i.type === "ammo" ? n : n - 1);
    else out.push(i);
  }
  return out;
}

const cardText = (i) => String(i?.system?.description?.value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
/** Does a gun's card let it load nothing but Improved Smart Rockets (a VMAT Multi-Launcher)? */
export const onlySmart = (gun) => /Improved Smart Rockets only/i.test(cardText(gun));
/** Can a gun load these rounds: of a kind it takes, and the only ones its card allows when it says so. */
export const takes = (gun, ammo) => (gun?.system?.ammoVariety ?? []).includes(ammo?.system?.variety) && (!onlySmart(gun) || ammo?.system?.type === "smart");
// What a gun is loaded with first when several fit.
const GRADES = ["basic", "armorPiercing"];
const grade = (a) => (GRADES.includes(a.system?.type) ? GRADES.indexOf(a.system.type) : GRADES.length);

/**
 * A vehicle's own guns (an upgrade's, or one on its weapon mount) that are empty with rounds for them aboard: the updates that load each one full
 * from the vehicle's own ammo (the rounds aboard are a gift: none are taken off the stack).
 * @param {object[]} items - the vehicle's items as plain data ({ _id, type, system, flags })
 */
export function loadsFor(items = []) {
  const ammo = items.filter((i) => i.type === "ammo");
  const out = [];
  for (const gun of items) {
    if (gun.type !== "weapon" || !(gun.flags?.[MODULE_ID]?.onboard || gun.flags?.[MODULE_ID]?.mount)) continue;
    const mag = gun.system?.magazine ?? {};
    const list = gun.system?.installedItems?.list ?? [];
    if (Number(mag.value) > 0 || list.some((id) => ammo.some((a) => a._id === id))) continue;
    const fits = ammo.filter((a) => takes(gun, a)).sort((a, b) => grade(a) - grade(b));
    const pick = fits.find((a) => a.flags?.[MODULE_ID]?.onboard) ?? fits[0];
    if (!pick || !(Number(mag.max) > 0)) continue;
    out.push({ _id: gun._id, "system.magazine.value": Number(mag.max), "system.installedItems.list": [...list, pick._id] });
  }
  return out;
}

/**
 * Upgrades on a world's copy whose description isn't the model's for that name (1.28.0 shipped
 * Bulletproof Glass with the trike's text): the updates that put the model's text, price and icon on them.
 */
export function staleText(have = [], want = []) {
  const model = new Map(want.filter((i) => i?.type === "itemUpgrade").map((i) => [norm(i.name), i]));
  const out = [];
  for (const i of have) {
    const m = i?.type === "itemUpgrade" ? model.get(norm(i.name)) : null;
    const text = m?.system?.description?.value;
    if (!m || !text || i.system?.description?.value === text) continue;
    out.push({ _id: i._id, img: m.img, "system.description.value": text, "system.price.market": m.system?.price?.market ?? 0 });
  }
  return out;
}

/** Which compendium model a world's vehicle came from: by where it was imported from, then by name. */
export function modelFor(actor, index = []) {
  const source = String(actor?._stats?.compendiumSource ?? actor?.flags?.core?.sourceId ?? "");
  const id = source.startsWith(`Compendium.${RIDES_PACK}.`) ? source.split(".").pop() : null;
  return index.find((e) => e._id === id) ?? index.find((e) => norm(e.name) === norm(actor?.name)) ?? null;
}

export const RideUpgrades = {
  init() {
    game.settings.register(MODULE_ID, FIT_SETTING, { scope: "world", config: false, type: Number, default: 0 });
  },

  async ready() {
    if (Compat.activeGM?.id !== game.user.id) return;
    if ((Number(game.settings.get(MODULE_ID, FIT_SETTING)) || 0) >= FIT_VERSION) return;
    const { vehicles, upgrades } = await this.refit();
    await game.settings.set(MODULE_ID, FIT_SETTING, FIT_VERSION);
    if (upgrades) Notify.info(L("NEONHUB.RideUpgrades.Fitted", { vehicles, upgrades }));
  },

  /** Every vehicle of ours the world has: the sidebar's, and each unlinked token's own copy. */
  vehicles() {
    const out = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) {
      for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) out.push(tok.actor);
    }
    return out.filter((a) => !!a.flags?.[MODULE_ID]?.vehicle2070);
  },

  /**
   * GM: mount the upgrades each of the world's 2070 vehicles lists and doesn't have yet.
   * @returns {Promise<{ vehicles: number, upgrades: number }>} how many vehicles changed, and upgrades added
   */
  async refit() {
    const done = { vehicles: 0, upgrades: 0 };
    const pack = game.packs?.get(RIDES_PACK);
    if (!game.user.isGM || !pack) return done;
    const index = [...(await pack.getIndex())];
    for (const actor of this.vehicles()) {
      const entry = modelFor(actor, index);
      if (!entry) continue;
      try {
        const model = await pack.getDocument(entry._id);
        const want = [...(model?.items ?? [])].map((i) => (typeof i.toObject === "function" ? i.toObject() : i));
        const add = missingUpgrades([...(actor.items ?? [])].map((i) => ({ name: i.name, type: i.type })), want).map(({ _id, ...rest }) => VehicleSource.itemFor(actor, rest));
        const fix = staleText([...(actor.items ?? [])].map((i) => ({ _id: i.id, name: i.name, type: i.type, system: i.system })), want);
        if (fix.length) await actor.updateEmbeddedDocuments("Item", fix);
        const seats = VehicleSource.seats(actor);
        const guns = missingOnboard([...(actor.items ?? [])].map((i) => ({ name: i.name, type: i.type })), want).map(({ _id, ...rest }) => {
          // The model's seat ids are the copy's too unless its seats were rebuilt: then the first seat that fires.
          let seat = VehicleSource.mountedSeat(rest);
          if (seat && seats.length && !seats.some((s) => s.id === seat)) seat = (seats.find((s) => s.fires) ?? seats[0]).id;
          // The model's gun points at the model's ammo: the copy's gets loaded from its own, below.
          if (rest.type === "weapon") {
            rest.system = { ...rest.system, magazine: { ...rest.system.magazine, value: 0 }, installedItems: { ...rest.system.installedItems, list: [] } };
          }
          return VehicleSource.itemFor(actor, rest, { seat });
        });
        add.push(...guns);
        // A weapon mount among them isn't asked about now: that's for when the GM opens the vehicle.
        if (add.length) await actor.createEmbeddedDocuments("Item", add, { createInstalled: true, [NO_ASK]: true });
        // A gun on its weapon mount gets rounds aboard, then every empty gun of the vehicle's is loaded.
        const { RideMounts } = await import("./ride-mounts.js");
        const stocked = await RideMounts.stock(actor);
        const load = loadsFor([...(actor.items ?? [])].map((i) => ({ _id: i.id, name: i.name, type: i.type, system: i.system, flags: i.flags })));
        if (load.length) await actor.updateEmbeddedDocuments("Item", load);
        if (stocked) done.upgrades += stocked;
        if (!add.length && !fix.length && !load.length && !stocked) continue;
        done.vehicles++;
        done.upgrades += add.length;
      } catch (err) {
        console.warn(`${MODULE_ID} | vehicle upgrades: ${actor.name}`, err);
      }
    }
    return done;
  }
};
