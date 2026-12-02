/** The Militech Stalker: a gun that comes apart, and takes its type from the Rebuild fitted when it's put together. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const hooks = {};
const notes = [];
const chat = [];
globalThis.Hooks = { on: (name, fn) => (hooks[name] = fn) };
globalThis.ui = { notifications: { warn: (m) => notes.push(m), info: (m) => notes.push(m) } };
globalThis.game = { user: { isGM: false }, i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` } };
globalThis.ChatMessage = { create: async (d) => chat.push(d), getSpeaker: () => ({}) };
const { Modular, isModular, isApart, rebuildType, fitted, spare, stateUpdate } = await import("../scripts/items/modular.js");
Modular.init();

const pack = readdirSync(path.join(root, "packs/_source/items-2070")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source/items-2070", f), "utf8")));

/** A character with items that install into each other the way Cyberpunk RED's do. */
function character(list) {
  const actor = { name: "Lattice", items: new Map() };
  actor.items[Symbol.iterator] = function* () { yield* Map.prototype.values.call(this); };
  for (const src of list) {
    const item = structuredClone(src);
    Object.assign(item, {
      id: item._id, actor, isOwner: true,
      async update(u) {
        for (const [k, v] of Object.entries(u)) {
          const keys = k.split(".");
          let o = item;
          for (const key of keys.slice(0, -1)) o = o[key] ??= {};
          o[keys.at(-1)] = v;
        }
      },
      async installItems(items) {
        const ii = item.system.installedItems;
        const need = items.reduce((n, i) => n + (i.system.size ?? 0), 0);
        if (ii.usedSlots + need > ii.slots) return false;
        for (const i of items) { ii.list.push(i.id); i.system.isInstalled = true; }
        ii.usedSlots += need;
        return true;
      },
      async uninstallItems(items) {
        const ii = item.system.installedItems;
        for (const i of items) { ii.list = ii.list.filter((x) => x !== i.id); ii.usedSlots -= i.system.size ?? 0; i.system.isInstalled = false; }
      }
    });
    actor.items.set(item.id, item);
  }
  return actor;
}
const named = (n) => pack.find((d) => d.name === n);

test("the pack: the Stalker, sold in pieces, and the three Rebuilds to fit", () => {
  const guns = ["Militech Stalker"].map(named);
  assert.equal(pack.filter((d) => /^Militech Stalker \(/.test(d.name)).length, 0, "no Poor or Excellent Quality version: the variant rules cover them");
  assert.deepEqual(guns.map((g) => g.system.quality), ["standard"]);
  assert.deepEqual(guns.map((g) => g.system.attackmod), [0]);
  for (const g of guns) {
    assert.deepEqual([g.system.weaponType, g.system.weaponSkill, g.system.dvTable, g.system.damage, g.system.magazine.max, g.system.rof, g.system.handsReq], ["sniperRifle", "Shoulder Arms", "DV Sniper Rifle", "5d6", 5, 1, 2], g.name);
    assert.equal(g.system.installedItems.slots, 2);
    assert.deepEqual(g.system.installedItems.list, [], "no Rebuild comes with it");
    assert.ok(isModular(g) && isApart(g), `${g.name}: in pieces`);
    assert.equal(g.system.concealable.concealable, true);
    assert.equal(g.flags[MOD].weaponType2070, undefined, "no type of its own");
    assert.match(g.system.description.value, /<strong>Built-in:<\/strong> Sniping Scope/, `${g.name}: its Sniping Scope is built in`);
  }
  const rebuilds = ["Power Rebuild", "Smart Rebuild", "Tech Rebuild"].map(named);
  for (const r of rebuilds) assert.deepEqual([r.type, r.system.type, r.system.size, r.system.price.market], ["itemUpgrade", "weapon", 2, 1000], r.name);
  assert.deepEqual(rebuilds.map(rebuildType), ["power", "smart", "tech"]);
  assert.equal(rebuildType({ type: "itemUpgrade", name: "Magrail Kit (w/ Bipod & Power Rebuild)" }), "power", "by name too");
  assert.equal(rebuildType({ type: "itemUpgrade", name: "Sniping Scope" }), null);
  assert.equal(rebuildType({ type: "weapon", name: "Power Rebuild" }), null);
});

test("what's fitted, what's spare, and what changes on the gun", () => {
  const items = [
    { _id: "gun", type: "weapon", system: { installedItems: { list: ["p"] } } },
    { _id: "p", type: "itemUpgrade", name: "Power Rebuild", system: { isInstalled: true } },
    { _id: "t", type: "itemUpgrade", name: "Tech Rebuild", system: {} },
    { _id: "s", type: "itemUpgrade", name: "Sniping Scope", system: {} }
  ];
  assert.deepEqual(fitted(items[0], items).map((i) => i._id), ["p"]);
  assert.deepEqual(spare(items).map((i) => i._id), ["t"], "not the fitted one, not a scope");
  assert.deepEqual(stateUpdate(false), { [`flags.${MOD}.modular.apart`]: false, "system.concealable.concealable": false });
  assert.equal(stateUpdate(true)["system.equipped"], "carried");
});

test("with no Rebuild carried it can't be put together, and in pieces it can't be equipped", async () => {
  const actor = character([named("Militech Stalker")]);
  const gun = [...actor.items][0];
  assert.deepEqual(await Modular.assemble(gun), { ok: false, reason: "noRebuild" });
  assert.match(notes.at(-1), /Modular\.NoRebuild/);
  assert.ok(isApart(gun));
  assert.equal(hooks.preUpdateItem(gun, { system: { equipped: "equipped" } }), false);
  assert.match(notes.at(-1), /Modular\.EquipApart/);
  assert.equal(hooks.preUpdateItem(gun, { system: { equipped: "carried" } }), true, "carrying it is fine");
  assert.equal(hooks.preUpdateItem({ type: "weapon", flags: {} }, { system: { equipped: "equipped" } }), true, "any other gun");
});

test("putting it together asks which Rebuild and fits it; breaking it down hands the Rebuild back", async () => {
  const actor = character([named("Militech Stalker"), named("Power Rebuild"), named("Tech Rebuild")]);
  const [gun, power, tech] = [...actor.items];
  const asked = [];
  const pick = Modular.pick;
  Modular.pick = async (weapon, choices) => (asked.push(choices.map((c) => c.name)), tech.id);
  chat.length = 0;
  assert.deepEqual(await Modular.assemble(gun), { ok: true, rebuild: "tech" });
  assert.deepEqual(asked, [["Power Rebuild", "Tech Rebuild"]]);
  assert.deepEqual([gun.system.installedItems.list, gun.system.installedItems.usedSlots, tech.system.isInstalled], [[tech.id], 2, true]);
  assert.deepEqual([isApart(gun), gun.system.concealable.concealable], [false, false]);
  assert.match(chat.at(-1).content, /Modular\.Assembled/);
  assert.equal(hooks.preUpdateItem(gun, { system: { equipped: "equipped" } }), true, "together, it can be drawn");
  assert.deepEqual(await Modular.assemble(gun), { ok: false, reason: "together" });
  assert.deepEqual(Modular.state(gun).apart, false);

  gun.system.equipped = "equipped";
  assert.deepEqual(await Modular.disassemble(gun), { ok: true, rebuilds: ["Tech Rebuild"] });
  assert.deepEqual([gun.system.installedItems.list, gun.system.installedItems.usedSlots, tech.system.isInstalled], [[], 0, false]);
  assert.deepEqual([isApart(gun), gun.system.concealable.concealable, gun.system.equipped], [true, true, "carried"]);
  assert.ok(actor.items.has(tech.id), "the Rebuild is still theirs");
  assert.deepEqual(await Modular.disassemble(gun), { ok: false, reason: "apart" });

  // Back together as a Power gun this time; closing the dialog changes nothing.
  Modular.pick = async () => null;
  assert.deepEqual(await Modular.assemble(gun), { ok: false, reason: "cancelled" });
  assert.ok(isApart(gun));
  assert.deepEqual(await Modular.toggle(gun).then(() => null), null);
  assert.deepEqual(await Modular.assemble(gun, { rebuildId: power.id }), { ok: true, rebuild: "power" });
  assert.deepEqual(gun.system.installedItems.list, [power.id]);
  Modular.pick = pick;

  // Someone else's gun, and a gun that doesn't come apart.
  gun.isOwner = false;
  assert.deepEqual(await Modular.disassemble(gun), { ok: false, reason: "notYours" });
  assert.equal(Modular.state({ type: "weapon", flags: {} }), null);
});
