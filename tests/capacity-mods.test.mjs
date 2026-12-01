/** Capacity attachments read the Capacity Chart by the weapon they're on, and carry the number as CPR's magazine modifier. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const items = readdirSync(path.join(root, "packs/_source/items-2070")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source/items-2070", f), "utf8")));
const named = (n, type) => items.find((d) => d.name === n && (!type || d.type === type));
const hooks = {};
const notes = [];
globalThis.Hooks = { on: (name, fn) => (hooks[name] = [...(hooks[name] ?? []), fn]) };
globalThis.ui = { notifications: { warn: (m) => notes.push(m), info: (m) => notes.push(m) } };
globalThis.game = {
  user: { id: "me", isGM: true }, users: { activeGM: { id: "me" } }, items: { get: () => null }, actors: [], scenes: [],
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  settings: { register() {}, get: () => 0, set: async () => {} }
};
const C = await import("../scripts/items/capacity-mods.js");
const { WeaponMods, weaponPlan } = await import("../scripts/items/weapon-mods.js");
WeaponMods.init();

const up = (id, name) => ({ ...named(name, "itemUpgrade"), id });
const gun = (id, name, list = [], extra = {}) => {
  const d = named(name, "weapon");
  return { ...d, id, system: { ...d.system, installedItems: { ...d.system.installedItems, list }, ...extra } };
};
const resolver = (...all) => (id) => all.find((i) => i.id === id) ?? null;

test("the chart is the book's: every capacity attachment's own text, row by row", () => {
  const columns = { "Extended Magazine": "extended", "Drum Magazine": "drum", "Belt Box": "beltBox", "Backpack Magazine": "backpack" };
  for (const [name, column] of Object.entries(columns)) {
    const text = named(name).system.description.value.replace(/<[^>]+>/g, " ");
    const rows = [...text.matchAll(/([A-Z][A-Za-z ()]+?) \+(\d+)(?=[,.])/g)].map((m) => [m[1].trim().toLowerCase(), Number(m[2])]);
    assert.equal(rows.length, 9, name);
    for (const [label, n] of rows) assert.equal(C.CAPACITY[C.ROW_LABEL[label]][column], n, `${name}: ${label}`);
    assert.deepEqual(named(name).flags[MOD].capacityMod, { column }, name);
    assert.deepEqual(C.BY_NAME[name.toLowerCase()], { column }, name);
  }
  assert.equal(Object.keys(C.CAPACITY).length, 9);
  assert.deepEqual(named("Expanded Battery").flags[MOD].capacityMod, { column: "extended", battery: true });
  assert.deepEqual(named("Kinetic Recycler").flags[MOD].capacityMod, { halve: true });
  for (const [name, flag] of Object.entries(C.BY_NAME)) assert.deepEqual(items.find((d) => d.name.toLowerCase() === name).flags[MOD].capacityMod, flag, name);
  // An older copy, without the flag, is known by its name.
  assert.deepEqual(C.capacityModOf({ type: "itemUpgrade", name: "Drum Magazine", flags: {} }), { column: "drum", name: "Drum Magazine" });
  assert.equal(C.capacityModOf(named("Sniping Scope")), null);
});

test("which row a weapon reads", () => {
  const row = (n, o) => C.capacityRow(named(n, "weapon"), o);
  assert.deepEqual(row("Heavy Pistol"), { row: "pistol" });
  assert.deepEqual(row("Shotgun"), { row: "shotgun" });
  assert.deepEqual(row("Rocket Launcher"), { row: "rocketLauncher" });
  const mg = items.find((d) => d.type === "weapon" && d.system.weaponType === "assaultRifle" && d.system.dvTable === "DV Machine Gun" && !/exotic/i.test(d.system.description.value));
  assert.deepEqual(C.capacityRow(mg), { row: "machineGun" }, mg.name);
  // A machine gun under a Range Table Modification still reads its own table.
  assert.deepEqual(C.capacityRow({ ...mg, system: { ...mg.system, dvTable: "DV Carbine", description: { value: "" } }, flags: { [MOD]: { dvTableBase: "DV Machine Gun" } } }), { row: "machineGun" });
  assert.deepEqual(row("Assault Rifle"), { row: "assaultRifle" });
  // A crossbow by its card, even one CPR types as a rifle; a plain bow and the generic Bow / Crossbow have no row.
  assert.deepEqual(row("Constitutional Arms Frontier"), { row: "crossbow" });
  assert.deepEqual(row("Centurian Essentials Rocket-Slinger"), { row: "crossbow" });
  assert.deepEqual(row("Everest Ventureware Ridgeline"), { reason: "CapNoRow" });
  assert.deepEqual(row("Bow / Crossbow"), { reason: "CapNoRow" });
  assert.deepEqual(row("Bow / Crossbow (Excellent, Power)"), { reason: "CapNoRow" });
  assert.deepEqual(C.capacityRow({ type: "weapon", name: "Old Crossbow", system: { isRanged: true, weaponType: "bow" } }), { row: "crossbow" }, "a card-less copy, by its name");
  // An Exotic reads the row its Class line names; one that names none has no row.
  assert.deepEqual(row("Militech Stalker"), { row: "sniperRifle" });
  assert.deepEqual(row("Budget Arms Crisp-ER"), { reason: "CapNoRow" });
  // A battery weapon takes no magazine; an Expanded Battery reads the row of its own type.
  assert.deepEqual(row("Microwaver"), { reason: "CapBattery" });
  assert.deepEqual(row("Microwaver", { battery: true }), { row: "pistol" });
  assert.deepEqual(row("Heavy Pistol", { battery: true }), { reason: "CapNotBattery" });
  assert.deepEqual(C.capacityRow(named("Sword", "weapon") ?? { type: "weapon", system: { isRanged: false } }), { reason: "CapNoRow" });
});

test("fitting: one per weapon, and none where the chart has no row", () => {
  const ext = up("e", "Extended Magazine");
  const drum = up("d", "Drum Magazine");
  const bat = up("b", "Expanded Battery");
  const pistol = gun("g", "Heavy Pistol");
  let res = C.capacityPlan(pistol, ["e"], resolver(ext));
  assert.deepEqual([res.list, res.refused], [["e"], []]);
  res = C.capacityPlan(gun("g", "Heavy Pistol", ["e"]), ["e", "d"], resolver(ext, drum));
  assert.deepEqual([res.list, res.refused.map((r) => [r.item.name, r.reason, r.other.name])], [["e"], [["Drum Magazine", "CapOne", "Extended Magazine"]]]);
  res = C.capacityPlan(pistol, ["e", "d"], resolver(ext, drum));
  assert.deepEqual([res.list, res.refused.map((r) => r.reason)], [["e"], ["CapOne"]], "two at once: the first stays");
  assert.deepEqual(C.capacityPlan(gun("g", "Bow / Crossbow"), ["e"], resolver(ext)).refused.map((r) => r.reason), ["CapNoRow"]);
  assert.deepEqual(C.capacityPlan(gun("g", "Microwaver"), ["e"], resolver(ext)).refused.map((r) => r.reason), ["CapBattery"]);
  assert.deepEqual(C.capacityPlan(gun("g", "Microwaver"), ["b"], resolver(bat)).refused, []);
  assert.deepEqual(C.capacityPlan(pistol, ["b"], resolver(bat)).refused.map((r) => r.reason), ["CapNotBattery"]);
  // One built in counts as the one.
  res = C.capacityPlan(gun("g", "Everest Ventureware WIP Crossbow"), ["d"], resolver(drum));
  assert.deepEqual(res.refused.map((r) => [r.reason, r.other.name]), [["CapOne", "Extended Magazine"]]);
  // The Weaponbench's question gets the same answer, in words.
  assert.match(WeaponMods.check(gun("g", "Bow / Crossbow"), ext), /^NEONHUB\.RangeMods\.CapNoRow /);
  assert.equal(WeaponMods.check(pistol, ext), null);
  assert.deepEqual(weaponPlan(pistol, ["e"], resolver(ext)).sets, {}, "nothing is written on the weapon itself");
});

test("the number on the attachment: the chart's in a weapon, none loose; a Kinetic Recycler halves what the gun then holds", () => {
  const ext = up("e", "Extended Magazine");
  const rec = up("k", "Kinetic Recycler");
  const pistol = gun("g", "Heavy Pistol", ["e"]);
  assert.equal(pistol.system.magazine.max, 8);
  assert.deepEqual([...C.capacityValues(pistol, ["e"], resolver(ext))], [["e", 6]]);
  assert.deepEqual([...C.capacityValues(gun("g", "Shotgun"), ["k"], resolver(rec))], [["k", -2]], "4 shells: 2 left");
  const odd = gun("g", "Heavy Pistol", [], { magazine: { value: 0, max: 7 } });
  assert.deepEqual([...C.capacityValues(odd, ["k"], resolver(rec))], [["k", -3]], "7 rounds: 4 left (rounded up)");
  assert.deepEqual([...C.capacityValues(pistol, ["e", "k"], resolver(ext, rec))], [["e", 6], ["k", -7]], "8 + 6, halved");
  assert.deepEqual([...C.capacityValues(gun("g", "Microwaver"), ["b"], resolver(up("b", "Expanded Battery")))], [["b", 6]]);

  const mod = (value) => ({ type: "modifier", value, isSituational: false, onByDefault: false });
  assert.deepEqual(C.capacityUpdates([pistol, ext, up("loose", "Drum Magazine")]), [{ _id: "e", "system.modifiers.magazine": mod(6) }]);
  const fitted = { ...ext, system: { ...ext.system, modifiers: { magazine: mod(6) } } };
  assert.deepEqual(C.capacityUpdates([pistol, fitted]), [], "already right");
  assert.deepEqual(C.capacityUpdates([gun("g", "Heavy Pistol"), fitted]), [{ _id: "e", "system.modifiers.magazine": mod(0) }], "taken out: cleared");
  assert.deepEqual(C.capacityUpdates([gun("g", "Shotgun", ["e"]), fitted]), [{ _id: "e", "system.modifiers.magazine": mod(4) }], "moved to a shotgun");
  assert.deepEqual(C.overfull({ system: { magazine: { value: 4, max: 4 } } }, -2), { value: 2, surplus: 2 });
  assert.equal(C.overfull({ system: { magazine: { value: 2, max: 4 } } }, -2), null);
});

test("on a sheet: fitting one writes its number after the weapon's update, taking it out clears it", async () => {
  const ext = up("e", "Extended Magazine");
  const pistol = gun("g", "Heavy Pistol");
  const all = [pistol, ext];
  const updates = [];
  const actor = {
    id: "a", isOwner: true,
    items: { get: (id) => all.find((i) => i.id === id), [Symbol.iterator]: () => all[Symbol.iterator]() },
    async updateEmbeddedDocuments(type, data) {
      updates.push(...data);
      for (const u of data) if (u["system.modifiers.magazine"]) all.find((i) => i.id === u._id).system = { ...all.find((i) => i.id === u._id).system, modifiers: { magazine: u["system.modifiers.magazine"] } };
    }
  };
  pistol.parent = actor;
  ext.parent = actor;
  const options = {};
  const changes = { "system.installedItems.list": ["e"], "system.installedItems.usedSlots": 1 };
  for (const fn of hooks.preUpdateItem) assert.notEqual(fn(pistol, changes, options, "me"), false, "the update goes through");
  assert.deepEqual(changes["system.installedItems.list"], ["e"]);
  pistol.system.installedItems.list = ["e"];
  for (const fn of hooks.updateItem) fn(pistol, changes, options, "me");
  await C.Capacity.sync(actor);
  assert.deepEqual(updates, [{ _id: "e", "system.modifiers.magazine": { type: "modifier", value: 6, isSituational: false, onByDefault: false } }]);
  // Someone else's update isn't followed up here.
  updates.length = 0;
  const out = {};
  for (const fn of hooks.preUpdateItem) fn(pistol, { "system.installedItems.list": [] }, out, "me");
  pistol.system.installedItems.list = [];
  for (const fn of hooks.updateItem) fn(pistol, {}, out, "someone");
  await C.Capacity.sync({ ...actor, isOwner: false });
  assert.deepEqual(updates, []);
  for (const fn of hooks.updateItem) fn(pistol, {}, out, "me");
  await C.Capacity.sync(actor);
  assert.deepEqual(updates.map((u) => u["system.modifiers.magazine"].value), [0]);
  // A refused one never gets there: the list is written without it and its slot is given back.
  notes.length = 0;
  const bow = gun("b", "Bow / Crossbow");
  bow.parent = { items: actor.items };
  const refused = { "system.installedItems.list": ["e"], "system.installedItems.usedSlots": 1 };
  for (const fn of hooks.preUpdateItem) fn(bow, refused, {}, "me");
  assert.deepEqual([refused["system.installedItems.list"], refused["system.installedItems.usedSlots"]], [[], 0]);
  assert.match(notes[0], /CapNoRow/);
});

test("a world that had them fitted before: every character's attachments get their number, once", async () => {
  const ext = up("e", "Extended Magazine");
  const string = up("s", "Reinforced String");
  const pistol = gun("g", "Heavy Pistol", ["e"]);
  const bow = gun("b", "Darra Polytechnic Wasp", ["s"]);
  const all = [pistol, ext, bow, string];
  const written = [];
  const actor = {
    id: "old", name: "V", isOwner: true, system: {},
    items: { get: (id) => all.find((i) => i.id === id), [Symbol.iterator]: () => all[Symbol.iterator]() },
    async updateEmbeddedDocuments(type, data, options) {
      written.push(...data);
      for (const u of data) {
        const i = all.find((x) => x.id === u._id);
        if (u["system.modifiers.magazine"]) i.system = { ...i.system, modifiers: { magazine: u["system.modifiers.magazine"] } };
        if (u["system.damage"]) i.system = { ...i.system, damage: u["system.damage"], handsReq: u["system.handsReq"] };
        if (u[`flags.${MOD}.hostBase.damage`]) i.flags = { [MOD]: { hostBase: { damage: u[`flags.${MOD}.hostBase.damage`], handsReq: u[`flags.${MOD}.hostBase.handsReq`] } } };
      }
    }
  };
  for (const i of all) i.parent = actor;
  game.actors = [actor];
  assert.equal(await WeaponMods.migrate(), 1);
  assert.deepEqual(written, [
    { _id: "e", "system.modifiers.magazine": { type: "modifier", value: 6, isSituational: false, onByDefault: false } },
    { _id: "b", "system.damage": "4d6", "system.handsReq": 2, [`flags.${MOD}.hostBase.damage`]: "3d6", [`flags.${MOD}.hostBase.handsReq`]: 1 }
  ]);
  assert.equal(await WeaponMods.migrate(), 0, "again: nothing");
  game.actors = [];
});
