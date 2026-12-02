/** Limits the sheet doesn't keep are said, not enforced: one Enhancement slot per piece of chrome, a Compatibility Rail's slot for a scope. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const items = readdirSync(path.join(root, "packs/_source/items-2070")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source/items-2070", f), "utf8")));
const named = (n, type) => items.find((d) => d.name === n && (!type || d.type === type));
const hooks = {};
const notes = [];
globalThis.Hooks = { on: (name, fn) => (hooks[name] = fn) };
globalThis.ui = { notifications: { warn: (m) => notes.push(m) } };
globalThis.game = { user: { id: "me" }, items: { get: () => null }, i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` } };
const F = await import("../scripts/items/fit-notices.js");
F.FitNotices.init();

const it = (id, name, type) => ({ ...named(name, type), id });
const resolver = (...all) => (id) => all.find((i) => i.id === id) ?? null;

test("a second upgrade in one piece of chrome is noticed, once it's the new one", () => {
  const [a, b] = [it("a", "Epimorphic Skeleton", "itemUpgrade"), it("b", "Hardpoint Bracing", "itemUpgrade")];
  const chrome = (list) => ({ type: "cyberware", name: "Plating", system: { installedItems: { list } } });
  assert.deepEqual(F.enhancementCrowd(chrome([]), ["a"], resolver(a, b)), []);
  assert.deepEqual(F.enhancementCrowd(chrome(["a"]), ["a", "b"], resolver(a, b)).map((u) => u.name), ["Epimorphic Skeleton", "Hardpoint Bracing"]);
  assert.deepEqual(F.enhancementCrowd(chrome(["a", "b"]), ["a", "b"], resolver(a, b)), [], "nothing new went in");
  assert.deepEqual(F.enhancementCrowd(chrome(["a", "b"]), ["a"], resolver(a, b)), []);
  // Chrome inside chrome (an option in a cyberarm) isn't an upgrade; nor is one that says it doesn't count.
  const option = it("o", "Gorilla Arm", "cyberware");
  assert.deepEqual(F.enhancementCrowd(chrome(["a"]), ["a", "o"], resolver(a, option)), []);
  const free = items.find((d) => d.type === "itemUpgrade" && /doesn['’]t count against (its|their) enhancements/i.test(d.system.description.value));
  assert.ok(free, "the pack has one");
  assert.equal(F.takesEnhancementSlot(free), false);
  assert.deepEqual(F.enhancementCrowd(chrome(["a"]), ["a", "f"], resolver(a, { ...free, id: "f" })), []);
  assert.deepEqual(F.enhancementCrowd({ type: "weapon", system: { installedItems: { list: [] } } }, ["a", "b"], resolver(a, b)), []);
});

test("a Compatibility Rail's slot is for a scope", () => {
  const rail = it("r", "Compatibility Rail", "itemUpgrade");
  const scope = it("s", "Sniping Scope", "itemUpgrade");
  const bipod = it("b", "Bipod", "itemUpgrade");
  const drum = it("d", "Drum Magazine", "itemUpgrade");
  assert.equal(F.isRail(rail), true);
  const gun = (slots, list) => ({ type: "weapon", name: "Exotic", system: { installedItems: { slots, list } } });
  assert.equal(F.railMisuse(gun(0, ["r"]), ["r", "s"], resolver(rail, scope)), null, "a scope in the rail");
  assert.equal(F.railMisuse(gun(0, ["r"]), ["r", "b"], resolver(rail, bipod))?.name, "Bipod");
  assert.equal(F.railMisuse(gun(1, ["r"]), ["r", "b"], resolver(rail, bipod)), null, "the weapon's own slot takes it");
  assert.equal(F.railMisuse(gun(1, ["r", "b"]), ["r", "b", "s"], resolver(rail, bipod, scope)), null);
  assert.equal(F.railMisuse(gun(1, ["r", "b"]), ["r", "b", "d"], resolver(rail, bipod, drum))?.name, "Drum Magazine");
  assert.equal(F.railMisuse(gun(0, []), ["b"], resolver(bipod)), null, "no rail: CPR's own slot count says it");
  assert.equal(F.railMisuse(gun(0, ["r", "b"]), ["r", "b"], resolver(rail, bipod)), null, "nothing new went in");
});

test("on a sheet: a notice, and the update goes through as written", () => {
  const [a, b] = [it("a", "Epimorphic Skeleton", "itemUpgrade"), it("b", "Hardpoint Bracing", "itemUpgrade")];
  const parent = { items: { get: resolver(a, b, it("r", "Compatibility Rail", "itemUpgrade"), it("p", "Bipod", "itemUpgrade")) } };
  const changes = { "system.installedItems.list": ["a", "b"] };
  assert.equal(hooks.preUpdateItem({ type: "cyberware", name: "Plating", system: { installedItems: { list: ["a"] } }, parent }, changes), true);
  assert.deepEqual(changes, { "system.installedItems.list": ["a", "b"] });
  assert.match(notes[0], /^NEONHUB\.FitNotices\.Enhancements .*"count":2/);
  assert.equal(hooks.preUpdateItem({ type: "weapon", name: "Exotic", system: { installedItems: { slots: 0, list: ["r"] } }, parent }, { system: { installedItems: { list: ["r", "p"] } } }), true);
  assert.match(notes[1], /^NEONHUB\.FitNotices\.Rail .*Bipod/);
  assert.equal(hooks.preUpdateItem({ type: "cyberware", name: "Plating", system: {}, parent }, { name: "x" }), true);
  assert.equal(notes.length, 2);
});

test("a shield upgrade in worn armor, or an armor upgrade on a shield, is noticed", () => {
  const up = (id, name, forWhat) => ({ id, name, type: "itemUpgrade", system: { type: "armor" }, flags: forWhat ? { "cpr-neon-hub": { upgradeFor: forWhat } } : {} });
  const [hide, carbon, plain] = [up("h", "Armored Hide", "shield"), up("c", "Carbon Plated", "armor"), up("p", "Homebrew Patch")];
  const armor = (isShield, list = []) => ({ type: "armor", name: isShield ? "Bulletproof Shield" : "Light Armorjack", system: { isShield, installedItems: { list } } });
  const resolve = resolver(hide, carbon, plain);
  assert.deepEqual(F.wrongHost(armor(false), ["h", "c", "p"], resolve).map((u) => u.name), ["Armored Hide"]);
  assert.deepEqual(F.wrongHost(armor(true), ["h", "c", "p"], resolve).map((u) => u.name), ["Carbon Plated"]);
  assert.deepEqual(F.wrongHost(armor(false, ["h"]), ["h"], resolve), [], "only when it's newly fitted");
  assert.deepEqual(F.wrongHost({ type: "weapon", system: {} }, ["h"], resolve), []);
  for (const d of items.filter((x) => x.type === "itemUpgrade" && x.system.type === "armor")) assert.match(F.upgradeFor(d), /^(shield|armor)$/, d.name);
  assert.equal(F.upgradeFor(items.find((x) => x.name === "Tower Style")), "shield");
  assert.equal(items.find((x) => x.name === "Tower Style").flags["cpr-neon-hub"].noPopup, true);
  assert.equal(F.upgradeFor(items.find((x) => x.name === "Deployable Shield")), "shield");
  assert.equal(F.upgradeFor(items.find((x) => x.name === "Mag Boots")), "armor");
});

test("armor enhancements say which piece and which classes they're for; the helmet line is head-only", () => {
  const f = (n) => items.find((x) => x.name === n && x.type === "itemUpgrade").flags["cpr-neon-hub"];
  const helmets = ["Flash Visor", "Sound Baffles", "Filter Mask", "Night Visor", "Tac-Comm Suite", "Helmet Lamp", "Shock Liner", "Combat Faceplate"];
  for (const n of helmets) assert.deepEqual([f(n).upgradeFor, f(n).armorWhere], ["armor", "head"], n);
  assert.deepEqual(f("Combat Faceplate").armorClasses, ["heavy", "flak", "metalgear"]);
  assert.deepEqual(f("Shock Liner").armorClasses, ["medium", "heavy", "flak", "metalgear"]);
  assert.deepEqual([f("Mag Boots").armorWhere, f("Mag Boots").armorClasses], ["body", ["flak", "metalgear"]]);
  assert.equal(f("War Paint").armorWhere, "both");
  const size = (n) => items.find((x) => x.name === n && x.type === "itemUpgrade").system.size;
  assert.deepEqual(["Helmet Lamp", "Flash Visor", "Night Visor", "Combat Faceplate"].map(size), [0, 1, 2, 2]);
  const folders = readdirSync(path.join(root, "packs/_source/items-2070")).filter((x) => x.startsWith("folder_armor-")).map((x) => x.split("_")[1]);
  assert.ok(folders.includes("armor-enhancements") && !folders.includes("armor-upgrades"), "Armor Upgrades are Armor Enhancements now");
});
