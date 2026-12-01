/** A Variable Scope Mount, a Magrail Kit and a Smart Scope hold other things, in slots of their own. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const items = readdirSync(path.join(root, "packs/_source/items-2070")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source/items-2070", f), "utf8")));
const named = (n) => items.find((d) => d.name === n);
const hooks = {};
const notes = [];
const settings = new Map();
globalThis.Hooks = { on: (name, fn) => (hooks[name] = fn) };
globalThis.ui = { notifications: { warn: (m) => notes.push(m), info: (m) => notes.push(m) } };
globalThis.game = {
  user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" } }, items: [], actors: [], scenes: [],
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  settings: { register: (m, k, o) => settings.set(k, o.default), get: (m, k) => settings.get(k), set: async (m, k, v) => settings.set(k, v) }
};
const H = await import("../scripts/items/holders.js");
H.Holders.init();

test("in the pack: each holder has its slots, and takes the right kind of thing", () => {
  const mount = named("Variable Scope Mount");
  assert.deepEqual(mount.system.installedItems, { allowed: true, allowedTypes: ["itemUpgrade"], list: [], slots: 3, usedSlots: 0 });
  assert.deepEqual(mount.flags[MOD].holder, { only: "scope", slots: 3 });
  assert.deepEqual([named("Magrail Kit").system.installedItems.slots, named("Magrail Kit").flags[MOD].holder.only], [2, "oneSlot"]);
  assert.deepEqual([named("Smart Scope").system.installedItems.allowedTypes, named("Smart Scope").system.installedItems.slots], [["cyberware"], 2]);
  assert.equal(H.holderOf(named("Sniping Scope")), null);
  assert.equal(H.holderFix(mount), null, "nothing to fix as shipped");
});

test("what goes into which", () => {
  for (const n of ["Sniping Scope", "Long Scope", "Short Scope", "Reflex Sight", "Laser Sight", "Infrared Nightvision Scope", "Gaki Sniping Scope"]) assert.equal(H.fitsHolder("scope", named(n)), true, n);
  for (const n of ["Bipod", "Extended Magazine", "Variable Scope Mount", "Power Rebuild"]) if (named(n)) assert.equal(H.fitsHolder("scope", named(n)), false, n);
  assert.equal(H.fitsHolder("oneSlot", named("Sniping Scope")), true);
  assert.equal(H.fitsHolder("oneSlot", named("Extended Magazine")), false, "it changes capacity");
  assert.equal(H.fitsHolder("oneSlot", named("Power Rebuild")), false, "2 slots");
  assert.equal(H.fitsHolder("oneSlot", named("Variable Scope Mount")), false, "a holder doesn't go in a holder");
  const option = items.find((d) => d.type === "cyberware" && d.system.type === "cyberEye" && !d.system.isFoundational);
  const eye = items.find((d) => d.type === "cyberware" && d.system.type === "cyberEye" && d.system.isFoundational);
  assert.equal(H.fitsHolder("cybereyeOption", option), true, option.name);
  if (eye) assert.equal(H.fitsHolder("cybereyeOption", eye), false, "not the eye itself");
  assert.equal(H.fitsHolder("cybereyeOption", named("Sniping Scope")), false);
});

test("an older copy is given its slots; what doesn't belong is kept out when it's installed", async () => {
  const old = { type: "itemUpgrade", name: "Variable Scope Mount", flags: {}, system: { installedItems: { allowed: false, allowedTypes: ["itemUpgrade"], list: [], slots: 0, usedSlots: 0 } }, updateSource(u) { this.sourced = u; } };
  assert.deepEqual(H.holderFix(old), { "system.installedItems.allowed": true, "system.installedItems.slots": 3 });
  hooks.preCreateItem(old);
  assert.deepEqual(old.sourced, { "system.installedItems.allowed": true, "system.installedItems.slots": 3 });
  assert.deepEqual(H.holderFix({ type: "itemUpgrade", name: "Smart Scope", system: { installedItems: { allowed: true, allowedTypes: ["itemUpgrade"], slots: 2 } } }), { "system.installedItems.allowedTypes": ["cyberware"] });
  assert.equal(H.holderFix({ type: "itemUpgrade", name: "Bipod", system: {} }), null);

  // On a character: a scope goes in, a bipod doesn't (and gives its slot back).
  const scope = { id: "s", ...named("Sniping Scope") };
  const bipod = { id: "b", type: "itemUpgrade", name: "Bipod", system: { type: "weapon", size: 1, description: { value: "" } } };
  const parent = { items: new Map([["s", scope], ["b", bipod]]) };
  const mount = { type: "itemUpgrade", name: "Variable Scope Mount", flags: named("Variable Scope Mount").flags, system: { installedItems: { allowed: true, allowedTypes: ["itemUpgrade"], list: [], slots: 3, usedSlots: 0 } }, parent };
  const changes = { system: { installedItems: { list: ["s", "b"], usedSlots: 2 } } };
  notes.length = 0;
  assert.equal(hooks.preUpdateItem(mount, changes), true, "the write goes on, without the bipod");
  assert.deepEqual(changes.system.installedItems, { list: ["s"], usedSlots: 1 });
  assert.match(notes[0], /Holders\.Only\.scope/);
  // A weapon's own install list isn't touched, nor an update that isn't about installs.
  const untouched = { system: { installedItems: { list: ["b"] } } };
  hooks.preUpdateItem({ type: "weapon", name: "Rifle", system: {}, parent }, untouched);
  assert.deepEqual(untouched.system.installedItems.list, ["b"]);
  assert.equal(hooks.preUpdateItem(mount, { name: "x" }), true);

  // The world's copies, once.
  const world = { ...old, async update(u) { this.updated = u; } };
  game.items = [world];
  await H.Holders.ready();
  assert.deepEqual(world.updated, { "system.installedItems.allowed": true, "system.installedItems.slots": 3 });
  assert.equal(settings.get(H.HOLDER_SETTING), H.HOLDER_VERSION);
  world.updated = null;
  await H.Holders.ready();
  assert.equal(world.updated, null, "not again");
});
