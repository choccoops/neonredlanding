/** Onboard guns come loaded; an empty Vehicle Heavy Weapon Mount asks the GM for a weapon. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const VAS = "mmutons-cyberpunk-red-vas";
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

test("which mounts are empty, the seat a mounted gun is fired from, and what's on offer", () => {
  const up = (name, mounted = true) => ({ type: "itemUpgrade", name, flags: { [VAS]: mounted ? { mounted: true } : {} } });
  const gun = (flags) => ({ type: "weapon", name: "Gun", flags });
  assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount"), up("Vehicle Heavy Weapon Mount")]), 2);
  assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount"), up("Vehicle Heavy Weapon Mount"), gun({ [MOD]: { mount: true } })]), 1);
  assert.equal(M.emptyMounts([up("Vehicle Heavy Weapons Mount"), gun({ [VAS]: { mountedPosition: "s1" } })]), 0, "a gun someone mounted by hand counts");
  assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount"), gun({ [VAS]: { mountedPosition: "s0" }, [MOD]: { onboard: true } })]), 1, "an Onboard Machine Gun isn't on the mount");
  assert.equal(M.emptyMounts([up("Dual Weapon Mount")]), 2);
  assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount", false), up("NOS")]), 0, "a mount in the cargo, not fitted");
  const seats = [{ id: "d", name: "Driver's Seat", canControlWeapons: true }, { id: "p", name: "Passenger Seat" }, { id: "b", name: "Back Seat" }];
  assert.equal(M.gunSeat([...seats, { id: "g", name: "Gunner", canControlWeapons: true }]).id, "g");
  assert.equal(M.gunSeat(seats).id, "b", "no gunner: a passenger's");
  assert.equal(M.gunSeat([seats[0], { id: "c", name: "Co-Pilot", canControlWeapons: true }, seats[2]]).id, "c");
  assert.equal(M.gunSeat([seats[0]]).id, "d");
  assert.equal(M.gunSeat([]), null);
  // From the real pack: two-handed ranged weapons only, the three a mount can come with first.
  const offer = M.choices(items.map((d) => ({ _id: d._id, name: d.name, type: d.type, system: d.system })));
  assert.ok(offer.length > 100);
  assert.ok(offer.every((e) => e.type === "weapon" && e.system.isRanged && e.system.handsReq >= 2));
  assert.ok(offer.slice(0, 2).every((e) => M.COMES_WITH.test(e.name)), offer.slice(0, 3).map((e) => e.name).join(" / "));
  assert.ok(!offer.some((e) => /pistol$/i.test(e.name)));
});

test("the GM opening a vehicle with an empty mount is asked, and the weapon goes on the gunner's seat", async () => {
  const sky = rides.find((d) => d.items.filter((i) => M.MOUNT.test(i.name)).length === 1 && !d.items.some((i) => i.flags?.[MOD]?.mount));
  const d = structuredClone(sky);
  const actor = { name: d.name, uuid: `Actor.${d._id}`, flags: d.flags, items: d.items.map((i) => Object.assign(i, { id: i._id })), updates: [] };
  actor.createEmbeddedDocuments = async (t, list) => { for (const data of list) actor.items.push({ id: `new${actor.items.length}`, ...structuredClone(data) }); };
  actor.update = async (u) => { actor.updates.push(u); for (const [k, v] of Object.entries(u)) { if (k.includes("-=")) delete actor.flags[MOD].mountsLeftEmpty; else actor.flags[MOD].mountsLeftEmpty = v; } };
  const hmg = items.find((i) => /Mk\.? ?31/i.test(i.name) && i.type === "weapon");
  game.packs.set(`${MOD}.items-2070`, { getIndex: async () => items.map((x) => ({ _id: x._id, name: x.name, type: x.type, system: x.system })), getDocument: async (id) => items.find((x) => x._id === id) });
  const asked = [];
  const pick = M.RideMounts.pick;
  // The GM leaves it empty: remembered, and not asked again while the mounts stay the same.
  M.RideMounts.pick = async (a, list, o) => (asked.push(o.empty), "");
  hooks.renderActorSheet({ actor });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual([asked, actor.flags[MOD].mountsLeftEmpty], [[1], 1]);
  M.RideMounts.asked.clear();
  hooks.renderActorSheet({ actor });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(asked.length, 1, "left empty: not asked again");
  // Asked for by hand: the HMG is mounted.
  M.RideMounts.pick = async (a, list, o) => (asked.push(o.empty), hmg._id);
  const out = await M.RideMounts.prompt(actor);
  assert.deepEqual(out, { mounted: [hmg.name], left: 0 });
  const mounted = actor.items.at(-1);
  assert.deepEqual([mounted.name, mounted.flags[MOD].mount, mounted.system.equipped], [hmg.name, true, "equipped"]);
  assert.equal(mounted.flags[VAS].mountedPosition, M.gunSeat(actor.flags[VAS].positions).id);
  assert.equal(actor.flags[MOD].mountsLeftEmpty, undefined);
  assert.equal(M.emptyMounts(actor.items), 0);
  // Nothing more to ask; a player is never asked; a vehicle with its gun isn't either.
  M.RideMounts.asked.clear();
  hooks.renderActorSheet({ actor });
  game.user.isGM = false;
  hooks.renderActorSheet({ actor: { ...actor, items: d.items.filter((i) => !i.flags?.[MOD]?.mount) } });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(asked.length, 2);
  game.user.isGM = true;
  M.RideMounts.pick = pick;
});
