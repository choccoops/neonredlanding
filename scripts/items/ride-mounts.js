import { MODULE_ID } from "../constants.js";
import { Compat, Notify } from "../compat.js";
import { VehicleSource } from "../vehicle-source.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ITEMS_PACK = `${MODULE_ID}.items-2070`;

/**
 * A Vehicle Heavy Weapon Mount with nothing on it. The mount is a swivel for any two-handed ranged
 * weapon, fired by a passenger (Core Rules Ch.11); most models list the mount and not the gun. When
 * the GM opens such a vehicle's sheet they're asked which weapon goes on each empty mount: it's
 * taken from the Item Compendium (2070s), put on the vehicle and mounted on the gunner's seat.
 * "Leave it empty" is remembered, so the question isn't asked again until the mounts change.
 *
 * What reads plain data is pure (the tests import it).
 */
export const MOUNT = /^(vehicle heavy weapons? mount|dual weapon mount)\b/i;
/** The heavy weapons the first mount can come with (Core Rules Ch.11): offered first. */
export const COMES_WITH = /mk\.? ?31|emg-?70|m-?156e? laramie/i;

/** How many guns a vehicle's mounted mounts take (a Dual Weapon Mount takes two). `items`: plain data. */
export function mountCount(items = []) {
  return items.filter((i) => i.type === "itemUpgrade" && MOUNT.test(String(i.name ?? "")) && VehicleSource.isFitted(i))
    .reduce((n, i) => n + (/^dual/i.test(i.name) ? 2 : 1), 0);
}

/** The guns already on a vehicle's mounts: marked as such, or mounted on a seat and not an upgrade's own gun. */
export const mountGuns = (items = []) => items.filter((i) => i.type === "weapon" && (i.flags?.[MODULE_ID]?.mount || (VehicleSource.mountedSeat(i) && !i.flags?.[MODULE_ID]?.onboard)));

/** How many mounts have no gun. */
export const emptyMounts = (items = []) => Math.max(0, mountCount(items) - mountGuns(items).length);

/**
 * The seat a mounted gun is fired from: the Gunner's, else the last seat that fires and doesn't
 * drive, else the last that isn't the first, else the first. `seats`: VehicleSource.seats().
 */
export function gunSeat(seats = []) {
  if (!seats.length) return null;
  const rest = seats.slice(1).reverse();
  return seats.find((s) => s.kind === "gunner") ?? [...seats].reverse().find((s) => s.fires && !s.drives) ?? rest.find((s) => s.fires) ?? rest[0] ?? seats[0];
}

/**
 * The weapons a mount takes, from a compendium index: two-handed ranged ones, the three the mount
 * can come with first, then by name.
 * @param {object[]} index - entries with { _id, name, type, system: { isRanged, handsReq } }
 */
export function choices(index = []) {
  const fits = index.filter((e) => e.type === "weapon" && e.system?.isRanged && Number(e.system?.handsReq) >= 2);
  const first = (e) => (COMES_WITH.test(e.name) ? 0 : 1);
  return fits.sort((a, b) => first(a) - first(b) || String(a.name).localeCompare(String(b.name)));
}

/**
 * The rounds a gun is loaded with when nobody says otherwise, from a compendium index: Basic
 * Ammunition of the kind it takes, or Armor-Piercing for the kinds with no Basic grade (rockets,
 * grenades). null when the pack has neither.
 * @param {object} weapon - { system: { ammoVariety } }
 * @param {object[]} index - entries with { _id, name, type, system: { variety, type } }
 */
export function ammoFor(weapon, index = []) {
  const kinds = weapon?.system?.ammoVariety ?? [];
  const fits = index.filter((e) => e.type === "ammo" && kinds.includes(e.system?.variety));
  const first = (grade) => fits.find((e) => e.system?.type === grade && new RegExp(`^${grade === "basic" ? "Basic" : "Armor-Piercing"} Ammunition \\(`, "i").test(e.name)) ?? fits.find((e) => e.system?.type === grade);
  return first("basic") ?? first("armorPiercing") ?? null;
}

/** A vehicle's guns on mounts that have no rounds aboard to load: [{ gun, kinds }]. `items`: plain data. */
export function unstocked(items = []) {
  const ammo = items.filter((i) => i.type === "ammo");
  return items.filter((i) => i.type === "weapon" && i.flags?.[MODULE_ID]?.mount && Number(i.system?.magazine?.max) > 0
    && !ammo.some((a) => (i.system?.ammoVariety ?? []).includes(a.system?.variety)));
}

const plain = (i, parent) => ({ id: i.id ?? i._id, _id: i.id ?? i._id, name: i.name, type: i.type, flags: i.flags, system: i.system, parent });
/** A vehicle's items as plain data that still knows whose they are. */
const itemsOf = (actor) => [...(actor.items ?? [])].map((i) => plain(i, actor));

export const RideMounts = {
  /** Vehicles asked about in this session (so closing the dialog doesn't bring it straight back). */
  asked: new Set(),

  fits(actor) {
    return !!actor?.flags?.[MODULE_ID]?.vehicle2070;
  },

  init() {
    Hooks.on("renderActorSheetV2", (sheet) => {
      const actor = sheet.actor ?? sheet.document;
      if (!game.user?.isGM || !this.fits(actor) || this.asked.has(actor.uuid)) return;
      const empty = emptyMounts(itemsOf(actor));
      if (!empty || Number(actor.flags?.[MODULE_ID]?.mountsLeftEmpty) === empty) return;
      this.asked.add(actor.uuid);
      this.prompt(actor).catch((err) => console.warn(`${MODULE_ID} | weapon mounts`, err));
    });
  },

  /** The weapons on offer, from the Item Compendium (2070s). */
  async offer() {
    const pack = game.packs?.get(ITEMS_PACK);
    if (!pack) return [];
    return choices([...(await pack.getIndex({ fields: ["system.isRanged", "system.handsReq", "system.damage", "system.weaponType"] }))]);
  },

  /** Ask which weapon (tests replace it). Returns its id in the pack, "" to leave the mount empty for good, or null when closed. */
  async pick(actor, list, { empty = 1 } = {}) {
    const options = list.map((e) => `<option value="${e._id}">${esc(e.name)}${e.system?.damage ? ` (${esc(e.system.damage)})` : ""}</option>`).join("");
    return Compat.DialogV2.wait({
      window: { title: L("NEONHUB.RideMounts.Title", { vehicle: actor.name }) },
      content: `<p>${L("NEONHUB.RideMounts.Hint", { vehicle: esc(actor.name), n: empty })}</p>
        <div class="form-group"><input type="search" name="filter" placeholder="${L("NEONHUB.RideMounts.Filter")}" autocomplete="off"></div>
        <div class="form-group"><select name="weapon" size="12" style="width:100%;height:auto">${options}</select></div>`,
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
          select.selectedIndex = first;
        });
      },
      buttons: [
        { action: "mount", label: L("NEONHUB.RideMounts.Mount"), icon: "fa-solid fa-crosshairs", default: true, callback: (event, button) => button.form?.elements?.weapon?.value || null },
        { action: "empty", label: L("NEONHUB.RideMounts.Leave"), icon: "fa-solid fa-ban", callback: () => "" }
      ],
      rejectClose: false
    });
  },

  /**
   * GM: fit a weapon to each of a vehicle's empty mounts, asking for each.
   * @returns {Promise<{ mounted: string[], left: number }>} the weapons fitted, and mounts still empty
   */
  async prompt(actor) {
    const out = { mounted: [], left: 0 };
    if (!game.user?.isGM || !this.fits(actor)) return out;
    const list = await this.offer();
    let empty = emptyMounts(itemsOf(actor));
    while (empty > 0 && list.length) {
      const id = await this.pick(actor, list, { empty });
      if (id === "") {
        await actor.update({ [`flags.${MODULE_ID}.mountsLeftEmpty`]: empty });
        break;
      }
      if (!id) break;
      const name = await this.mount(actor, id);
      if (!name) break;
      out.mounted.push(name);
      empty = emptyMounts(itemsOf(actor));
    }
    out.left = empty;
    if (out.mounted.length) Notify.info(L("NEONHUB.RideMounts.Done", { vehicle: actor.name, list: out.mounted.join(", ") }));
    return out;
  },

  /**
   * GM: put rounds aboard for every gun on a mount that has none to load (a magazine's worth each,
   * Basic, or Armor-Piercing for rockets and grenades). Returns how many kinds of rounds were added.
   */
  async stock(actor) {
    if (!game.user?.isGM || !this.fits(actor)) return 0;
    const need = unstocked(itemsOf(actor));
    if (!need.length) return 0;
    const pack = game.packs?.get(ITEMS_PACK);
    if (!pack) return 0;
    const index = [...(await pack.getIndex({ fields: ["system.variety", "system.type"] }))];
    const add = new Map();
    for (const gun of need) {
      const entry = ammoFor(gun, index);
      if (!entry) continue;
      const rounds = Number(gun.system.magazine.max) || 0;
      if (add.has(entry._id)) add.get(entry._id).system.amount += rounds;
      else {
        const doc = await pack.getDocument(entry._id);
        const data = typeof doc?.toObject === "function" ? doc.toObject() : structuredClone(doc);
        if (!data) continue;
        delete data._id;
        delete data.folder;
        data.system = { ...data.system, amount: rounds };
        data.flags = { ...(data.flags ?? {}), [MODULE_ID]: { ...(data.flags?.[MODULE_ID] ?? {}), onboard: true } };
        add.set(entry._id, data);
      }
    }
    if (add.size) await actor.createEmbeddedDocuments("Item", [...add.values()]);
    return add.size;
  },

  /** GM: put a weapon from the Item Compendium on a vehicle's mount, on the gunner's seat. Returns its name. */
  async mount(actor, packId) {
    const pack = game.packs?.get(ITEMS_PACK);
    const doc = await pack?.getDocument(packId);
    if (!doc || doc.type !== "weapon") return null;
    const data = typeof doc.toObject === "function" ? doc.toObject() : structuredClone(doc);
    delete data._id;
    delete data.folder;
    const seat = gunSeat(VehicleSource.seats(actor));
    data.flags = { ...(data.flags ?? {}), [MODULE_ID]: { ...(data.flags?.[MODULE_ID] ?? {}), mount: true } };
    data.system = { ...data.system, equipped: "equipped" };
    await actor.createEmbeddedDocuments("Item", [VehicleSource.itemFor(actor, data, { seat: seat?.id ?? null })]);
    // It comes loaded: rounds for it go aboard, and it's filled from them.
    await this.stock(actor);
    const { loadsFor } = await import("./ride-upgrades.js");
    const load = loadsFor(itemsOf(actor));
    if (load.length) await actor.updateEmbeddedDocuments("Item", load);
    if (actor.flags?.[MODULE_ID]?.mountsLeftEmpty !== undefined) await actor.update({ [`flags.${MODULE_ID}.-=mountsLeftEmpty`]: null });
    return data.name;
  }
};
