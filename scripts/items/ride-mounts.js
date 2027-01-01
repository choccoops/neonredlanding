import { MODULE_ID } from "../constants.js";
import { Compat, Notify } from "../compat.js";
import { VehicleSource } from "../vehicle-source.js";
import { NO_ASK, RIDES_PACK, loadsFor, modelFor, onlySmart, takes } from "./ride-upgrades.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ITEMS_PACK = `${MODULE_ID}.items-2070`;

/**
 * A Vehicle Heavy Weapon Mount with nothing on it. It comes with one heavy weapon: a Mk. 31 HMG, an EMG-70
 * Railgun, an M-156E Laramie, "or another heavy weapon whose card allows it" (2070 Core Rules Ch.11). A model that
 * names the gun has it mounted in the pack; for any other, the GM picks one from a menu and it's mounted, loaded, at
 * no cost. They're asked when they open such a vehicle's sheet and when a mount is fitted to one in play: once for
 * each mount, whatever they answer. The sheet's header menu asks again while the mount has never had its free weapon.
 *
 * Kept on the mount upgrade: `mountAsked`, the GM has been asked about it; `mountGunUsed`, its free weapon was taken
 * off the vehicle, so what goes on it next isn't free. On the gun: `mount`, it came with a mount. An older version
 * kept `mountsLeftEmpty` on the vehicle (how many mounts were left empty on purpose): that still counts.
 *
 * A Combat Sidecar's mount comes empty ("buy the weapon separately"), so it isn't one of these.
 * What reads plain data is pure (the tests import it).
 */
export const MOUNT = /^(vehicle heavy weapons? mount|dual weapon mount)\b/i;
/** The heavy weapons the book names for the mount: offered first. */
export const COMES_WITH = /mk\.? ?31|emg-?70|m-?156e? laramie/i;
/** The menu's groups, in order: what this model is listed with, what comes with a first mount, what's made for a mount, then every other Heavy Weapons gun. */
export const GROUPS = ["model", "first", "mount", "heavy"];

const ours = (i) => i?.flags?.[MODULE_ID] ?? {};
const cardText = (i) => String(i?.system?.description?.value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

/**
 * The places for a gun on a vehicle's fitted mounts: [{ id, asked, used }] by the upgrade each is part of. A Dual
 * Weapon Mount adds a second to the one it needs; a model listing both mounts beside it already has the two.
 */
export function mountSlots(items = []) {
  const on = items.filter((i) => i.type === "itemUpgrade" && MOUNT.test(String(i.name ?? "")) && VehicleSource.isFitted(i));
  const slot = (i) => ({ id: i.id ?? i._id, asked: ours(i).mountAsked === true, used: ours(i).mountGunUsed === true });
  const out = on.filter((i) => !/^dual/i.test(i.name)).map(slot);
  const dual = on.find((i) => /^dual/i.test(i.name));
  while (dual && out.length < 2) out.push(slot(dual));
  return out;
}

/** How many guns a vehicle's fitted mounts take. `items`: plain data. */
export const mountCount = (items = []) => mountSlots(items).length;

/** The guns already on a vehicle's mounts: marked as such, or mounted on a seat and not an upgrade's own gun. */
export const mountGuns = (items = []) => items.filter((i) => i.type === "weapon" && (ours(i).mount || (VehicleSource.mountedSeat(i) && !ours(i).onboard)));

/** How many mounts have no gun. */
export const emptyMounts = (items = []) => Math.max(0, mountCount(items) - mountGuns(items).length);

/**
 * How many empty mounts still have their one free weapon to come. A mount whose free weapon was taken off again has had
 * it; a gun put on a seat by hand goes on one of those first.
 */
export function freeMounts(items = []) {
  const slots = mountSlots(items);
  const used = slots.filter((s) => s.used).length;
  const guns = mountGuns(items);
  const came = guns.filter((g) => ours(g).mount).length;
  return Math.max(0, slots.length - used - came - Math.max(0, guns.length - came - used));
}

/** Is there a mount the GM hasn't been asked about? `left`: an older version's count of mounts left empty on purpose. */
export function unasked(items = [], left = 0) {
  const free = freeMounts(items);
  return free > 0 && !(Number(left) >= free) && mountSlots(items).some((s) => !s.asked);
}

/**
 * The seat a mounted gun is fired from: the Gunner's, else the last that fires and doesn't drive, else the last other
 * seat that fires, else any that fires (the driver's), else the last. `seats`: VehicleSource.seats().
 */
export function gunSeat(seats = []) {
  if (!seats.length) return null;
  const rest = seats.slice(1).reverse();
  return seats.find((s) => s.kind === "gunner") ?? [...seats].reverse().find((s) => s.fires && !s.drives) ?? rest.find((s) => s.fires) ?? seats.find((s) => s.fires) ?? rest[0] ?? seats[0];
}

/**
 * Can a weapon come free with a Vehicle Heavy Weapon Mount? The mount comes with a heavy weapon of the owner's choice
 * (owner's ruling, as in the original books). "first": its card says it can be taken with a first mount. "mount": its
 * card says it fits one, or goes on nothing else. "heavy": any other gun fired with Heavy Weapons, bar the Iconics,
 * which are one of a kind. null: none of these.
 * @param {object} weapon - { type, system: { isRanged, weaponSkill, description: { value } }, flags }
 */
export function mountRule(weapon) {
  if (weapon?.type !== "weapon" || !weapon.system?.isRanged) return null;
  const text = cardText(weapon);
  if (/\bfirst (?:install an? )?Vehicle Heavy Weapon Mount\b/i.test(text)) return "first";
  if (/\bVehicle mount only\b|\bFits an? Vehicle Heavy Weapon Mount\b/i.test(text)) return "mount";
  const iconic = weapon.flags?.["cpr-neon-hub"]?.source2070?.chapter === "Iconics";
  return weapon.system.weaponSkill === "Heavy Weapons" && !iconic ? "heavy" : null;
}

/**
 * The weapons a mount can come with, from a compendium index, each with its `group`: the ones the vehicle's own model is
 * listed with, then by what their cards say, the three the book names before the rest.
 * @param {object[]} index - entries with { _id, name, type, system: { isRanged, description } }
 * @param {string[]} model - the names of the guns this model has on its mounts in the compendium
 */
export function choices(index = [], model = []) {
  const own = new Set(model.map((n) => String(n).toLowerCase()));
  const group = (e) => (e.type === "weapon" && own.has(String(e.name).toLowerCase()) ? "model" : mountRule(e));
  const first = (e) => (COMES_WITH.test(e.name) ? 0 : 1);
  return index.map((e) => ({ ...e, group: group(e) })).filter((e) => e.group)
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || first(a) - first(b) || String(a.name).localeCompare(String(b.name)));
}

/**
 * The rounds a gun is loaded with when nobody says otherwise, from a compendium index: Basic Ammunition of the kind it
 * takes, or Armor-Piercing for the kinds with no Basic grade (rockets, grenades), or the only kind its card allows.
 * null when the pack has none.
 * @param {object} weapon - { system: { ammoVariety, description } }
 * @param {object[]} index - entries with { _id, name, type, system: { variety, type } }
 */
export function ammoFor(weapon, index = []) {
  const fits = index.filter((e) => e.type === "ammo" && takes(weapon, e));
  const first = (grade, label) => fits.find((e) => e.system?.type === grade && new RegExp(`^${label} Ammunition \\(`, "i").test(e.name)) ?? fits.find((e) => e.system?.type === grade);
  return (onlySmart(weapon) ? first("smart", "Improved Smart") : first("basic", "Basic") ?? first("armorPiercing", "Armor-Piercing")) ?? null;
}

/**
 * The rounds that come aboard with a mounted gun, a magazine's worth, what it's loaded with first: [{ entry, amount }].
 * A card that lists its load ("Comes loaded: 20 Armor-Piercing, 4 EMP, …") gives that mix.
 */
export function roundsFor(weapon, index = []) {
  const max = Number(weapon?.system?.magazine?.max) || 0;
  if (!max) return [];
  const card = cardText(weapon).match(/Comes loaded: ([^.]+)\./i)?.[1] ?? "";
  const fits = index.filter((e) => e.type === "ammo" && takes(weapon, e));
  const mix = [...card.matchAll(/(\d+) ([\w-]+)/g)].map(([, n, grade]) => ({ entry: fits.find((e) => e.name.toLowerCase().includes(grade.toLowerCase())), amount: Number(n) }));
  if (mix.length && mix.every((m) => m.entry)) return mix;
  const entry = ammoFor(weapon, index);
  return entry ? [{ entry, amount: max }] : [];
}

/** A vehicle's guns on mounts that have no rounds aboard to load: [gun]. `items`: plain data. */
export function unstocked(items = []) {
  const ammo = items.filter((i) => i.type === "ammo");
  return items.filter((i) => i.type === "weapon" && ours(i).mount && Number(i.system?.magazine?.max) > 0 && !ammo.some((a) => takes(i, a)));
}

const plain = (i, parent) => ({ id: i.id ?? i._id, _id: i.id ?? i._id, name: i.name, type: i.type, flags: i.flags, system: i.system, parent });
/** A vehicle's items as plain data that still knows whose they are. */
const itemsOf = (actor) => [...(actor.items ?? [])].map((i) => plain(i, actor));
/** A compendium document as data for a new item. */
const dataOf = (doc) => {
  const data = typeof doc?.toObject === "function" ? doc.toObject() : structuredClone(doc ?? null);
  if (data) for (const k of ["_id", "_key", "folder", "sort"]) delete data[k];
  return data;
};
const warn = (err) => console.warn(`${MODULE_ID} | weapon mounts`, err);

export const RideMounts = {
  /** Vehicles whose menu is open on this client. */
  busy: new Set(),

  fits(actor) {
    return !!actor?.flags?.[MODULE_ID]?.vehicle2070;
  },

  /** One the GM can be asked about: a vehicle in the world, with a vehicle sheet module on to seat its gunner. */
  open(actor) {
    return game.user?.isGM === true && this.fits(actor) && !actor.pack && VehicleSource.active();
  },

  init() {
    Hooks.on("renderActorSheetV2", (sheet) => this.ask(sheet.actor ?? sheet.document));
    // A mount fitted in play, by anyone: the GM's client asks.
    const fitted = (item, was) => {
      const actor = item.parent;
      if (item.type !== "itemUpgrade" || !MOUNT.test(String(item.name ?? "")) || was || !VehicleSource.isFitted(item)) return;
      if (Compat.activeGM?.id === game.user?.id) this.ask(actor, { fitted: true });
    };
    Hooks.on("createItem", (item, options) => fitted(item, options?.[NO_ASK] === true));
    Hooks.on("updateItem", (item, changed) => VehicleSource.changed(changed) && fitted(item, VehicleSource.wasFitted(item, changed)));
    Hooks.on("deleteItem", (item, options, userId) => {
      // With no GM on, whoever took the gun off writes it down: else the mount would offer another free one later.
      const gm = Compat.activeGM;
      if (item.type === "weapon" && ours(item).mount && this.fits(item.parent) && (gm ? gm.id : userId) === game.user?.id) this.spend(item.parent).catch(warn);
    });
    // The menu again, for a mount left empty.
    Hooks.on("getHeaderControlsActorSheetV2", (sheet, controls) => {
      const actor = sheet.actor ?? sheet.document;
      if (!this.open(actor) || !freeMounts(itemsOf(actor))) return;
      controls.unshift({ label: "NEONHUB.RideMounts.Button", icon: "fa-solid fa-crosshairs", action: "neonHubRideMount", onClick: () => this.again(actor).catch(warn) });
    });
  },

  /** Ask by itself, if there's a mount not asked about yet. `fitted`: one was just put on, so an older "leave them empty" doesn't cover it. */
  ask(actor, { fitted = false } = {}) {
    if (!this.open(actor) || this.busy.has(actor.uuid) || !unasked(itemsOf(actor), fitted ? 0 : ours(actor).mountsLeftEmpty)) return null;
    return this.prompt(actor).catch(warn);
  },

  /** The header menu's button. */
  async again(actor) {
    if (this.busy.has(actor.uuid)) return null;
    if (!freeMounts(itemsOf(actor))) return Notify.info(L("NEONHUB.RideMounts.None", { vehicle: actor.name }));
    return this.prompt(actor);
  },

  /** The weapons on offer, from the Item Compendium (2070s). */
  async offer(actor = null) {
    const pack = game.packs?.get(ITEMS_PACK);
    if (!pack) return [];
    const index = [...(await pack.getIndex({ fields: ["system.isRanged", "system.weaponSkill", "system.damage", "system.description.value", "flags.cpr-neon-hub.source2070.chapter"] }))];
    return choices(index, await this.modelGuns(actor));
  },

  /** The guns this model has on its mounts in the rides compendium: a copy made before they came mounted lacks them. */
  async modelGuns(actor) {
    const pack = actor ? game.packs?.get(RIDES_PACK) : null;
    const entry = pack ? modelFor(actor, [...(await pack.getIndex())]) : null;
    const model = entry ? await pack.getDocument(entry._id) : null;
    return [...(model?.items ?? [])].filter((i) => i.type === "weapon" && ours(i).mount).map((i) => i.name);
  },

  /** Ask which weapon (tests replace it). Returns its id in the pack, or "" (null when closed) to leave the mount empty. */
  async pick(actor, list, { empty = 1 } = {}) {
    const option = (e) => `<option value="${esc(e._id)}">${esc(e.name)}${e.system?.damage && e.system.damage !== "0" ? ` (${esc(e.system.damage)})` : ""}</option>`;
    const groups = GROUPS.map((g) => [g, list.filter((e) => e.group === g)]).filter(([, l]) => l.length)
      .map(([g, l]) => `<optgroup label="${esc(L(`NEONHUB.RideMounts.Group.${g}`))}">${l.map(option).join("")}</optgroup>`).join("");
    return Compat.DialogV2.wait({
      window: { title: L("NEONHUB.RideMounts.Title", { vehicle: actor.name }) },
      content: `<p>${L("NEONHUB.RideMounts.Hint", { vehicle: esc(actor.name), n: empty })}</p>
        <p><strong>${L("NEONHUB.RideMounts.Free")}</strong></p>
        <div class="form-group"><input type="search" name="filter" placeholder="${esc(L("NEONHUB.RideMounts.Filter"))}" aria-label="${esc(L("NEONHUB.RideMounts.Filter"))}" autocomplete="off"></div>
        <div class="form-group"><select name="weapon" size="14" aria-label="${esc(L("NEONHUB.RideMounts.Weapon"))}" style="width:100%;height:auto">${groups}</select></div>
        <p class="hint">${L("NEONHUB.RideMounts.Other")}</p>`,
      render: (event, dialog) => {
        const root = dialog?.element;
        const input = root?.querySelector?.("input[name=filter]");
        const select = root?.querySelector?.("select[name=weapon]");
        if (!input || !select) return;
        if (select.options.length) select.selectedIndex = 0;
        input.addEventListener("input", () => {
          const q = input.value.trim().toLowerCase();
          let first = -1;
          [...select.options].forEach((o, i) => {
            o.hidden = !!q && !o.textContent.toLowerCase().includes(q);
            if (!o.hidden && first < 0) first = i;
          });
          for (const g of select.querySelectorAll("optgroup")) g.hidden = [...g.children].every((o) => o.hidden);
          select.selectedIndex = first;
        });
      },
      buttons: [
        { action: "mount", label: L("NEONHUB.RideMounts.Mount"), icon: "fa-solid fa-crosshairs", default: true, callback: (event, button) => button.form?.elements?.weapon?.value || "" },
        { action: "empty", label: L("NEONHUB.RideMounts.Leave"), icon: "fa-solid fa-ban", callback: () => "" }
      ],
      rejectClose: false
    });
  },

  /**
   * GM: the menu, for each of a vehicle's empty mounts that hasn't had its free weapon. However it ends, those mounts
   * have been asked about.
   * @returns {Promise<{ mounted: string[], left: number }>} the weapons mounted, and mounts still to have one
   */
  async prompt(actor) {
    const out = { mounted: [], left: 0 };
    if (!this.open(actor) || this.busy.has(actor.uuid)) return out;
    this.busy.add(actor.uuid);
    const seen = new Set();
    try {
      const list = await this.offer(actor);
      out.left = freeMounts(itemsOf(actor));
      while (out.left > 0 && list.length) {
        for (const s of mountSlots(itemsOf(actor))) seen.add(s.id);
        const id = await this.pick(actor, list, { empty: out.left });
        // Another GM may have answered the same menu on their screen: one free weapon a mount.
        const name = id && freeMounts(itemsOf(actor)) > 0 ? await this.mount(actor, id) : null;
        if (!name) break;
        out.mounted.push(name);
        out.left = freeMounts(itemsOf(actor));
      }
      if (seen.size) await this.remember(actor, seen);
    } finally {
      this.busy.delete(actor.uuid);
    }
    if (out.mounted.length) {
      const seats = VehicleSource.seats(actor);
      Notify.info(L("NEONHUB.RideMounts.Done", { vehicle: actor.name, list: out.mounted.join(", "), seat: gunSeat(seats)?.name ?? "" }));
    }
    // Another mount was fitted while the menu was up.
    if (seen.size && mountSlots(itemsOf(actor)).some((s) => !seen.has(s.id))) this.ask(actor, { fitted: true });
    return out;
  },

  /** These mounts have been asked about. */
  async remember(actor, ids) {
    const updates = mountSlots(itemsOf(actor)).filter((s) => ids.has(s.id) && !s.asked).map((s) => s.id);
    if (updates.length) await actor.updateEmbeddedDocuments("Item", [...new Set(updates)].map((_id) => ({ _id, [`flags.${MODULE_ID}.mountAsked`]: true })));
    if (ours(actor).mountsLeftEmpty !== undefined) await actor.update({ [`flags.${MODULE_ID}.-=mountsLeftEmpty`]: null });
  },

  /** A gun that came with a mount is gone from the vehicle: a mount it leaves empty has had its free weapon. */
  async spend(actor) {
    const items = itemsOf(actor);
    const slot = emptyMounts(items) > 0 ? mountSlots(items).find((s) => !s.used) : null;
    if (slot) await actor.updateEmbeddedDocuments("Item", [{ _id: slot.id, [`flags.${MODULE_ID}.mountGunUsed`]: true }]);
    return !!slot;
  },

  /** GM: put a gun's rounds aboard, on top of a stack of the vehicle's own of the same kind. Returns how many kinds. */
  async supply(actor, guns) {
    const pack = game.packs?.get(ITEMS_PACK);
    if (!pack || !guns.length) return 0;
    const index = [...(await pack.getIndex({ fields: ["system.variety", "system.type"] }))];
    const want = new Map();
    for (const gun of guns) for (const { entry, amount } of roundsFor(gun, index)) want.set(entry._id, { entry, amount: (want.get(entry._id)?.amount ?? 0) + amount });
    const have = itemsOf(actor).filter((i) => i.type === "ammo" && ours(i).onboard);
    const more = [];
    const add = [];
    for (const { entry, amount } of want.values()) {
      const stack = have.find((i) => i.name === entry.name);
      if (stack) {
        more.push({ _id: stack.id, "system.amount": (Number(stack.system?.amount) || 0) + amount });
        continue;
      }
      const data = dataOf(await pack.getDocument(entry._id));
      if (!data) continue;
      data.system = { ...data.system, amount };
      data.flags = { ...(data.flags ?? {}), [MODULE_ID]: { ...ours(data), onboard: true } };
      add.push(data);
    }
    if (more.length) await actor.updateEmbeddedDocuments("Item", more);
    if (add.length) await actor.createEmbeddedDocuments("Item", add);
    return more.length + add.length;
  },

  /**
   * GM: put rounds aboard for every gun on a mount that has none to load. Returns how many kinds of rounds were added.
   */
  async stock(actor) {
    if (!game.user?.isGM || !this.fits(actor)) return 0;
    return this.supply(actor, unstocked(itemsOf(actor)));
  },

  /**
   * GM: put a weapon from the Item Compendium on a vehicle's mount, loaded, with a magazine's worth aboard. It only ever
   * touches the vehicle: nobody pays for it. Returns its name.
   */
  async mount(actor, packId) {
    if (!game.user?.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
    const data = dataOf(await game.packs?.get(ITEMS_PACK)?.getDocument(packId));
    if (!data || data.type !== "weapon") return null;
    const before = new Set(itemsOf(actor).map((i) => i.id));
    const seat = gunSeat(VehicleSource.seats(actor));
    data.flags = { ...(data.flags ?? {}), [MODULE_ID]: { ...ours(data), mount: true } };
    data.system = { ...data.system, equipped: "equipped" };
    await actor.createEmbeddedDocuments("Item", [VehicleSource.itemFor(actor, data, { seat: seat?.id ?? null })]);
    const gun = itemsOf(actor).find((i) => !before.has(i.id) && i.type === "weapon");
    if (gun) {
      await this.supply(actor, [gun]);
      const load = loadsFor(itemsOf(actor)).filter((u) => u._id === gun.id);
      if (load.length) await actor.updateEmbeddedDocuments("Item", load);
    }
    return data.name;
  }
};
