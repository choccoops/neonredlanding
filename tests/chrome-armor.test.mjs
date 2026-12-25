/** Armor that is chrome is a worn armor item while the chrome is installed, with its own SP and ablation rules. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const items = readdirSync(path.join(root, "packs/_source/items-2070")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source/items-2070", f), "utf8"))).filter((d) => d.system);
const named = (n, type = "cyberware") => items.find((d) => d.name === n && d.type === type);
const hooks = {};
const notes = [];
const settings = new Map();
globalThis.Hooks = { on: (name, fn) => (hooks[name] = [...(hooks[name] ?? []), fn]) };
globalThis.ui = { notifications: { warn: (m) => notes.push(m), info: (m) => notes.push(m) } };
globalThis.game = {
  user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" } }, items: [], actors: [], scenes: [],
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  settings: { register: (m, k, o) => settings.set(k, o.default), get: (m, k) => settings.get(k), set: async (m, k, v) => settings.set(k, v) }
};
const A = await import("../scripts/items/chrome-armor.js");
A.ChromeArmor.init();

const piece = (id, name, type = "cyberware", list = []) => { const d = structuredClone(named(name, type)); return { ...d, id, system: { ...d.system, installedItems: { ...(d.system.installedItems ?? {}), list } } }; };
const setPath = (o, p, v) => { const parts = p.split("."); let at = o; for (const k of parts.slice(0, -1)) at = at[k] ??= {}; if (parts.at(-1).startsWith("-=")) delete at[parts.at(-1).slice(2)]; else at[parts.at(-1)] = v; };
function actorWith(body, ...list) {
  let n = 0;
  const actor = {
    id: "a", name: "V", isOwner: true, list, log: [],
    system: { installedItems: { list: body }, externalData: { currentArmorBody: { id: "", value: 0, max: 0 }, currentArmorHead: { id: "", value: 0, max: 0 } } },
    items: { get: (id) => actor.list.find((i) => i.id === id), [Symbol.iterator]: () => actor.list[Symbol.iterator]() },
    async createEmbeddedDocuments(type, data, options) {
      const docs = data.map((d) => ({ ...structuredClone(d), id: `armor${++n}`, parent: actor }));
      actor.log.push(["create", docs.map((d) => d.name), options]);
      actor.list.push(...docs);
      return docs;
    },
    async updateEmbeddedDocuments(type, data) {
      actor.log.push(["update", structuredClone(data)]);
      for (const { _id, ...u } of data) for (const [k, v] of Object.entries(u)) setPath(actor.items.get(_id), k, v);
    },
    async deleteEmbeddedDocuments(type, ids) {
      actor.log.push(["delete", ids]);
      actor.list = actor.list.filter((i) => !ids.includes(i.id));
    },
    async update(u) {
      actor.log.push(["actor", structuredClone(u)]);
      for (const [k, v] of Object.entries(u)) setPath(actor, k, v);
    }
  };
  for (const i of list) i.parent = actor;
  return actor;
}
const sps = (actor) => A.ChromeArmor.companions(actor).map((a) => [a.name, a.system.bodyLocation.sp, a.system.headLocation.sp]);

test("in the pack: seven pieces are armor, five things change it, and the tables by name say the same", () => {
  // (A Corpochrome model carries its base piece's: corpochrome.test.mjs.)
  const own = items.filter((d) => !d.flags?.[MOD]?.corpochrome);
  const flagged = Object.fromEntries(own.filter((d) => d.flags?.[MOD]?.chromeArmor).map((d) => [d.name, d.flags[MOD].chromeArmor.sp]));
  assert.deepEqual(flagged, { "Dragoon Plating": 15, "Dragoon Plating, Metalgear": 18, "Heavy Subdermal Plating": 13, "Nano-Plating": 12, "Skin Weave": 7, "Subdermal Armor": 11, "Sycust Fleshweave": 7 });
  for (const d of own.filter((x) => x.flags?.[MOD]?.chromeArmor)) {
    assert.deepEqual(A.CHROME_ARMOR[d.name.toLowerCase()], d.flags[MOD].chromeArmor, d.name);
    // The SP is the one its own entry gives.
    const said = /SP\s?(\d+)/.exec(d.system.description.value.replace(/<[^>]+>/g, " "));
    assert.equal(Number(said?.[1]), d.flags[MOD].chromeArmor.sp, d.name);
    assert.deepEqual(A.chromeArmorOf({ type: "cyberware", name: d.name, flags: {} }), d.flags[MOD].chromeArmor, `${d.name}: an older copy`);
  }
  assert.deepEqual(A.chromeArmorOf({ type: "cyberware", name: "Skin Weave", flags: {} }), { sp: 7, kind: "skinweave", repair: "healing" }, "CPR's own Skin Weave, by its name");
  assert.deepEqual(named("Rara Avis").flags[MOD].chromeArmorMod, { sp: 4, firstFromFull: 1, kinds: ["skinweave", "subdermal"] });
  assert.deepEqual(named("Para Bellum (SP 12 or lower / SP 13 or higher)", "itemUpgrade").flags[MOD].chromeArmorMod, { sp: 1, kinds: ["skinweave", "subdermal", "plating"] });
  assert.deepEqual(named("SkinProtect", "itemUpgrade").flags[MOD].chromeArmorMod, { less: 1, kinds: ["skinweave"] });
  assert.deepEqual(A.chromeArmorModOf({ type: "itemUpgrade", name: "Para Bellum (SP 12 or lower / SP 13 or higher)", flags: {} }), A.CHROME_ARMOR_MODS["para bellum"]);
  assert.deepEqual(named("RangeGuard", "itemUpgrade").flags[MOD].chromeArmorMod, { lessRanged: 1, kinds: ["subdermal", "plating"] });
  assert.deepEqual(named("ThermaSkin", "itemUpgrade").flags[MOD].chromeArmorMod, { therma: true, kinds: ["subdermal", "plating"] });
  for (const n of ["RangeGuard", "ThermaSkin"]) assert.deepEqual(A.chromeArmorModOf({ type: "itemUpgrade", name: n, flags: {} }), named(n, "itemUpgrade").flags[MOD].chromeArmorMod, `${n}: an older copy`);
  assert.equal(items.filter((d) => d.flags?.[MOD]?.chromeArmorMod).length, 5);
  assert.equal(A.chromeArmorOf(named("Chitin")), null);
});

test("RangeGuard and ThermaSkin: on Subdermal Armor and plating, not on Skin Weave or Dragoon Plating", () => {
  const rg = piece("rg", "RangeGuard", "itemUpgrade");
  const ts = piece("ts", "ThermaSkin", "itemUpgrade");
  const pb = piece("pb", "Para Bellum (SP 12 or lower / SP 13 or higher)", "itemUpgrade");
  const plan = (host, ...ups) => A.companionPlan([piece("h", host, "cyberware", ups.map((u) => u.id)), ...ups], ["h"])[0];
  assert.deepEqual([plan("Subdermal Armor", rg).lessRanged, plan("Heavy Subdermal Plating", rg).lessRanged], [1, 1]);
  assert.deepEqual([plan("Skin Weave", rg).lessRanged, plan("Dragoon Plating", rg).lessRanged], [undefined, undefined]);
  assert.equal(plan("Subdermal Armor", rg).less, 0, "every other hit ablates in full");
  assert.deepEqual(A.stateOf(plan("Subdermal Armor")), { sp: 11, less: 0, firstExtra: 0 }, "armor without either keeps the state it had");
  assert.deepEqual(A.stateOf(plan("Subdermal Armor", rg, ts)), { sp: 11, less: 0, firstExtra: 0, lessRanged: 1, therma: true });
  // A ranged hit that isn't acid: 1 less. Melee, acid, or nothing said: in full.
  assert.deepEqual(A.hitRule({ less: 0, lessRanged: 1 }, { ranged: true }), { less: 1, firstExtra: 0, ranged: 1 });
  assert.equal(A.hitRule({ less: 0, lessRanged: 1 }, { ranged: true, acid: true }).less, 0);
  assert.equal(A.hitRule({ less: 0, lessRanged: 1 }, { ranged: false }).less, 0);
  assert.equal(A.hitRule({ less: 0, lessRanged: 1 }, null).less, 0);
  assert.equal(A.hitRule({ less: 1, lessRanged: 1 }, { ranged: true }).less, 2, "on top of a Nano-Plating's own");
  // ThermaSkin goes by the armor's SP as built: 11 halves, 12 (a Para Bellum, a Nano-Plating) can't catch fire.
  assert.deepEqual([A.thermaRule(11), A.thermaRule(12), A.thermaRule(13)], ["halve", "immune", "immune"]);
  assert.equal(A.thermaRule(plan("Subdermal Armor", ts).sp), "halve");
  assert.equal(A.thermaRule(plan("Subdermal Armor", ts, pb).sp), "immune");
  assert.equal(A.thermaRule(plan("Heavy Subdermal Plating", ts).sp), "immune");
});

test("on a character: a ranged hit said beforehand ablates a RangeGuard's armor 1 less, and a ThermaSkin's rule is told", async () => {
  const rg = piece("rg", "RangeGuard", "itemUpgrade");
  const ts = piece("ts", "ThermaSkin", "itemUpgrade");
  const actor = actorWith(["sub"], piece("sub", "Subdermal Armor", "cyberware", ["rg", "ts"]), rg, ts);
  await A.ChromeArmor.sync(actor);
  const [armor] = A.ChromeArmor.companions(actor);
  assert.deepEqual(armor.flags[MOD].chromeArmorState, { sp: 11, less: 0, firstExtra: 0, lessRanged: 1, therma: true });
  assert.equal(A.ChromeArmor.rangedLess(actor), 1);
  assert.equal(A.ChromeArmor.fire(actor), "halve");
  const write = (ablation) => {
    const changes = { system: { bodyLocation: { ablation }, headLocation: { ablation: 0 } } };
    for (const fn of hooks.preUpdateItem) assert.equal(fn(armor, changes, {}, "gm"), true, "the write goes through");
    return changes.system.bodyLocation.ablation;
  };
  assert.equal(write(1), 1, "nothing said of the hit: in full");
  const hit = A.ChromeArmor.hit(actor, { ranged: true });
  assert.equal(write(1), 0, "a ranged hit: 1 less");
  assert.equal(hit.used, 1);
  hit.done();
  assert.equal(write(1), 1, "taken back once the damage is applied");
  const melee = A.ChromeArmor.hit(actor, { ranged: false });
  assert.equal(write(1), 1);
  assert.equal(melee.used, 0);
  melee.done();
  const acid = A.ChromeArmor.hit(actor, { ranged: true, acid: true });
  assert.equal(write(1), 1, "acid ablates in full");
  acid.done();
  // An older armor item (made before the rule) learns it on the next sync.
  armor.flags[MOD].chromeArmorState = { sp: 11, less: 0, firstExtra: 0 };
  assert.equal(A.ChromeArmor.fire(actor), null);
  await A.ChromeArmor.sync(actor);
  assert.equal(A.ChromeArmor.fire(actor), "halve");
  // SP12 with a Para Bellum: fire can't catch.
  const pb = piece("pb", "Para Bellum (SP 12 or lower / SP 13 or higher)", "itemUpgrade");
  actor.list.push(pb);
  actor.items.get("sub").system.installedItems.list.push("pb");
  await A.ChromeArmor.sync(actor);
  assert.equal(A.ChromeArmor.fire(actor), "immune");
});

test("what armor a character's chrome calls for", () => {
  const skin = piece("skin", "Skin Weave");
  const sub = piece("sub", "Subdermal Armor");
  const plan = (body, ...list) => A.companionPlan(list, body).map((p) => [p.source, p.sp, p.less, p.firstExtra]);
  assert.deepEqual(plan([], skin), [], "carried, not installed");
  assert.deepEqual(plan(["skin"], skin), [["skin", 7, 0, 0]]);
  assert.deepEqual(plan(["skin", "sub"], skin, sub), [["skin", 7, 0, 0], ["sub", 11, 0, 0]], "one armor item each: the highest counts, both ablate");
  assert.deepEqual(plan(["nano"], piece("nano", "Nano-Plating")), [["nano", 12, 1, 0]]);
  assert.deepEqual(plan(["d"], piece("d", "Dragoon Plating, Metalgear")), [["d", 18, 0, 0]]);
  // Enhancements fitted to the piece.
  const bellum = piece("pb", "Para Bellum (SP 12 or lower / SP 13 or higher)", "itemUpgrade");
  const protect = piece("sp", "SkinProtect", "itemUpgrade");
  assert.deepEqual(plan(["skin"], piece("skin", "Skin Weave", "cyberware", ["pb", "sp"]), bellum, protect), [["skin", 8, 1, 0]]);
  assert.deepEqual(plan(["sub"], piece("sub", "Subdermal Armor", "cyberware", ["pb", "sp"]), bellum, protect), [["sub", 12, 0, 0]], "SkinProtect is for Skinweave");
  assert.deepEqual(plan(["d"], piece("d", "Dragoon Plating", "cyberware", ["pb"]), bellum), [["d", 15, 0, 0]], "not Dragoon Plating");
  assert.deepEqual(plan(["skin"], skin, bellum), [["skin", 7, 0, 0]], "loose in the inventory");
  // Rara Avis, installed beside it: the best piece it suits, once.
  const avis = piece("ra", "Rara Avis");
  assert.deepEqual(plan(["skin", "sub", "ra"], skin, sub, avis), [["skin", 7, 0, 0], ["sub", 15, 0, 1]]);
  assert.deepEqual(plan(["skin", "sub"], skin, sub, avis), [["skin", 7, 0, 0], ["sub", 11, 0, 0]], "not installed");
  assert.deepEqual(plan(["d", "ra"], piece("d", "Dragoon Plating"), avis), [["d", 15, 0, 0]]);
  // A mook written up with an armor item for its Skin Weave ("Skinweave") isn't given a second one.
  const own = { id: "own", type: "armor", name: "Skinweave", flags: {}, system: { equipped: "equipped", bodyLocation: { sp: 7, ablation: 0 } } };
  assert.deepEqual(A.companionChanges([skin, own], ["skin"]), { create: [], update: [], remove: [] });
  assert.equal(A.companionChanges([skin, { ...own, name: "Kevlar" }], ["skin"]).create.length, 1);
  // Chrome inside chrome that's installed is installed.
  assert.equal(A.inBody("x", [{ id: "host", type: "cyberware", system: { installedItems: { list: ["x"] } } }], ["host"]), true);
  assert.equal(A.inBody("x", [{ id: "host", type: "cyberware", system: { installedItems: { list: ["x"] } } }], []), false);
});

test("how chrome armor ablates", () => {
  assert.equal(A.chromeAblation(0, 1, {}), 1);
  assert.equal(A.chromeAblation(2, 3, { less: 1 }), 2, "Nano-Plating: 1 less");
  assert.equal(A.chromeAblation(2, 4, { less: 1 }), 3);
  assert.equal(A.chromeAblation(3, 1, { less: 1 }), 1, "a repair is a repair");
  assert.equal(A.chromeAblation(0, 1, { firstExtra: 1 }), 2, "Rara Avis: the first from full takes 1 more");
  assert.equal(A.chromeAblation(2, 3, { firstExtra: 1 }), 3);
  assert.equal(A.chromeAblation(0, 1, { less: 1, firstExtra: 1 }), 0, "nothing ablated, nothing extra");
  assert.equal(A.chromeAblation(6, 7, { firstExtra: 1, sp: 7 }), 7);
  assert.equal(A.chromeAblation(0, 7, { firstExtra: 1, sp: 7 }), 7, "never past its SP");
});

test("on a character: installed chrome gets its armor item, and it goes when the chrome does", async () => {
  const sub = piece("sub", "Subdermal Armor");
  const actor = actorWith([], sub);
  assert.equal(await A.ChromeArmor.sync(actor), 0);
  actor.system.installedItems.list = ["sub"];
  for (const fn of hooks.updateActor) fn(actor, { system: { installedItems: { list: ["sub"] } } }, {}, "someone else");
  for (const fn of hooks.updateActor) fn(actor, { system: { installedItems: { list: ["sub"] } } }, {}, "gm");
  await A.ChromeArmor.sync(actor);
  const [armor] = A.ChromeArmor.companions(actor);
  assert.equal(actor.log.filter((l) => l[0] === "create").length, 1, "made once");
  assert.deepEqual(actor.log[0], ["create", ["NEONHUB.ChromeArmor.Name {\"chrome\":\"Subdermal Armor\"}"], { createInstalled: false, CPRsplitStack: true, cprSkipMookAutoInstall: true }]);
  assert.deepEqual([armor.type, armor.system.equipped, armor.system.penalty, armor.system.isBodyLocation, armor.system.isHeadLocation, armor.system.bodyLocation, armor.system.headLocation, armor.system.installedItems.allowed],
    ["armor", "equipped", 0, true, true, { sp: 11, ablation: 0 }, { sp: 11, ablation: 0 }, false]);
  assert.deepEqual(armor.flags[MOD], { chromeArmorOf: "sub", chromeArmorState: { sp: 11, less: 0, firstExtra: 0 } });
  // With nothing else tracked, the token's armor follows it.
  assert.deepEqual(actor.system.externalData, { currentArmorBody: { id: "armor1", value: 11, max: 11 }, currentArmorHead: { id: "armor1", value: 11, max: 11 } });
  assert.deepEqual(A.ChromeArmor.sp(actor), { head: 11, body: 11 });

  // A Para Bellum goes into the chrome: +1, and what it had lost stays lost.
  armor.system.bodyLocation.ablation = 3;
  const bellum = piece("pb", "Para Bellum (SP 12 or lower / SP 13 or higher)", "itemUpgrade");
  bellum.parent = actor;
  actor.list.push(bellum);
  sub.system.installedItems.list = ["pb"];
  for (const fn of hooks.updateItem) fn(sub, { system: { installedItems: { list: ["pb"] } } }, {}, "gm");
  await A.ChromeArmor.sync(actor);
  assert.deepEqual([armor.system.bodyLocation, armor.system.headLocation, armor.flags[MOD].chromeArmorState.sp], [{ sp: 12, ablation: 3 }, { sp: 12, ablation: 0 }, 12]);
  assert.deepEqual(A.ChromeArmor.sp(actor), { head: 12, body: 9 });
  assert.deepEqual(actor.system.externalData.currentArmorBody, { id: "armor1", value: 9, max: 12 });
  assert.equal(await A.ChromeArmor.sync(actor), 0, "nothing more to do");

  // Worn armor that's tracked stays tracked.
  const jacket = { id: "jacket", type: "armor", name: "Jacket", flags: {}, system: { equipped: "equipped", bodyLocation: { sp: 11, ablation: 0 } } };
  actor.list.push(jacket);
  actor.system.externalData.currentArmorBody = { id: "jacket", value: 11, max: 11 };
  assert.equal(await A.ChromeArmor.track(actor), false);
  // The jacket comes off (CPR clears what it tracked): the chrome's SP shows again.
  jacket.system.equipped = "owned";
  actor.system.externalData.currentArmorBody = { id: null, value: 0, max: 0 };
  for (const fn of hooks.updateActor) fn(actor, { system: { externalData: { currentArmorBody: { id: null } } } }, {}, "gm");
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(actor.system.externalData.currentArmorBody, { id: "armor1", value: 9, max: 12 });

  // The chrome comes out.
  actor.system.installedItems.list = [];
  for (const fn of hooks.updateActor) fn(actor, { system: { installedItems: { list: [] } } }, {}, "gm");
  await A.ChromeArmor.sync(actor);
  assert.deepEqual(A.ChromeArmor.companions(actor), []);
  assert.deepEqual(actor.log.filter((l) => l[0] === "delete"), [["delete", ["armor1"]]]);
  assert.deepEqual(actor.system.externalData.currentArmorBody, { id: null, value: 0, max: 0 }, "and nothing is tracked in its place");
  // A mook that arrives with the chrome in gets its armor too.
  const mook = actorWith(["skin"], piece("skin", "Skin Weave"));
  for (const fn of hooks.createActor) fn(mook, {}, "gm");
  await A.ChromeArmor.sync(mook);
  assert.deepEqual(sps(mook), [["NEONHUB.ChromeArmor.Name {\"chrome\":\"Skin Weave\"}", 7, 7]]);
  assert.equal(await A.ChromeArmor.sync({ ...actor, isOwner: false }), 0);
  assert.equal(await A.ChromeArmor.sync({ ...actor, system: {} }), 0, "a suit on a vehicle sheet keeps no such list");
});

test("on a character: an ablation written by CPR is the armor's own, in the same update, and the update goes through", async () => {
  const actor = actorWith(["nano"], piece("nano", "Nano-Plating"));
  const other = actorWith(["sub", "ra"], piece("sub", "Subdermal Armor"), piece("ra", "Rara Avis"));
  await A.ChromeArmor.sync(actor);
  await A.ChromeArmor.sync(other);
  assert.deepEqual([sps(actor), sps(other)], [[["NEONHUB.ChromeArmor.Name {\"chrome\":\"Nano-Plating\"}", 12, 12]], [["NEONHUB.ChromeArmor.Name {\"chrome\":\"Subdermal Armor\"}", 15, 15]]]);
  const [plate] = A.ChromeArmor.companions(actor);
  const [plated] = A.ChromeArmor.companions(other);
  const pre = (item, changes) => { for (const fn of hooks.preUpdateItem) assert.equal(fn(item, changes), true); return changes; };
  // CPR changes the item's own data first, then sends the whole of it: what it had is in its source.
  const hit = (item, was, next) => {
    item._source = { system: { bodyLocation: { ablation: was }, headLocation: { ablation: 0 } } };
    item.system.bodyLocation.ablation = next;
    return pre(item, { system: item.system }).system.bodyLocation.ablation;
  };
  assert.equal(hit(plate, 0, 1), 0, "Nano-Plating: 1 less");
  assert.equal(hit(plate, 0, 2), 1);
  assert.equal(hit(plated, 0, 1), 2, "Rara Avis: the first from full takes 1 more");
  assert.equal(hit(plated, 2, 3), 3);
  assert.deepEqual(pre({ ...plate, _source: { system: { bodyLocation: { ablation: 1 } } } }, { "system.bodyLocation.ablation": 3 }), { "system.bodyLocation.ablation": 2 }, "a flat update too");
  assert.deepEqual(pre(plate, { name: "x" }), { name: "x" });
  const jacket = { type: "armor", flags: {}, system: { bodyLocation: { sp: 11, ablation: 0 } }, _source: { system: { bodyLocation: { ablation: 0 } } } };
  assert.deepEqual(pre(jacket, { system: { bodyLocation: { ablation: 1 } } }), { system: { bodyLocation: { ablation: 1 } } }, "worn armor is CPR's own business");
  // CPR took the whole ablation off the number it tracks: that's put right from the item.
  plate.system.bodyLocation.ablation = 1;
  actor.system.externalData.currentArmorBody = { id: plate.id, value: 10, max: 12 };
  for (const fn of hooks.updateActor) fn(actor, { system: { externalData: { currentArmorBody: { value: 10 } } } }, {}, "gm");
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(actor.system.externalData.currentArmorBody, { id: plate.id, value: 11, max: 12 });
});

test("for other modules: repair it, and a temporary bonus that isn't ablated away", async () => {
  const skin = piece("skin", "Sycust Fleshweave");
  const sub = piece("sub", "Subdermal Armor");
  const actor = actorWith(["skin", "sub"], skin, sub);
  await A.ChromeArmor.sync(actor);
  const [weave, plate] = A.ChromeArmor.companions(actor);
  for (const a of [weave, plate]) Object.assign(a.system, { bodyLocation: { sp: a.system.bodyLocation.sp, ablation: 4 }, headLocation: { sp: a.system.headLocation.sp, ablation: 2 } });
  assert.deepEqual(A.ChromeArmor.sp(actor), { head: 9, body: 7 });
  assert.equal(await A.ChromeArmor.repair(actor, { source: "Sycust Fleshweave" }), 1);
  assert.deepEqual([weave.system.bodyLocation.ablation, weave.system.headLocation.ablation, plate.system.bodyLocation.ablation], [0, 0, 4]);
  assert.equal(await A.ChromeArmor.repair(actor, { amount: 1 }), 1);
  assert.deepEqual([plate.system.bodyLocation.ablation, plate.system.headLocation.ablation], [3, 1]);
  assert.equal(await A.ChromeArmor.repair(actor, { source: "sub" }), 1, "by the chrome's id");
  assert.equal(await A.ChromeArmor.repair(actor), 0, "all whole");

  // A Scarab: +2 on the best piece until its owner's next Turn.
  plate.system.bodyLocation.ablation = 3;
  assert.equal(await A.ChromeArmor.bonus(actor, "scarab", 2), true);
  assert.deepEqual([plate.system.bodyLocation, plate.flags[MOD].chromeArmorBonus, weave.system.bodyLocation.sp], [{ sp: 13, ablation: 3 }, { scarab: 2 }, 7]);
  assert.deepEqual(A.ChromeArmor.sp(actor), { head: 13, body: 10 });
  assert.equal(await A.ChromeArmor.bonus(actor, "scarab", 2), false, "again: it's on already");
  assert.equal(await A.ChromeArmor.sync(actor), 0, "the bonus isn't taken for a mistake");
  plate.system.bodyLocation.ablation = 4; // hit while it's up
  assert.equal(await A.ChromeArmor.bonus(actor, "scarab", 0), true);
  assert.deepEqual([plate.system.bodyLocation, plate.flags[MOD].chromeArmorBonus], [{ sp: 11, ablation: 4 }, {}]);
  assert.equal(await A.ChromeArmor.bonus(actor, "scarab", 0), false);
  assert.equal(await A.ChromeArmor.bonus(actorWith([]), "scarab", 2), false, "no chrome armor: nothing to put it on");
});

test("characters who already have the chrome get its armor once", async () => {
  const actor = actorWith(["skin"], piece("skin", "Skin Weave"));
  const mook = actorWith([], piece("skin", "Skin Weave"));
  game.actors = [actor, mook, { name: "Suit", system: {}, items: [] }];
  await A.ChromeArmor.ready();
  assert.deepEqual([sps(actor), sps(mook)], [[["NEONHUB.ChromeArmor.Name {\"chrome\":\"Skin Weave\"}", 7, 7]], []]);
  assert.equal(settings.get(A.CHROME_ARMOR_SETTING), A.CHROME_ARMOR_VERSION);
  assert.match(notes.at(-1), /ChromeArmor\.Fixed .*"count":1/);
  assert.equal(await A.ChromeArmor.migrate(), 0);
  game.actors = [];
});
