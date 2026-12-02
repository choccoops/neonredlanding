/** Attachments that rewrite their weapon: damage dice to a cap, ROF, hands, concealable; the weapon's own numbers come back. */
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
const asked = [];
globalThis.foundry = { applications: { api: { DialogV2: { wait: async (o) => (asked.push(o), asked.answer ?? null) } } } };
globalThis.Hooks = { on: (name, fn) => (hooks[name] = [...(hooks[name] ?? []), fn]) };
globalThis.ui = { notifications: { warn: (m) => notes.push(m), info: (m) => notes.push(m) } };
globalThis.game = {
  user: { id: "me", isGM: true }, users: { activeGM: { id: "me" } }, items: { get: () => null }, actors: [], scenes: [],
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  settings: { register() {}, get: () => 0, set: async () => {} }
};
const H = await import("../scripts/items/host-mods.js");
const { DELETE } = await import("../scripts/items/range-mods.js");
const { WeaponMods, weaponPlan, writeSets } = await import("../scripts/items/weapon-mods.js");
WeaponMods.init();

const up = (id, name, flags = {}) => {
  const d = named(name, "itemUpgrade");
  return { ...d, id, flags: { ...d.flags, [MOD]: { ...d.flags[MOD], ...flags } } };
};
const gun = (id, name, list = [], extra = {}, flags = {}) => {
  const d = named(name, "weapon");
  return { ...d, id, flags: { [MOD]: flags }, system: { ...d.system, installedItems: { ...d.system.installedItems, list }, ...extra } };
};
const resolver = (...all) => (id) => all.find((i) => i.id === id) ?? null;
const BASE = `flags.${MOD}.hostBase`;
/** Apply a plan's sets to a plain weapon, as the update would. */
function apply(weapon, sets, list) {
  const w = structuredClone({ ...weapon, parent: undefined });
  w.system.installedItems.list = list;
  for (const [p, v] of Object.entries(sets)) {
    const parts = p.split(".");
    let at = w;
    for (const k of parts.slice(0, -1)) at = at[k] ??= {};
    if (v === DELETE) delete at[parts.at(-1)];
    else at[parts.at(-1)] = v;
  }
  return w;
}

test("in the pack: each of them carries what it does, and the table by name says the same", () => {
  for (const [name, mod] of Object.entries(H.HOST_MODS)) {
    const doc = items.find((d) => d.type === "itemUpgrade" && d.name.toLowerCase() === name);
    assert.ok(doc, name);
    assert.deepEqual(doc.flags[MOD].hostMod, mod, name);
    assert.deepEqual(H.hostModOf({ type: "itemUpgrade", name: doc.name, flags: {} }), { ...mod, name: doc.name, option: null }, `${name}: an older copy`);
  }
  assert.equal(items.filter((d) => d.flags?.[MOD]?.hostMod).length, 9);
  assert.equal(H.hostModOf(named("Sniping Scope")), null);
});

test("damage dice: one more up to the cap, and a weapon over the cap keeps its own", () => {
  assert.equal(H.addDice("4d6", { add: 1, max: 5 }), "5d6");
  assert.equal(H.addDice("5d6", { add: 1, max: 5 }), "5d6");
  assert.equal(H.addDice("6d6", { add: 1, max: 5 }), "6d6", "higher base damage is kept");
  assert.equal(H.addDice("5d6", { add: 1, max: 6 }), "6d6");
  assert.equal(H.addDice("0", { add: 1, max: 5 }), "0");
  assert.equal(H.addDice("2d6+2", { add: 1, max: 5 }), "2d6+2", "left alone when it isn't plain dice");
});

test("a Reinforced String: one more die, two hands, and the bow's own numbers saved; taken out, they come back", () => {
  const string = up("s", "Reinforced String");
  const bow = gun("b", "Darra Polytechnic Wasp");
  assert.deepEqual([bow.system.damage, bow.system.handsReq], ["3d6", 1]);
  const on = H.hostPlan(bow, ["s"], resolver(string));
  assert.deepEqual(on, { list: ["s"], refused: [], misfits: [], barred: [], sets: { "system.damage": "4d6", "system.handsReq": 2, [`${BASE}.damage`]: "3d6", [`${BASE}.handsReq`]: 1 } });
  const fitted = apply(bow, on.sets, ["s"]);
  assert.deepEqual([fitted.system.damage, fitted.system.handsReq, fitted.flags[MOD].hostBase], ["4d6", 2, { damage: "3d6", handsReq: 1 }]);
  assert.deepEqual(H.hostPlan(fitted, ["s"], resolver(string)).sets, {}, "nothing more to write while it stays in");
  const off = H.hostPlan(fitted, [], resolver(string));
  assert.deepEqual(off.sets, { "system.damage": "3d6", "system.handsReq": 1, [BASE]: DELETE });
  const back = apply(fitted, off.sets, []);
  assert.deepEqual([back.system.damage, back.system.handsReq, back.flags[MOD].hostBase], ["3d6", 1, undefined]);
  // A bow already at 4d6 and two hands: only the die moves, and only that is saved.
  const big = gun("b", "Bow / Crossbow");
  assert.deepEqual(H.hostPlan(big, ["s"], resolver(string)).sets, { "system.damage": "5d6", [`${BASE}.damage`]: "4d6" });
  // In a gun it isn't for, it changes nothing, and says so once.
  const misfit = H.hostPlan(gun("g", "Heavy Pistol"), ["s"], resolver(string));
  assert.deepEqual([misfit.sets, misfit.misfits.map((m) => m.name)], [{}, ["Reinforced String"]]);
});

test("the Rechambers, Rapid Fire, a Sawn Off, a Chainsaw Grip, a Folding Structure", () => {
  const sets = (weapon, ...ups) => H.hostPlan(weapon, ups.map((u) => u.id), resolver(...ups)).sets;
  assert.deepEqual(sets(gun("g", "Shotgun"), up("r", "Shotgun Rechamber")), {}, "5d6 and two-handed already");
  const sniper = gun("g", "Sniper Rifle");
  assert.equal(sniper.system.damage, "5d6");
  assert.deepEqual(sets(sniper, up("r", "Sniper Rifle Rechamber")), { "system.damage": "6d6", [`${BASE}.damage`]: "5d6" });
  assert.deepEqual(sets(gun("g", "Shotgun"), up("r", "Sniper Rifle Rechamber")), {}, "not a sniper rifle");
  const pistol = gun("g", "Heavy Pistol");
  assert.equal(pistol.system.rof, 2);
  assert.deepEqual(sets(pistol, up("r", "Rapid Fire")), {}, "ROF2 already: the max");
  assert.deepEqual(sets(sniper, up("r", "Rapid Fire")), { "system.rof": 2, [`${BASE}.rof`]: 1 });
  const shotgun = gun("g", "Shotgun");
  assert.deepEqual(sets(shotgun, up("s", "Sawn Off")), { "system.concealable.concealable": true, [`${BASE}.concealable`]: false });
  // Never on a weapon with Upsized Power (Ch02): fitted beside it, or among the weapon's own mods.
  const beside = H.hostPlan(shotgun, ["u", "s"], resolver(up("u", "Upsized Power"), up("s", "Sawn Off")));
  assert.deepEqual([beside.sets, beside.barred.map((b) => [b.item.name, b.other])], [{}, [["Sawn Off", "upsized power"]]]);
  assert.deepEqual(H.ownMods(named("Sanroo Hello Cutie Matchmaker", "weapon")), ["upsized power"]);
  const built = gun("g", "Sanroo Hello Cutie Matchmaker");
  assert.equal(H.hostPlan(built, ["s"], resolver(up("s", "Sawn Off"))).sets["system.concealable.concealable"], undefined, "its own Upsized Power");
  const older = up("s", "Sawn Off", { hostMod: { concealable: true } });
  assert.deepEqual(H.hostPlan(shotgun, ["u", "s"], resolver(up("u", "Upsized Power"), older)).sets, {}, "a copy flagged before the rule");
  const smg = gun("g", "Heavy SMG");
  assert.equal(smg.system.handsReq, 1);
  assert.deepEqual(sets(smg, up("c", "Chainsaw Grip")), { "system.handsReq": 2, [`${BASE}.handsReq`]: 1 });
  const rifle = gun("g", "Assault Rifle");
  assert.deepEqual(sets(rifle, up("f", "Folding Structure")), { "system.concealable.concealable": true, [`${BASE}.concealable`]: false });
  assert.deepEqual(sets(rifle, up("f", "Folding Structure"), up("d", "Drum Magazine")), {}, "not with a Drum");
  // Two that touch different numbers, then one of them out: only its number goes back.
  const both = sets(sniper, up("r", "Sniper Rifle Rechamber"), up("f", "Rapid Fire"));
  assert.deepEqual(both, { "system.damage": "6d6", "system.rof": 2, [`${BASE}.damage`]: "5d6", [`${BASE}.rof`]: 1 });
  const fitted = apply(sniper, both, ["r", "f"]);
  assert.deepEqual(H.hostPlan(fitted, ["r"], resolver(up("r", "Sniper Rifle Rechamber"), up("f", "Rapid Fire"))).sets, { "system.rof": 1, [`${BASE}.rof`]: DELETE });
  // With the other plans: a Range Table Modification's table and these don't step on each other.
  assert.deepEqual(weaponPlan(sniper, ["r"], resolver(up("r", "Sniper Rifle Rechamber"))).sets, { "system.damage": "6d6", [`${BASE}.damage`]: "5d6" });
  // Written into an update in its own shape, flat or nested.
  assert.deepEqual(writeSets({ "system.installedItems.list": [] }, { "system.rof": 1, [`${BASE}.rof`]: DELETE }), { "system.installedItems.list": [], "system.rof": 1, [`flags.${MOD}.hostBase.-=rof`]: null });
});

test("a Folding Structure waits on its weapon's switch: concealable while folded, and rewritten when it's flipped", async () => {
  const NCM = "cpr-neon-combat-manager";
  const S = await import("../scripts/items/switches.js");
  assert.deepEqual(named("Folding Structure", "itemUpgrade").flags[MOD].hostMod, { concealable: true, switch: "folded", notWith: ["drum magazine", "belt box"] });
  assert.deepEqual(S.switchIds({ [NCM]: { arsenal: { g: { sw: { folded: true, deployed: false, padded: { combat: "c", round: 2 } } } } } }, "g"), ["folded", "padded"]);
  assert.deepEqual(S.switchIds({ [NCM]: { arsenal: { g: { sw: { folded: true } } } } }, "g", { folded: false, heavy: true }), ["heavy"], "the hook's word over the flag's");
  assert.deepEqual(S.switchIds({}, "g"), []);
  assert.equal(S.switchesOn({ flags: {} }, "g"), null, "nothing keeps switches here");

  const fold = up("f", "Folding Structure");
  const rifle = gun("g", "Assault Rifle");
  const sets = (weapon, switches, ...ups) => H.hostPlan(weapon, ups.map((u) => u.id), resolver(...ups), switches).sets;
  assert.deepEqual(sets(rifle, [], fold), {}, "fitted, unfolded: as the rifle is");
  assert.deepEqual(sets(rifle, ["folded"], fold), { "system.concealable.concealable": true, [`${BASE}.concealable`]: false });
  assert.deepEqual(sets(rifle, ["folded"], fold, up("d", "Drum Magazine")), {}, "not with a Drum, folded or not");
  assert.deepEqual(sets(rifle, null, fold), { "system.concealable.concealable": true, [`${BASE}.concealable`]: false }, "no switches in this world: fitted is folded");
  const folded = apply(rifle, sets(rifle, ["folded"], fold), ["f"]);
  assert.deepEqual(sets(folded, [], fold), { "system.concealable.concealable": false, [`${BASE}`]: DELETE }, "unfolded again: the rifle's own");
  // A copy flagged before the switch existed still waits on it; a Sawn Off never does.
  const older = up("f", "Folding Structure", { hostMod: { concealable: true, notWith: ["drum magazine", "belt box"] } });
  assert.equal(H.hostModOf(older).switch, "folded");
  assert.deepEqual(sets(rifle, [], older), {});
  assert.deepEqual(sets(gun("g", "Shotgun"), [], up("s", "Sawn Off")), { "system.concealable.concealable": true, [`${BASE}.concealable`]: false });

  // Neon Combat Manager's hook, on a sheet.
  game.modules = { get: (id) => (id === NCM ? { active: true } : null) };
  const sent = [];
  const actor = { isOwner: true, flags: {}, items: new Map(), async updateEmbeddedDocuments(type, updates, options) { sent.push([updates, options]); } };
  const held = { ...rifle, system: { ...rifle.system, installedItems: { ...rifle.system.installedItems, list: ["f"] } }, parent: actor };
  actor.items.set("g", held).set("f", fold);
  const flip = hooks["cpr-neon-combat-manager.weaponSwitch"][0];
  assert.equal(typeof flip, "function");
  assert.equal(await H.HostMods.onSwitch(actor, held, "folded", true), true);
  assert.deepEqual(sent[0][0], [{ _id: "g", "system.concealable.concealable": true, [`${BASE}.concealable`]: false }]);
  assert.equal(await H.HostMods.onSwitch(actor, held, "deployed", true), false, "a switch nothing here waits on");
  assert.equal(await H.HostMods.onSwitch({ ...actor, isOwner: false }, held, "folded", true), false);
  // Unfolded in the flags, the weapon's own update (another attachment going in) doesn't make it concealable.
  const changes = { system: { installedItems: { list: ["f"] } } };
  WeaponMods.onPreUpdate({ ...held, system: { ...held.system, installedItems: { ...held.system.installedItems, list: [] } } }, changes, {});
  assert.equal(changes.system.concealable, undefined);
  delete game.modules;
});

test("a Melee Range Modification: nothing until its handle is picked, then what that handle does", async () => {
  const sword = { id: "w", type: "weapon", name: "Sword", flags: {}, system: { weaponType: "heavyMelee", isRanged: false, damage: "3d6", rof: 2, handsReq: 1, dvTable: "", concealable: { concealable: true }, installedItems: { list: [] } } };
  const knife = { ...sword, system: { ...sword.system, weaponType: "lightMelee" } };
  assert.deepEqual(H.meleeRangeOptions(sword), ["short", "long", "veryLong"]);
  assert.deepEqual(H.meleeRangeOptions(knife), ["throwing", "short", "long", "veryLong", "chain"]);
  assert.deepEqual(H.meleeRangeOptions(gun("g", "Heavy Pistol")), []);
  const plan = (weapon, option) => H.hostPlan(weapon, ["m"], resolver(up("m", "Melee Range Modification", option ? { meleeRange: option } : {}))).sets;
  assert.deepEqual(plan(sword, null), {});
  assert.deepEqual(plan(sword, "short"), {});
  assert.deepEqual(plan(sword, "long"), { "system.concealable.concealable": false, [`${BASE}.concealable`]: true });
  assert.deepEqual(plan(sword, "veryLong"), { "system.rof": 1, "system.concealable.concealable": false, "system.dvTable": "DV Bow", [`${BASE}.rof`]: 2, [`${BASE}.concealable`]: true, [`${BASE}.dvTable`]: "" });
  assert.deepEqual(plan(sword, "throwing"), {}, "not for a Heavy weapon");
  assert.deepEqual(plan(knife, "throwing"), { "system.dvTable": "DV Shortbow", [`${BASE}.dvTable`]: "" });
  assert.deepEqual(plan(knife, "chain"), {});

  // On a sheet: once it's in, its owner is asked, and the weapon is rewritten from the answer.
  const mod = up("m", "Melee Range Modification");
  const all = [{ ...sword, system: { ...sword.system, installedItems: { list: ["m"] } } }, mod];
  const written = [];
  const actor = { id: "a", isOwner: true, items: { get: (id) => all.find((i) => i.id === id), [Symbol.iterator]: () => all[Symbol.iterator]() }, async updateEmbeddedDocuments(t, data, options) { written.push({ data, options }); } };
  for (const i of all) i.parent = actor;
  mod.update = async (u) => { mod.flags[MOD].meleeRange = u[`flags.${MOD}.meleeRange`]; };
  asked.answer = "long";
  await H.HostMods.after(all[0]);
  assert.deepEqual(asked[0].buttons.map((b) => b.action), ["short", "long", "veryLong"]);
  assert.equal(mod.flags[MOD].meleeRange, "long");
  assert.deepEqual(written.at(-1), { data: [{ _id: "w", "system.concealable.concealable": false, [`${BASE}.concealable`]: true }], options: { [`${MOD}.rangeMods`]: true } });
  asked.length = 0;
  await H.HostMods.after(all[0]);
  assert.equal(asked.length, 0, "asked once");
  assert.equal(await H.HostMods.pickMeleeRange(mod, "chain"), null, "a handle this weapon can't take");
  asked.answer = null;
});

test("a Rebuild Reduction: the Rebuild beside it takes 1 slot while it's in, and needs a Rebuild to work on", () => {
  const red = up("x", "Rebuild Reduction");
  const rebuild = up("r", "Power Rebuild");
  assert.equal(rebuild.system.size, 2);
  assert.equal(H.isRebuild(rebuild), true);
  assert.equal(H.isRebuild(red), false);
  const rifle = gun("g", "Assault Rifle");
  const none = H.hostPlan(rifle, ["x"], resolver(red));
  assert.deepEqual([none.list, none.refused.map((r) => r.reason)], [[], ["NeedsRebuild"]]);
  assert.match(WeaponMods.check(rifle, red), /NeedsRebuild/);
  assert.deepEqual(H.hostPlan(gun("g", "Assault Rifle", ["r"]), ["r", "x"], resolver(red, rebuild)).refused, []);
  const withBoth = gun("g", "Assault Rifle", ["r", "x"], { installedItems: { list: ["r", "x"], slots: 3, usedSlots: 2 } });
  assert.deepEqual(H.rebuildUpdates([withBoth, rebuild, red]), [{ _id: "r", "system.size": 1, [`flags.${MOD}.sizeBase`]: 2 }, { _id: "g", "system.installedItems.usedSlots": 1 }]);
  const small = { ...rebuild, system: { ...rebuild.system, size: 1 }, flags: { [MOD]: { ...rebuild.flags[MOD], sizeBase: 2 } } };
  assert.deepEqual(H.rebuildUpdates([{ ...withBoth, system: { ...withBoth.system, installedItems: { list: ["r", "x"], slots: 3, usedSlots: 1 } } }, small, red]), [], "already right");
  // The Reduction comes out: the Rebuild is 2 slots again, on the weapon and off it.
  const without = gun("g", "Assault Rifle", ["r"], { installedItems: { list: ["r"], slots: 3, usedSlots: 1 } });
  assert.deepEqual(H.rebuildUpdates([without, small, red]), [{ _id: "r", "system.size": 2, [`flags.${MOD}.-=sizeBase`]: null }, { _id: "g", "system.installedItems.usedSlots": 2 }]);
  assert.deepEqual(H.rebuildUpdates([gun("g", "Assault Rifle"), small]), [{ _id: "r", "system.size": 2, [`flags.${MOD}.-=sizeBase`]: null }]);
});

test("on a sheet: the weapon's own update carries the rewrite, and goes through", () => {
  const string = up("s", "Reinforced String");
  const bow = gun("b", "Darra Polytechnic Wasp");
  bow.parent = { items: { get: (id) => (id === "s" ? string : null) } };
  const changes = { system: { installedItems: { list: ["s"], usedSlots: 0 } } };
  const options = {};
  for (const fn of hooks.preUpdateItem) assert.notEqual(fn(bow, changes, options, "me"), false);
  assert.deepEqual(changes, { system: { installedItems: { list: ["s"], usedSlots: 0 }, damage: "4d6", handsReq: 2 }, flags: { [MOD]: { hostBase: { damage: "3d6", handsReq: 1 } } } });
  assert.equal(options[`${MOD}.weaponFollow`], true);
  // An update Neon Hub wrote itself isn't planned again.
  const own = { "system.installedItems.list": [] };
  for (const fn of hooks.preUpdateItem) fn(bow, own, { [`${MOD}.rangeMods`]: true }, "me");
  assert.deepEqual(own, { "system.installedItems.list": [] });
});
