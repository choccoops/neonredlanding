/** Onboard guns come loaded; an empty Vehicle Heavy Weapon Mount asks the GM for a weapon. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { SHAPES, fitted, gunAt, only } from "./helpers/shapes.mjs";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const load = (pack) => readdirSync(path.join(root, "packs/_source", pack)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source", pack, f), "utf8")));
const rides = load("rides-2070").filter((d) => d.flags?.[MOD]?.vehicle2070);
const items = load("items-2070");
const hooks = {};
const notes = [];
globalThis.Hooks = { on: (name, fn) => (hooks[name] = fn) };
globalThis.ui = { notifications: { info: (m) => notes.push(m), warn: (m) => notes.push(m) } };
globalThis.game = { user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" } }, i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` }, packs: new Map(), actors: [], scenes: [] };
const M = await import("../scripts/items/ride-mounts.js");
const { VehicleSource } = await import("../scripts/vehicle-source.js");
const { loadsFor } = await import("../scripts/items/ride-upgrades.js");
M.RideMounts.init();

test("in the pack, onboard guns come loaded: a machine gun with rifle rounds, a Rocket Pod with Armor-Piercing rockets", () => {
  let pods = 0;
  for (const d of rides) {
    for (const gun of d.items.filter((i) => i.type === "weapon" && i.flags?.[MOD]?.onboard)) {
      const [ammoId] = gun.system.installedItems.list;
      const ammo = d.items.find((i) => i._id === ammoId);
      assert.ok(ammo && ammo.type === "ammo", `${d.name}: ${gun.name} has its ammo installed`);
      assert.ok(gun.system.ammoVariety.includes(ammo.system.variety), `${d.name}: ${gun.name} takes it`);
      assert.equal(gun.system.magazine.value, gun.system.magazine.max, `${d.name}: ${gun.name} is full`);
      if (gun.name === "Onboard Rocket Pod") {
        pods++;
        assert.deepEqual([gun.system.magazine.max, ammo.name], [3, "Armor-Piercing Ammunition (Rocket)"]);
      } else assert.ok(ammo.system.amount >= 30, `${d.name}: a spare load aboard`);
    }
  }
  assert.ok(pods >= 5);
});

test("a world's empty onboard gun is loaded from the rounds aboard", () => {
  const gun = (id, extra = {}) => ({ _id: id, type: "weapon", name: "Onboard Machine Gun", flags: { [MOD]: { onboard: true } }, system: { ammoVariety: ["rifle"], magazine: { value: 0, max: 30 }, installedItems: { list: [] }, ...extra } });
  const rounds = { _id: "a1", type: "ammo", name: "Basic Ammunition (Rifle)", flags: { [MOD]: { onboard: true } }, system: { variety: "rifle", amount: 30 } };
  assert.deepEqual(loadsFor([gun("g1"), rounds]), [{ _id: "g1", "system.magazine.value": 30, "system.installedItems.list": ["a1"] }]);
  assert.deepEqual(loadsFor([gun("g1", { magazine: { value: 12, max: 30 } }), rounds]), [], "one with rounds in it is left alone");
  assert.deepEqual(loadsFor([gun("g1", { installedItems: { list: ["a1"] } }), rounds]), [], "one already loaded from them too");
  assert.deepEqual(loadsFor([gun("g1"), { ...rounds, system: { variety: "rocket" } }]), [], "the wrong rounds");
  assert.deepEqual(loadsFor([{ ...gun("g1"), flags: {} }, rounds]), [], "a gun that isn't an upgrade's own");
  assert.deepEqual(loadsFor([gun("g1", { installedItems: { list: ["scope"] } }), rounds])[0]["system.installedItems.list"], ["scope", "a1"], "its attachments stay");
});

for (const shape of SHAPES) {
  test(`${shape}: which mounts are empty, the seat a mounted gun is fired from, and what's on offer`, () => {
    const up = (name, mounted = true) => ({ type: "itemUpgrade", name, flags: mounted ? fitted(shape) : {} });
    const gun = (flags) => ({ type: "weapon", name: "Gun", flags });
    assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount"), up("Vehicle Heavy Weapon Mount")]), 2);
    assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount"), up("Vehicle Heavy Weapon Mount"), gun({ [MOD]: { mount: true } })]), 1);
    assert.equal(M.emptyMounts([up("Vehicle Heavy Weapons Mount"), gun(gunAt(shape, "s1"))]), 0, "a gun someone mounted by hand counts");
    assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount"), gun({ ...gunAt(shape, "s0"), [MOD]: { onboard: true } })]), 1, "an Onboard Machine Gun isn't on the mount");
    assert.equal(M.emptyMounts([up("Dual Weapon Mount")]), 2);
    assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount", false), up("NOS")]), 0, "a mount in the cargo, not fitted");
    const seats = [{ id: "d", kind: "driver", drives: true, fires: true }, { id: "p", kind: "passenger" }, { id: "b", kind: "passenger" }];
    assert.equal(M.gunSeat([...seats, { id: "g", kind: "gunner", fires: true }]).id, "g");
    assert.equal(M.gunSeat(seats).id, "b", "no gunner: a passenger's");
    assert.equal(M.gunSeat([seats[0], { id: "c", kind: "copilot", fires: true }, seats[2]]).id, "c");
    assert.equal(M.gunSeat([seats[0]]).id, "d");
    assert.equal(M.gunSeat([]), null);
    // From the real pack: two-handed ranged weapons only, the three a mount can come with first.
    const offer = M.choices(items.map((d) => ({ _id: d._id, name: d.name, type: d.type, system: d.system })));
    assert.ok(offer.length > 100);
    assert.ok(offer.every((e) => e.type === "weapon" && e.system.isRanged && e.system.handsReq >= 2));
    assert.ok(offer.slice(0, 2).every((e) => M.COMES_WITH.test(e.name)), offer.slice(0, 3).map((e) => e.name).join(" / "));
    assert.ok(!offer.some((e) => /pistol$/i.test(e.name)));
  });
}

for (const shape of SHAPES) {
  test(`${shape}: the GM opening a vehicle with an empty mount is asked, and the weapon goes on the gunner's seat`, async () => {
    const sky = rides.find((d) => d.items.filter((i) => M.MOUNT.test(i.name)).length === 1 && !d.items.some((i) => i.flags?.[MOD]?.mount));
    const d = only(shape, sky);
    const actor = { name: d.name, uuid: `Actor.${d._id}`, flags: d.flags, items: d.items.map((i) => Object.assign(i, { id: i._id })), updates: [] };
    actor.createEmbeddedDocuments = async (t, list) => { for (const data of list) actor.items.push({ id: `new${actor.items.length}`, ...structuredClone(data) }); };
    actor.updateEmbeddedDocuments = async (t, list) => { for (const u of list) { const it = actor.items.find((i) => i.id === u._id); it.system.magazine.value = u["system.magazine.value"]; it.system.installedItems.list = u["system.installedItems.list"]; } };
    actor.update = async (u) => { actor.updates.push(u); for (const [k, v] of Object.entries(u)) { if (k.includes("-=")) delete actor.flags[MOD].mountsLeftEmpty; else actor.flags[MOD].mountsLeftEmpty = v; } };
    const hmg = items.find((i) => /Mk\.? ?31/i.test(i.name) && i.type === "weapon");
    game.packs.set(`${MOD}.items-2070`, { getIndex: async () => items.map((x) => ({ _id: x._id, name: x.name, type: x.type, system: x.system })), getDocument: async (id) => items.find((x) => x._id === id) });
    const asked = [];
    const pick = M.RideMounts.pick;
    // The GM leaves it empty: remembered, and not asked again while the mounts stay the same.
    M.RideMounts.pick = async (a, list, o) => (asked.push(o.empty), "");
    hooks.renderActorSheetV2({ actor });
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual([asked, actor.flags[MOD].mountsLeftEmpty], [[1], 1]);
    M.RideMounts.asked.clear();
    hooks.renderActorSheetV2({ actor });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(asked.length, 1, "left empty: not asked again");
    // Asked for by hand: the HMG is mounted.
    M.RideMounts.pick = async (a, list, o) => (asked.push(o.empty), hmg._id);
    const out = await M.RideMounts.prompt(actor);
    assert.deepEqual(out, { mounted: [hmg.name], left: 0 });
    const mounted = actor.items.find((i) => i.flags?.[MOD]?.mount);
    assert.deepEqual([mounted.name, mounted.flags[MOD].mount, mounted.system.equipped], [hmg.name, true, "equipped"]);
    // It comes loaded: rounds of its kind are aboard, and it's full of them.
    const rounds = actor.items.find((i) => i.type === "ammo" && mounted.system.ammoVariety.includes(i.system.variety));
    assert.ok(rounds && /^Basic Ammunition/.test(rounds.name), rounds?.name);
    assert.ok(rounds.system.amount > 0, "rounds of its kind are aboard (its own machine gun's, here)");
    assert.deepEqual([mounted.system.magazine.value, mounted.system.installedItems.list.includes(rounds.id)], [mounted.system.magazine.max, true]);
    assert.equal(await M.RideMounts.stock(actor), 0, "rounds for it are aboard already");
    assert.equal(VehicleSource.mountedSeat(mounted, { vehicle: actor }), M.gunSeat(VehicleSource.seats(actor)).id);
    assert.equal(actor.flags[MOD].mountsLeftEmpty, undefined);
    assert.equal(M.emptyMounts(actor.items), 0);
    // Nothing more to ask; a player is never asked; a vehicle with its gun isn't either.
    M.RideMounts.asked.clear();
    hooks.renderActorSheetV2({ actor });
    game.user.isGM = false;
    hooks.renderActorSheetV2({ actor: { ...actor, items: d.items.filter((i) => !i.flags?.[MOD]?.mount) } });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(asked.length, 2);
    game.user.isGM = true;
    M.RideMounts.pick = pick;
    M.RideMounts.asked.clear();
  });
}

test("the rounds a mounted gun is loaded with: Basic of its kind, Armor-Piercing where there's no Basic", () => {
  const index = items.map((x) => ({ _id: x._id, name: x.name, type: x.type, system: x.system }));
  const takes = (...kinds) => ({ system: { ammoVariety: kinds } });
  assert.equal(M.ammoFor(takes("rifle"), index).name, "Basic Ammunition (Rifle)");
  assert.equal(M.ammoFor(takes("rocket"), index).name, "Armor-Piercing Ammunition (Rocket)");
  assert.equal(M.ammoFor(takes("grenade"), index).system.variety, "grenade");
  assert.equal(M.ammoFor(takes("nothing"), index), null);
  assert.equal(M.ammoFor({}, index), null);
  const gun = (extra = {}) => ({ type: "weapon", name: "HMG", flags: { [MOD]: { mount: true } }, system: { ammoVariety: ["rifle"], magazine: { max: 100, value: 0 } }, ...extra });
  assert.equal(M.unstocked([gun()]).length, 1);
  assert.equal(M.unstocked([gun(), { type: "ammo", system: { variety: "rifle" } }]).length, 0, "there are rounds for it aboard");
  assert.equal(M.unstocked([gun({ flags: {} })]).length, 0, "not a mount's gun");
  assert.equal(M.unstocked([gun({ system: { ammoVariety: [], magazine: { max: 0 } } })]).length, 0, "nothing to load");
  // In the pack, a model that names its mount's gun has it loaded.
  const grodno = rides.find((d) => d.items.some((i) => i.flags?.[MOD]?.mount));
  const named = grodno.items.find((i) => i.flags?.[MOD]?.mount);
  assert.equal(named.system.magazine.value, named.system.magazine.max, `${grodno.name}: ${named.name} is full`);
  assert.ok(grodno.items.some((i) => i._id === named.system.installedItems.list[0] && i.type === "ammo"));
});
