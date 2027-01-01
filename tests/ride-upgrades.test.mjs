/** A 2070 vehicle's listed upgrades are mounted on its sheet: in the compendium, and on copies a world already has. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { SHAPES, NEW, OLD, only } from "./helpers/shapes.mjs";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const load = (pack) => readdirSync(path.join(root, "packs/_source", pack)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source", pack, f), "utf8")));
const rides = load("rides-2070").filter((d) => d.flags?.[MOD]?.vehicle2070);
const items = load("items-2070");

const settings = new Map();
const notes = [];
globalThis.ui = { notifications: { info: (m) => notes.push(m) } };
globalThis.game = {
  user: { id: "gm", isGM: true },
  users: { activeGM: { id: "gm" }, find: () => null },
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  settings: { register: (m, k, o) => settings.set(k, o.default), get: (m, k) => settings.get(k), set: async (m, k, v) => settings.set(k, v) },
  actors: [], scenes: [], packs: new Map()
};
const { RideUpgrades, missingUpgrades, modelFor, FIT_SETTING, FIT_VERSION } = await import("../scripts/items/ride-upgrades.js");
RideUpgrades.init();

const ride = (name) => rides.find((d) => d.name.includes(name));
const mounted = (d) => d.items.filter((i) => i.type === "itemUpgrade" && i.flags?.[NEW]?.fitted && i.flags[OLD]?.mounted).map((i) => i.name);

test("the Core Rules' vehicle upgrades are in the Item Compendium, in the module's own words", () => {
  const ups = items.filter((d) => d.type === "itemUpgrade" && d.system.type === "vehicle");
  for (const n of ["NOS", "Armored Chassis", "Heavy Chassis", "Communications Center", "Combat Plow", "Seating Upgrade", "Smuggling Upgrade", "Sealed Environment", "Reinforced Tires", "Reinforced Hull", "Onboard Machine Gun", "Vehicle Heavy Weapon Mount"]) {
    const d = ups.find((u) => u.name === n);
    assert.ok(d, n);
    assert.match(d.system.description.value, /Core Rules \(2070\) • Chapter 11/, `${n}: where it's from`);
    assert.ok(d.system.price.market >= 500, `${n}: a price`);
  }
});

test("a model's listed upgrades are mounted on its sheet, one item per install", () => {
  const cab = mounted(ride("Sasquatch"));
  assert.equal(cab.filter((n) => n === "NOS").length, 3, "NOS [x3]");
  assert.equal(cab.filter((n) => n === "Bulletproof Glass").length, 2, "Bulletproof Glass [x2]");
  for (const n of ["Armored Chassis", "Stalwart Shell", "Communications Center", "Improved Engine", "Turbocharged", "Seating Upgrade", "Security Upgrade (Advanced)", "Racing/Offroad Tires"]) assert.ok(cab.includes(n), n);
  assert.ok(rides.filter((d) => mounted(d).length).length > 150, "most models list upgrades");
  assert.deepEqual(mounted(ride("Thorton Colby C125")), [], "a stock model has none");
  for (const d of rides) {
    // What's fitted to a gun on a mount is the gun's.
    const onGuns = new Set(d.items.filter((x) => x.type === "weapon" && x.flags[MOD]?.mount).flatMap((x) => x.system.installedItems.list));
    for (const i of d.items.filter((x) => x.type === "itemUpgrade")) {
      assert.equal(i.system.type, onGuns.has(i._id) ? "weapon" : "vehicle", `${d.name}: ${i.name}`);
      assert.equal(i._key, `!actors.items!${d._id}.${i._id}`);
      assert.ok(!("folder" in i), `${d.name}: ${i.name} carries no folder`);
    }
    assert.equal(new Set(d.items.map((i) => i._id)).size, d.items.length, `${d.name}: item ids are its own`);
  }
});

test("what a world's copy still lacks, counting copies and leaving its own fittings alone", () => {
  const want = ride("Sasquatch").items;
  assert.equal(missingUpgrades([], want).length, mounted(ride("Sasquatch")).length);
  const some = [{ name: "NOS", type: "itemUpgrade" }, { name: "Armored Chassis", type: "itemUpgrade" }, { name: "NOS", type: "gear" }];
  const add = missingUpgrades(some, want).map((i) => i.name);
  assert.equal(add.filter((n) => n === "NOS").length, 2, "one tank is there already");
  assert.ok(!add.includes("Armored Chassis"));
  assert.deepEqual(missingUpgrades(want, want), [], "nothing twice");
  assert.ok(missingUpgrades([], want).every((i) => i.type === "itemUpgrade"), "its armor and guns aren't touched");
});

test("a world's vehicle finds its model by where it came from, then by name", () => {
  const index = rides.map((d) => ({ _id: d._id, name: d.name }));
  const cab = ride("Sasquatch");
  assert.equal(modelFor({ name: "The Cab", _stats: { compendiumSource: `Compendium.${MOD}.rides-2070.Actor.${cab._id}` } }, index)._id, cab._id);
  assert.equal(modelFor({ name: cab.name.replace(/[“”]/g, '"').replace(/’/g, "'") }, index)._id, cab._id, "straight quotes match curly ones");
  assert.equal(modelFor({ name: "My Own Car" }, index), null);
});

test("the GM's world is refitted once", async () => {
  const cab = ride("Sasquatch");
  const made = [];
  const actor = { name: cab.name, flags: { [MOD]: { vehicle2070: {} } }, items: cab.items.filter((i) => i.type !== "itemUpgrade"), async createEmbeddedDocuments(t, data) { made.push(...data); } };
  game.actors = [actor, { name: "Someone", flags: {}, items: [] }];
  game.packs.set(`${MOD}.rides-2070`, { getIndex: async () => rides.map((d) => ({ _id: d._id, name: d.name })), getDocument: async (id) => rides.find((d) => d._id === id) });
  await RideUpgrades.ready();
  assert.equal(made.length, mounted(cab).length);
  assert.ok(made.every((i) => !("_id" in i) && i.flags[NEW].fitted && i.flags[OLD].mounted));
  assert.equal(settings.get(FIT_SETTING), FIT_VERSION);
  assert.equal(notes.length, 1);
  made.length = 0;
  await RideUpgrades.ready();
  assert.equal(made.length, 0, "not again");
});

for (const shape of SHAPES) {
  test(`${shape}: a gun whose seat the copy no longer has goes to the first seat that fires`, async () => {
    const model = rides.find((d) => d.items.some((i) => i.type === "weapon" && i.flags[MOD]?.onboard));
    const d = only(shape, model);
    // Its seats were rebuilt: other ids, and the first one doesn't fire.
    const seats = shape === NEW
      ? { vehicle: { v: 1, kind: "land", seats: [{ id: "n1", name: "Driver", places: 1, fires: false, crew: [] }, { id: "n2", name: "Gun", places: 1, fires: true, crew: [] }] } }
      : { positions: [{ id: "n1", name: "Driver", canControlWeapons: false }, { id: "n2", name: "Gun", canControlWeapons: true }] };
    const made = [];
    const actor = { name: d.name, flags: { ...d.flags, [shape]: seats }, items: [], async createEmbeddedDocuments(t, data) { made.push(...data); }, async updateEmbeddedDocuments() {} };
    game.actors = [actor];
    game.packs.set(`${MOD}.rides-2070`, { getIndex: async () => rides.map((r) => ({ _id: r._id, name: r.name })), getDocument: async (id) => rides.find((r) => r._id === id) });
    await RideUpgrades.refit();
    const gun = made.find((i) => i.type === "weapon");
    assert.equal(gun.flags[shape][shape === NEW ? "seat" : "mountedPosition"], "n2");
    if (shape === OLD) assert.ok(made.every((i) => !i.flags[NEW]), "a vehicle on the old data gets no marks of the new");
    game.actors = [];
  });
}
