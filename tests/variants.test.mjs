/** Upgrades that are several in one entry: the choice is asked once fitted, kept as a flag, and writes what it can. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const items = readdirSync(path.join(root, "packs/_source/items-2070")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source/items-2070", f), "utf8")));
const lang = JSON.parse(readFileSync(path.join(root, "lang/en.json"), "utf8")).NEONHUB.Variants;
const named = (n, type = "itemUpgrade") => items.find((d) => d.name === n && d.type === type);
const hooks = {};
const asked = [];
globalThis.foundry = { applications: { api: { DialogV2: { wait: async (o) => (asked.push(o), typeof asked.answer === "function" ? asked.answer(o) : asked.answer ?? null) } } } };
globalThis.Hooks = { on: (name, fn) => (hooks[name] = [...(hooks[name] ?? []), fn]) };
globalThis.ui = { notifications: { warn() {}, info() {} } };
globalThis.game = {
  user: { id: "me", isGM: true }, users: { activeGM: { id: "me" } }, items: { get: () => null }, actors: [], scenes: [],
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  settings: { register() {}, get: () => 0, set: async () => {} }
};
const V = await import("../scripts/items/variants.js");
const { WeaponMods } = await import("../scripts/items/weapon-mods.js");
const { autofireModOf } = await import("../scripts/items/autofire-mods.js");
WeaponMods.init();
V.Variants.init();

const BURST = "Burst Mod Internals (Bimodal / Fixed / Selective)";
const BLADE = "Bladesmith (Barbed / Guided / Serrated / Sharpened / Volatile)";
const PLATING = "Modified Plating (Electric / Thermal / Toxic)";
const up = (name, flags = {}, over = {}) => ({ ...structuredClone(named(name)), ...over, flags: { [MOD]: { ...named(name).flags[MOD], ...flags } } });
const modifier = (value) => ({ type: "modifier", value, isSituational: false, onByDefault: false });

test("in the pack: every entry with a choice is known, with the options its own name lists, and each has its words", () => {
  const seen = new Set();
  for (const d of items.filter((i) => i.type === "itemUpgrade")) {
    const spec = V.variantSpec(d);
    if (!spec) continue;
    seen.add(spec.key);
    const listed = /\(([^)]+ \/ [^)]+)\)$/.exec(d.name)?.[1].split(" / ").map((s) => s.toLowerCase()).sort()
      ?? /^(\w+)\/(\w+) /.exec(d.name)?.slice(1).map((s) => s.toLowerCase()).sort(); // "Racing/Offroad Tires"
    if (spec.options) assert.deepEqual([...spec.options].sort(), listed, d.name);
    assert.equal(V.variantOf(d), null, `${d.name}: nothing chosen as it ships`);
    assert.equal(typeof lang.Hint[spec.key], "string", `${spec.key} has its question`);
    for (const o of spec.options ?? Object.values(spec.rows).flat()) assert.equal(typeof lang.Option[spec.key][o], "string", `${spec.key}.${o} has its label`);
    for (const row of Object.keys(spec.rows ?? {})) assert.equal(typeof lang.Row[row], "string");
  }
  assert.deepEqual([...seen].sort(), V.VARIANTS.map((v) => v.key).sort(), "and every one of them is in the pack");
  assert.deepEqual(V.variantSpec(named(BURST)).options, ["fixed", "bimodal", "selective"]);
  assert.deepEqual(V.variantSpec(named("Weapon Tuning")).rows, { accuracy: ["dmgminus", "hitminus"], ergonomics: ["slot", "hitplus"], power: ["dmgplus", "ablation"], weight: ["reload", "heavy"] });
  for (const n of ["Conversion Kit (Assault / Carbine / DMR / PDW / Payload / Ramjet / Rifle / SBR)", "Para Bellum (SP 12 or lower / SP 13 or higher)", "Sniping Scope"]) assert.equal(V.variantSpec(named(n)), null, n);
  assert.equal(V.variantSpec({ type: "cyberware", name: "Modified Plating" }), null);
});

test("the choice made: its flag, or the one option a renamed copy keeps", () => {
  assert.equal(V.variantOf(up(BLADE, { variant: "Barbed" })), "barbed");
  assert.equal(V.variantOf(up(BLADE, { variant: "blunt" })), null, "not one of its options");
  assert.equal(V.variantOf(up(BLADE, {}, { name: "Bladesmith (Volatile)" })), "volatile");
  assert.equal(V.variantOf(up(PLATING, { variant: "thermal" })), "thermal");
  assert.equal(V.variantOf(up("Weapon Tuning", { variant: "dmgminus slot dmgplus reload" })), "dmgminus slot dmgplus reload");
  assert.equal(V.variantOf(up("Weapon Tuning", { variant: "slot dmgminus dmgplus reload" })), null, "row order");
  assert.equal(V.variantOf(up("Weapon Tuning", { variant: "dmgminus slot dmgplus" })), null, "one in each row");
  assert.deepEqual(V.tuningOf(up("Weapon Tuning", { variant: "hitminus hitplus ablation heavy" })), { accuracy: "hitminus", ergonomics: "hitplus", power: "ablation", weight: "heavy" });
  assert.equal(V.tuningOf(up("Weapon Tuning")), null);
  assert.equal(V.tuningOf(up(BLADE, { variant: "barbed" })), null);
});

test("what a choice writes: the flag, Burst Mod Internals' Autofire, Weapon Tuning's slot and damage", () => {
  assert.deepEqual(V.variantUpdate(up(BLADE), "Serrated"), { [`flags.${MOD}.variant`]: "serrated" });
  assert.equal(V.variantUpdate(up(BLADE), "fixed"), null);
  assert.equal(V.variantUpdate(up("Sniping Scope"), "fixed"), null);
  assert.deepEqual(V.variantUpdate(up(BURST), "fixed"), { [`flags.${MOD}.variant`]: "fixed", [`flags.${MOD}.autofireMod`]: { none: true } });
  assert.deepEqual(V.variantUpdate(up(BURST), "bimodal"), { [`flags.${MOD}.variant`]: "bimodal", [`flags.${MOD}.autofireMod`]: { none: true } });
  assert.deepEqual(V.variantUpdate(up(BURST), "selective"), { [`flags.${MOD}.variant`]: "selective" });
  assert.deepEqual(V.variantUpdate(up(BURST, { variant: "fixed", autofireMod: { none: true } }), "selective"), { [`flags.${MOD}.variant`]: "selective", [`flags.${MOD}.-=autofireMod`]: null }, "picked again: Autofire comes back");
  assert.deepEqual(V.variantUpdate(up("Weapon Tuning"), "dmgminus slot dmgplus reload"), {
    [`flags.${MOD}.variant`]: "dmgminus slot dmgplus reload", "system.modifiers.slots": modifier(1), "system.modifiers.damage": modifier(3)
  });
  assert.deepEqual(V.variantUpdate(up("Weapon Tuning"), "hitminus hitplus ablation heavy"), {
    [`flags.${MOD}.variant`]: "hitminus hitplus ablation heavy", "system.modifiers.slots": modifier(0), "system.modifiers.damage": modifier(0)
  }, "picked again: the slot and the damage go");
  assert.equal(V.variantUpdate(up("Weapon Tuning"), "slot"), null);
});

/** A sheet: items that take updates the way Foundry would, enough for the flags and numbers these write. */
class Collection extends Map {
  [Symbol.iterator]() {
    return this.values();
  }
}
function sheet(...docs) {
  const actor = { isOwner: true, flags: {}, items: new Collection(), sent: [] };
  const write = (doc, update) => {
    for (const [k, v] of Object.entries(update)) {
      if (k === "_id") continue;
      const parts = k.split(".");
      let at = doc;
      for (const p of parts.slice(0, -1)) at = at[p] ??= {};
      if (parts.at(-1).startsWith("-=")) delete at[parts.at(-1).slice(2)];
      else at[parts.at(-1)] = v;
    }
  };
  actor.updateEmbeddedDocuments = async (type, updates, options) => {
    actor.sent.push(updates);
    for (const u of updates) write(actor.items.get(u._id), u);
  };
  for (const d of docs) {
    d.parent = actor;
    d.update = async (u) => write(d, u);
    actor.items.set(d.id, d);
  }
  return actor;
}

test("once fitted, each is asked for; Burst Mod Internals' answer takes the gun's Autofire with it", async () => {
  const rifle = structuredClone(items.find((d) => d.name === "Assault Rifle" && d.type === "weapon"));
  const burst = up(BURST, {}, { id: "b" });
  const scope = { ...structuredClone(named("Sniping Scope")), id: "s" };
  const gun = { ...rifle, id: "g", flags: { [MOD]: {} }, system: { ...rifle.system, fireModes: { autoFire: 4, suppressiveFire: true }, installedItems: { ...rifle.system.installedItems, list: ["b", "s"] } } };
  const actor = sheet(gun, burst, scope);
  assert.deepEqual(V.unpicked(gun, (id) => actor.items.get(id)).map((u) => u.id), ["b"]);
  assert.equal(gun.system.fireModes.autoFire, 4);

  const refit = hooks.updateItem.at(-1);
  asked.length = 0;
  asked.answer = null;
  refit(gun, { system: { installedItems: { list: ["b", "s"] } } }, {}, "someone-else");
  refit(gun, { system: { equipped: "equipped" } }, {}, "me");
  await new Promise((r) => setTimeout(r));
  assert.equal(asked.length, 0, "only whoever fitted it, and only on a refit");
  refit(gun, { system: { installedItems: { list: ["b", "s"] } } }, {}, "me");
  await new Promise((r) => setTimeout(r));
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].buttons.map((b) => b.action), ["fixed", "bimodal", "selective"]);
  assert.equal(burst.flags[MOD].variant, undefined, "closed without an answer: asked again next time");

  assert.equal(await V.Variants.pick(burst, "bimodal"), "bimodal");
  assert.deepEqual([burst.flags[MOD].variant, autofireModOf(burst).none], ["bimodal", true]);
  assert.deepEqual([gun.system.fireModes.autoFire, gun.system.fireModes.suppressiveFire, gun.flags[MOD].autofireBase.autoFire], [0, false, 4], "no Autofire or Suppressive Fire; the rifle's own kept");
  assert.deepEqual(V.unpicked(gun, (id) => actor.items.get(id)), [], "not asked again");
  assert.equal(await V.Variants.pick(burst, "selective"), "selective");
  assert.deepEqual([gun.system.fireModes.autoFire, gun.system.fireModes.suppressiveFire, gun.flags[MOD].autofireBase], [4, true, undefined], "every mode again");
  assert.equal(await V.Variants.pick(burst, "loud"), null);
  assert.equal(await V.Variants.pick(scope, "fixed"), null, "nothing to choose");
});

test("Weapon Tuning: one dialog, a choice in each row; chrome and armor are asked too", async () => {
  const tuning = up("Weapon Tuning", {}, { id: "t" });
  const plating = up(PLATING, {}, { id: "p" });
  const arm = { id: "a", type: "cyberware", name: "Gorilla Arm", flags: {}, system: { installedItems: { list: ["p"] } } };
  const blade = { id: "k", type: "weapon", name: "Sword", flags: { [MOD]: {} }, system: { isRanged: false, weaponType: "heavyMelee", damage: "3d6", rof: 2, installedItems: { list: ["t"] } } };
  const actor = sheet(tuning, plating, arm, blade);
  asked.length = 0;
  asked.answer = (o) => o.buttons[0].callback(null, { form: { elements: { accuracy: { value: "hitminus" }, ergonomics: { value: "slot" }, power: { value: "dmgplus" }, weight: { value: "heavy" } } } });
  await V.Variants.after(blade);
  assert.equal(asked.length, 1);
  for (const row of ["accuracy", "ergonomics", "power", "weight"]) assert.match(asked[0].content, new RegExp(`<select name="${row}">`));
  assert.equal(tuning.flags[MOD].variant, "hitminus slot dmgplus heavy");
  assert.deepEqual([tuning.system.modifiers.slots, tuning.system.modifiers.damage], [modifier(1), modifier(3)]);

  asked.length = 0;
  asked.answer = "thermal";
  await V.Variants.after(arm);
  assert.deepEqual([asked.length, plating.flags[MOD].variant], [1, "thermal"]);
  await V.Variants.after(arm);
  assert.equal(asked.length, 1, "once");
  actor.isOwner = false;
  plating.flags[MOD].variant = undefined;
  await V.Variants.after(arm);
  assert.equal(asked.length, 1, "not someone who can't write it");
});
