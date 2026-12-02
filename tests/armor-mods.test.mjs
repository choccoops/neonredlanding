/** Armor upgrades that change the armor penalty per STAT, and a Neuro-port's slots on the Neural Link. */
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
globalThis.game = { user: { id: "me", isGM: true }, items: { get: () => null }, i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` } };
const A = await import("../scripts/items/armor-mods.js");
A.ArmorMods.init();

let n = 0;
const up = (name, flags = {}) => {
  // A piece that has left the compendium (Improved Flexibility, Mobility, Reflexes) is a world's older copy: known by name.
  const d = named(name, "itemUpgrade") ?? { name, type: "itemUpgrade", system: { type: "armor", size: 3 }, flags: { [MOD]: {} } };
  return { ...d, id: `u${++n}`, flags: { ...d.flags, [MOD]: { ...d.flags[MOD], ...flags } } };
};
const armor = (id, penalty, ups = [], extra = {}) => ({ id, type: "armor", name: id, system: { penalty, equipped: "equipped", isBodyLocation: true, isHeadLocation: false, installedItems: { list: ups.map((u) => u.id), slots: 6, usedSlots: ups.length }, ...extra } });

test("in the pack: each of them carries what it does, and the table by name says the same", () => {
  for (const [name, mod] of Object.entries(A.ARMOR_MODS)) {
    const doc = items.find((d) => d.type === "itemUpgrade" && d.name.toLowerCase() === name);
    if (/^improved (flexibility|mobility|reflexes)$/.test(name)) {
      assert.equal(doc, undefined, `${name}: out of the compendium (Combat Weave and Ultralight Rebuild replaced it)`);
      assert.deepEqual(A.armorModOf({ type: "itemUpgrade", name, flags: {} }), { ...mod, name, stat: null }, `${name}: a world's copy still works`);
      continue;
    }
    assert.deepEqual(doc?.flags[MOD].armorMod, mod, name);
    assert.deepEqual(A.armorModOf({ type: "itemUpgrade", name: doc.name, flags: {} }), { ...mod, name: doc.name, stat: null }, `${name}: an older copy`);
  }
  assert.equal(items.filter((d) => d.flags?.[MOD]?.armorMod).length, 6);
  assert.equal(A.armorModOf(named("Carbon Plated")), null);
});

test("one armor's penalty per STAT", () => {
  const p = (penalty, ...ups) => A.armorPenalties({ system: { penalty } }, ups);
  assert.deepEqual(p(2), { ref: 2, dex: 2, move: 2 });
  assert.deepEqual(p(-2), { ref: 2, dex: 2, move: 2 }, "CPR keeps it with either sign");
  assert.deepEqual(p(2, up("Improved Flexibility")), { ref: 2, dex: 0, move: 2 });
  assert.deepEqual(p(2, up("Improved Mobility"), up("Improved Reflexes")), { ref: 0, dex: 2, move: 0 });
  assert.deepEqual(p(2, up("Ultralight Rebuild")), { ref: 1, dex: 1, move: 1 });
  assert.deepEqual(p(0, up("Ultralight Rebuild")), { ref: 0, dex: 0, move: 0 }, "never below none");
  assert.deepEqual(p(4, up("Combat Weave")), { ref: 4, dex: 4, move: 4 }, "nothing until its STAT is picked");
  assert.deepEqual(p(4, up("Combat Weave", { armorStat: "move" })), { ref: 4, dex: 4, move: 2 });
  assert.deepEqual(p(1, up("Combat Weave", { armorStat: "ref" })), { ref: 0, dex: 1, move: 1 });
  // The book's own example: a Heavy Armorjack (−2) is −3 with one set of Superheavy Plates, then −4 REF and −5 DEX and MOVE.
  assert.deepEqual(p(2, up("Superheavy Plates")), { ref: 3, dex: 3, move: 3 });
  assert.deepEqual(p(2, up("Superheavy Plates"), up("Superheavy Plates")), { ref: 4, dex: 5, move: 5 });
  assert.deepEqual(p(2, up("Superheavy Plates"), up("Superheavy Plates"), up("Superheavy Plates")), { ref: 4, dex: 5, move: 5 }, "a third set adds nothing");
  assert.deepEqual(p(2, up("Superheavy Plates"), up("Ultralight Rebuild"), up("Improved Reflexes")), { ref: 0, dex: 2, move: 2 });
  assert.deepEqual(p(2, up("Neuro-port"), up("Carbon Plated")), { ref: 2, dex: 2, move: 2 });
});

test("a wearer's penalty is the worst of what they wear, and CPR's question is answered per STAT", () => {
  const flex = up("Improved Flexibility");
  const jack = armor("jack", 2, [flex]);
  const helmet = armor("helmet", 1, [], { isBodyLocation: false, isHeadLocation: true });
  assert.deepEqual(A.wearerPenalties([jack, helmet, flex]), { ref: 2, dex: 1, move: 2, changed: true });
  assert.deepEqual(A.wearerPenalties([{ ...jack, system: { ...jack.system, equipped: "owned" } }, helmet, flex]), { ref: 1, dex: 1, move: 1, changed: false }, "not worn: its upgrades don't count");
  assert.equal(A.wearerPenalties([armor("jack", 2), helmet]).changed, false);
  const shield = armor("shield", 3, [], { isBodyLocation: false, isShield: true });
  assert.deepEqual(A.wearerPenalties([shield]), { ref: 0, dex: 0, move: 0, changed: false });

  class Actor {
    constructor(list) { this.items = list; }
    getArmorPenaltyMods(stat) { return ["ref", "dex", "move"].includes(stat) ? -2 : 0; }
  }
  assert.equal(A.ArmorMods.patch(Actor.prototype), true);
  assert.equal(A.ArmorMods.patch(Actor.prototype), false, "once");
  const who = new Actor([jack, helmet, flex]);
  assert.deepEqual(["ref", "dex", "move", "body"].map((s) => who.getArmorPenaltyMods(s)), [-2, -1, -2, 0]);
  assert.deepEqual(A.ArmorMods.penalties(who), { ref: 2, dex: 1, move: 2 });
  assert.equal(new Actor([armor("jack", 2, [up("Improved Reflexes")])]).getArmorPenaltyMods("ref"), -2, "the upgrade isn't among their items: CPR's own answer");
  const plain = new Actor([armor("jack", 2)]);
  assert.equal(plain.getArmorPenaltyMods("dex"), -2, "no such upgrade: CPR's own answer stands");
  const free = up("Improved Reflexes");
  assert.equal(Object.is(new Actor([armor("jack", 2, [free]), free]).getArmorPenaltyMods("ref"), 0), true, "no penalty is 0, not −0");
});

test("a third set of Superheavy Plates stays out", () => {
  const [a, b, c] = [up("Superheavy Plates"), up("Superheavy Plates"), up("Superheavy Plates")];
  const resolve = (id) => [a, b, c].find((u) => u.id === id) ?? null;
  assert.deepEqual(A.armorPlan(armor("jack", 2, [a]), [a.id, b.id], resolve), { list: [a.id, b.id], refused: [] });
  const res = A.armorPlan(armor("jack", 2, [a, b]), [a.id, b.id, c.id], resolve);
  assert.deepEqual([res.list, res.refused.map((r) => r.id)], [[a.id, b.id], [c.id]]);
  const jack = { ...armor("jack", 2, [a, b]), parent: { items: { get: resolve } } };
  const changes = { "system.installedItems.list": [a.id, b.id, c.id], "system.installedItems.usedSlots": 3 };
  notes.length = 0;
  for (const fn of hooks.preUpdateItem) assert.equal(fn(jack, changes), true, "the update goes through");
  assert.deepEqual(changes, { "system.installedItems.list": [a.id, b.id], "system.installedItems.usedSlots": 2 });
  assert.match(notes[0], /ThirdPlates/);
  for (const fn of hooks.preUpdateItem) assert.equal(fn(jack, { name: "Jack" }), true);
  for (const fn of hooks.preUpdateItem) assert.equal(fn({ type: "weapon", system: {} }, { "system.installedItems.list": [] }), true);
});

test("a Neuro-port in a worn helmet: 2 more slots on the Neural Link, its own back when the helmet comes off", async () => {
  const port = up("Neuro-port");
  const helmet = armor("helmet", 0, [port], { isBodyLocation: false, isHeadLocation: true });
  const link = { ...named("Neural Link", "cyberware"), id: "link" };
  assert.equal(link.system.installedItems.slots, 5);
  assert.equal(A.neuralLinkOf([link], ["link"]).id, "link");
  assert.equal(A.neuralLinkOf([link], []), null, "not installed");
  assert.deepEqual(A.neuralUpdate([helmet, port, link], ["link"]), { _id: "link", "system.installedItems.slots": 7, [`flags.${MOD}.slotsBase`]: 5 });
  const wide = { ...link, system: { ...link.system, installedItems: { ...link.system.installedItems, slots: 7 } }, flags: { [MOD]: { slotsBase: 5 } } };
  assert.equal(A.neuralUpdate([helmet, port, wide], ["link"]), null, "already right");
  const off = { ...helmet, system: { ...helmet.system, equipped: "carried" } };
  assert.deepEqual(A.neuralUpdate([off, port, wide], ["link"]), { _id: "link", "system.installedItems.slots": 5, [`flags.${MOD}.-=slotsBase`]: null });
  assert.deepEqual(A.neuralUpdate([helmet, port, wide], []), { _id: "link", "system.installedItems.slots": 5, [`flags.${MOD}.-=slotsBase`]: null }, "the link came out");
  assert.equal(A.neuralUpdate([helmet, port], []), null);
  assert.equal(A.neuralUpdate([armor("jack", 2), link], ["link"]), null);

  // On a sheet: putting the helmet on writes it; a Combat Weave fitted there is asked for its STAT.
  const weave = up("Combat Weave");
  weave.update = async (u) => { weave.flags[MOD].armorStat = u[`flags.${MOD}.armorStat`]; };
  const worn = armor("helmet", 1, [port, weave], { isBodyLocation: false, isHeadLocation: true });
  const all = [worn, port, weave, link];
  const written = [];
  const actor = { id: "a", isOwner: true, system: { installedItems: { list: ["link"] } }, items: { get: (id) => all.find((i) => i.id === id), [Symbol.iterator]: () => all[Symbol.iterator]() },
    async updateEmbeddedDocuments(t, data) {
      written.push(...data);
      for (const u of data) { const i = all.find((x) => x.id === u._id); i.system = { ...i.system, installedItems: { ...i.system.installedItems, slots: u["system.installedItems.slots"] } }; i.flags = { [MOD]: { slotsBase: u[`flags.${MOD}.slotsBase`] } }; }
    } };
  worn.parent = actor;
  asked.answer = "dex";
  for (const fn of hooks.updateItem) fn(worn, { system: { equipped: "equipped" } }, {}, "me");
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(written, [{ _id: "link", "system.installedItems.slots": 7, [`flags.${MOD}.slotsBase`]: 5 }]);
  assert.equal(asked.length, 0, "putting it on asks nothing");
  for (const fn of hooks.updateItem) fn(worn, { system: { installedItems: { list: [port.id, weave.id] } } }, {}, "me");
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual([asked.length, asked[0].buttons.map((b) => b.action), weave.flags[MOD].armorStat], [1, ["ref", "dex", "move"], "dex"]);
  assert.deepEqual(A.wearerPenalties(all), { ref: 1, dex: 0, move: 1, changed: true });
  written.length = 0;
  for (const fn of hooks.updateItem) fn(worn, { system: { equipped: "equipped" } }, {}, "someone else");
  for (const fn of hooks.updateItem) fn(worn, { name: "Helmet" }, {}, "me");
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual([written, asked.length], [[], 1]);
});

test("the Combat Weave line: a tier per STAT, the best of one cut, and Metalgear's needs its Neuro-port", () => {
  const p = (penalty, ups, ctx) => A.armorPenalties({ system: { penalty } }, ups, ctx);
  const weave = (name, stat) => up(name, { armorStat: stat });
  // Flak (−4): the basic weave halves a STAT, the Improved one clears it; they're tiers, so together it's just the better.
  assert.deepEqual(p(4, [weave("Combat Weave", "dex")]), { ref: 4, dex: 2, move: 4 });
  assert.deepEqual(p(4, [weave("Improved Combat Weave", "dex")]), { ref: 4, dex: 0, move: 4 });
  assert.deepEqual(p(4, [weave("Combat Weave", "dex"), weave("Improved Combat Weave", "dex")]), { ref: 4, dex: 0, move: 4 });
  assert.deepEqual(p(4, [weave("Combat Weave", "dex"), weave("Combat Weave", "dex")]), { ref: 4, dex: 2, move: 4 }, "two of one cut do nothing more");
  assert.deepEqual(p(4, [weave("Improved Combat Weave", "dex"), weave("Improved Combat Weave", "ref"), weave("Combat Weave", "move")]), { ref: 0, dex: 0, move: 2 }, "cuts share a suit");
  assert.deepEqual(p(4, [weave("Improved Combat Weave")]), { ref: 4, dex: 4, move: 4 }, "nothing until its cut is picked");
  // Metalgear (−4): 3 less, never better than −1, and only through a Neuro-port.
  const servo = [weave("Servo Combat Weave", "ref"), weave("Servo Combat Weave", "dex"), weave("Servo Combat Weave", "move")];
  assert.deepEqual(p(4, servo), { ref: 4, dex: 4, move: 4 }, "no Neuro-port: nothing");
  assert.deepEqual(p(4, servo, { neuroPort: true }), { ref: 1, dex: 1, move: 1 });
  assert.deepEqual(p(2, [servo[0]], { neuroPort: true }), { ref: 1, dex: 2, move: 2 }, "never better than −1");
  assert.deepEqual(p(1, [servo[0]], { neuroPort: true }), { ref: 1, dex: 1, move: 1 }, "and never worse than it was");
  // On the wearer: the Neuro-port is in the helmet, the weaves in the body.
  const port = up("Neuro-port");
  const body = armor("plate", 4, servo);
  const helmet = armor("helm", 4, [port], { isBodyLocation: false, isHeadLocation: true });
  assert.deepEqual(A.wearerPenalties([body, helmet, port, ...servo]), { ref: 1, dex: 1, move: 1, changed: true }, "fitted in the body armor, the upper tiers cover the helmet too");
  const basic = weave("Combat Weave", "dex");
  assert.deepEqual(A.wearerPenalties([armor("flak", 4, [basic]), armor("helm", 4, [], { isBodyLocation: false, isHeadLocation: true }), basic]), { ref: 4, dex: 4, move: 4, changed: true }, "a basic weave is for its own piece: the helmet's −4 still counts");
  const imp = weave("Improved Combat Weave", "dex");
  assert.deepEqual(A.wearerPenalties([armor("flak", 4, [imp]), armor("helm", 4, [], { isBodyLocation: false, isHeadLocation: true }), imp]), { ref: 4, dex: 0, move: 4, changed: true });
  assert.deepEqual(A.wearerPenalties([body, armor("helm", 0, [], { isBodyLocation: false, isHeadLocation: true }), ...servo]), { ref: 4, dex: 4, move: 4, changed: true }, "helmet without a Neuro-port");
  for (const [n, cls, size] of [["Improved Combat Weave", ["medium", "heavy", "flak"], 3], ["Servo Combat Weave", ["metalgear"], 4]]) {
    assert.deepEqual(named(n, "itemUpgrade").flags[MOD].armorClasses, cls, n);
    assert.equal(named(n, "itemUpgrade").system.size, size, `${n}: ${size} slots`);
  }
});
