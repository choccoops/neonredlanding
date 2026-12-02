/** Corpochrome: a brand-name model is built as its base piece, counts as it where chrome is known by name, and comes with what's fitted. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const dir = path.join(root, "packs/_source/items-2070");
const docs = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")));
const items = docs.filter((d) => d.system);
const named = (n, type = "cyberware") => items.find((d) => d.name === n && d.type === type);
const hooks = {};
const settings = new Map();
globalThis.Hooks = { on: (name, fn) => (hooks[name] = fn) };
globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
globalThis.game = {
  user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" } }, items: [], actors: [], scenes: [],
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  settings: { register: (m, k, o) => settings.set(k, o.default), get: (m, k) => settings.get(k), set: async (m, k, v) => settings.set(k, v) },
  packs: { get: (id) => (id === `${MOD}.items-2070` ? { getIndex: async () => items.map((d) => ({ _id: d._id, name: d.name, type: d.type })), getDocument: async (id) => ({ toObject: () => structuredClone(items.find((d) => d._id === id)) }) } : null) }
};
const { countsAs } = await import("../scripts/constants.js");
const B = await import("../scripts/items/built-ins.js");
const A = await import("../scripts/items/chrome-armor.js");
const R = await import("../scripts/items/chrome-repair.js");
const P = await import("../scripts/items/popup-mounts.js");
const D = await import("../scripts/items/deck-slots.js");

// The book's table (Item Compendium, Cyberware, Corpochrome): base piece, option, price, HL, and size or slots given.
const BOOK = {
  "Arasaka Kohama MZ": ["Cyberarm", "hl", 2000, 3, { gives: 4 }],
  "Arasaka Neural Bridge": ["Ex-Disk", "slot", 2000, 3, { size: 1 }],
  "Arasaka Yonaguni XC": ["Cyberaudio Suite", "hl", 1700, 3, { gives: 3 }],
  "Biodyne WR-098 Infiniti": ["Rocklin Augmentics Skydrivers", "slot", 4000, 14, { gives: 4 }],
  "Dynalar PX-12 Coolant": ["Newton Module", "hl", 2000, 11, { size: 1 }],
  "Fenghuang Hu Shén-II": ["Adrenaline Convertor", "hl", 2000, 11, { size: 1 }],
  "Jinguji Superarm": ["Cyberarm", "slot", 3000, 7, { gives: 5 }],
  "Jinguji Superlegs": ["Wyzard Romanova Cyberlegs", "hl", 4000, 11, { gives: 3 }],
  "Kendachi Opti-Blade": ["Popup Melee Weapon", "hl", 1000, 3, { size: 2 }],
  "Kiroshi Allsight": ["Kiroshi MonoVision", "slot", 1000, 14, { gives: 4 }],
  "Militech Bi-Launcher": ["Popup Grenade Launcher", "capacity", 1000, 7, { size: 2 }],
  "Militech Cannonade": ["Cyberarm", "slot", 2000, 7, { gives: 5 }],
  "Moore Tech Liskamm-C": ["Hausstock-W Arms", "slot", 10000, 21, { gives: 2 }],
  "Zetatech Superarmor": ["Subdermal Armor", "hl", 3000, 11, { size: 1 }]
};
const corpo = items.filter((d) => d.flags?.[MOD]?.corpochrome);
const strip = (d) => Object.fromEntries(Object.entries(d.flags[MOD]).filter(([k]) => !["source2070", "countsAs", "corpochrome", "builtIns", "deckSlots"].includes(k)));
const changes = (d) => d.effects.map((e) => [e.name.replace(d.name, "*"), e.changes, e.disabled, e.flags]);

test("in the pack: the fourteen models, in their own folder, each built as its base piece with the book's numbers", () => {
  assert.deepEqual(corpo.map((d) => d.name).sort(), Object.keys(BOOK).sort());
  const folder = docs.find((d) => d._id === corpo[0].folder);
  assert.equal(folder?.name, "Corpochrome");
  for (const d of corpo) {
    const [baseName, option, price, hl, slots] = BOOK[d.name];
    const base = named(baseName);
    const s = d.system;
    assert.equal(d.folder, folder._id, d.name);
    assert.deepEqual([d.flags[MOD].countsAs, d.flags[MOD].corpochrome], [baseName, { base: baseName, option }], d.name);
    assert.equal(countsAs(d), baseName);
    // Its own: price, Humanity Loss, slots.
    assert.deepEqual([s.price.market, s.humanityLoss.static], [price, hl], d.name);
    if (slots.gives) assert.deepEqual([s.isFoundational, s.size, s.installedItems.slots], [true, 0, slots.gives], d.name);
    else assert.deepEqual([s.isFoundational, s.size], [false, slots.size], d.name);
    // The rest is its base piece's: kind, what it holds, weapon, icon, effects and every install plan.
    for (const k of ["type", "isWeapon", "isRanged", "weaponType", "weaponSkill", "damage", "dvTable", "ammoVariety", "concealable", "usage"]) assert.deepEqual(s[k], base.system[k], `${d.name}: ${k}`);
    assert.deepEqual(s.installedItems.allowedTypes, base.system.installedItems.allowedTypes, d.name);
    assert.equal(d.img, base.img, d.name);
    assert.deepEqual(changes(d), changes(base), `${d.name}: its base piece's effects`);
    assert.deepEqual(strip(d), strip(base), `${d.name}: its base piece's install plans`);
    for (const f of base.flags[MOD].builtIns ?? []) assert.ok(d.flags[MOD].builtIns.includes(f), `${d.name}: ${f}`);
    // What it is, said on the item.
    assert.match(s.description.value, new RegExp(`<strong>Corpochrome</strong> of the ${baseName}: it works as that piece does and takes its Enhancements\\. Built-in option: [^<]+, which isn't its Tech Upgrade`), d.name);
    assert.match(s.description.value, /Item Compendium \(2070\) • Cyberware<\/small>/, `${d.name}: keeps the book's text and source`);
  }
  // The differences the book lists.
  assert.deepEqual([named("Militech Bi-Launcher").system.magazine.max, named("Popup Grenade Launcher").system.magazine.max], [2, 1]);
  assert.deepEqual(named("Arasaka Neural Bridge").flags[MOD].deckSlots, { hardware: 1 }, "a second Hardware-only slot on top of the Ex-Disk's");
  assert.equal(named("Fenghuang Hu Shén-II").effects[0].name, "Fenghuang Hu Shén-II (active)", "its switch, as the Adrenaline Convertor's");
  assert.equal(named("Kiroshi Allsight").system.type, "borgware");
});

test("what comes fitted: free built-ins by name, pieces with their own slots and Humanity Loss as { name }", () => {
  const fitted = Object.fromEntries(corpo.filter((d) => d.flags[MOD].builtIns).map((d) => [d.name, d.flags[MOD].builtIns]));
  assert.deepEqual(fitted, {
    "Arasaka Kohama MZ": [{ name: "Reinforced Cyberlimb Upgrade" }],
    "Arasaka Yonaguni XC": [{ name: "Amplified Hearing" }, { name: "Level Damper" }, { name: "Radar Detector (implant)" }],
    "Biodyne WR-098 Infiniti": ["Jump Booster", { name: "Reinforced Cyberlimb Upgrade", humanityLoss: { static: 6, roll: "2d6" } }],
    "Jinguji Superarm": ["Superchrome® Covering"],
    "Jinguji Superlegs": ["Talon Foot", "Superchrome® Covering"],
    "Militech Cannonade": [{ name: "Popup Shotgun", humanityLoss: { static: 3, roll: "1d6" } }],
    "Moore Tech Liskamm-C": ["Gorilla Arm", "Reinforced Cyberlimb Upgrade"],
    "Zetatech Superarmor": [{ name: "Para Bellum (SP 12 or lower / SP 13 or higher)", type: "itemUpgrade" }]
  });
  for (const list of Object.values(fitted)) for (const e of list) assert.ok(named(B.builtInName(e), e.type ?? "cyberware"), B.builtInName(e));
  // Free: no slot, no HL. Fitted as it is: its own slots and HL, or the entry's.
  const free = B.builtInData(named("Superchrome® Covering"), "h", "Superchrome® Covering");
  assert.deepEqual([free.system.size, free.system.humanityLoss], [0, { static: 0, roll: "0" }]);
  const arm = B.builtInData(named("Reinforced Cyberlimb Upgrade"), "h", { name: "Reinforced Cyberlimb Upgrade" });
  assert.deepEqual([arm.system.size, arm.system.humanityLoss, arm.system.price.market], [1, { static: 3, roll: "1d6" }, 0]);
  const gun = B.builtInData(named("Popup Shotgun"), "h", { name: "Popup Shotgun", humanityLoss: { static: 3, roll: "1d6" } });
  assert.deepEqual([gun.system.size, gun.system.humanityLoss, gun.system.isWeapon, gun.flags[MOD].builtInOf], [3, { static: 3, roll: "1d6" }, true, "h"]);
  const pb = B.builtInData(named("Para Bellum (SP 12 or lower / SP 13 or higher)", "itemUpgrade"), "h", fitted["Zetatech Superarmor"][0]);
  assert.equal(pb.system.humanityLoss, undefined, "an Enhancement has no Humanity Loss of its own");
});

function actorWith(...list) {
  let n = 0;
  const actor = {
    id: "a", name: "V", isOwner: true, list, created: [],
    items: { get: (id) => actor.list.find((i) => i.id === id), [Symbol.iterator]: () => actor.list[Symbol.iterator]() },
    async createEmbeddedDocuments(type, data) {
      const made = data.map((d) => ({ ...structuredClone(d), id: `new${++n}`, parent: actor }));
      actor.created.push(...made);
      actor.list.push(...made);
      return made;
    },
    async updateEmbeddedDocuments(type, data) {
      for (const u of data) {
        const i = actor.items.get(u._id);
        if (u["system.installedItems.list"]) i.system.installedItems.list = u["system.installedItems.list"];
        if (u["system.installedItems.usedSlots"] !== undefined) i.system.installedItems.usedSlots = u["system.installedItems.usedSlots"];
        for (const [k, v] of Object.entries(u)) if (k.startsWith(`flags.${MOD}.`)) i.flags[MOD][k.split(".").at(-1)] = v;
      }
    }
  };
  for (const i of list) i.parent = actor;
  return actor;
}
const piece = (id, name, type = "cyberware") => ({ ...structuredClone(named(name, type)), id });

test("on a sheet: a Cannonade's Popup Shotgun takes 3 of its 5 slots at HL 3; a Yonaguni comes full at HL 10 in all", async () => {
  const arm = piece("arm", "Militech Cannonade");
  const actor = actorWith(arm);
  assert.equal(await B.BuiltIns.add(arm), 1);
  const gun = actor.created[0];
  assert.deepEqual([gun.name, gun.system.size, gun.system.humanityLoss, gun.system.price.market], ["Popup Shotgun", 3, { static: 3, roll: "1d6" }, 0]);
  assert.deepEqual([arm.system.installedItems.list, arm.system.installedItems.usedSlots, arm.system.installedItems.slots - arm.system.installedItems.usedSlots], [[gun.id], 3, 2]);
  const suite = piece("suite", "Arasaka Yonaguni XC");
  const other = actorWith(suite);
  await B.BuiltIns.add(suite);
  assert.deepEqual(other.created.map((i) => [i.name, i.system.size]), [["Amplified Hearing", 1], ["Level Damper", 1], ["Radar Detector (implant)", 1]]);
  // Cyberpunk RED adds what's installed in a piece to its HL when the piece goes in.
  assert.equal(suite.system.humanityLoss.static + other.created.reduce((n, i) => n + i.system.humanityLoss.static, 0), 10);
  assert.equal(suite.system.installedItems.usedSlots, 3);
  // A free built-in leaves the slots alone.
  const legs = piece("legs", "Jinguji Superlegs");
  const third = actorWith(legs);
  await B.BuiltIns.add(legs);
  assert.deepEqual([third.created.map((i) => [i.name, i.system.size, i.system.humanityLoss.static]), legs.system.installedItems.usedSlots], [[["Talon Foot", 0, 0], ["Superchrome® Covering", 0, 0]], 0]);
});

test("a Zetatech Superarmor: Subdermal Armor whose fitted Para Bellum makes it SP12, mending as Subdermal Armor does", async () => {
  const plate = piece("plate", "Zetatech Superarmor");
  const actor = actorWith(plate);
  await B.BuiltIns.add(plate);
  const pb = actor.created[0];
  assert.deepEqual([pb.type, plate.system.installedItems.list], ["itemUpgrade", [pb.id]]);
  assert.deepEqual(A.companionPlan(actor.list, ["plate"]).map((p) => [p.name, p.sp]), [["Zetatech Superarmor", 12]]);
  assert.equal(R.repairRuleOf(plate), "healing");
});

test("counts as its base piece where a table knows chrome by name: a copy without the plan flags still works", () => {
  const old = (name) => ({ type: "cyberware", name, flags: { [MOD]: { countsAs: BOOK[name][0] } } });
  assert.equal(countsAs({ name: "Cyberarm" }), "Cyberarm");
  assert.equal(countsAs(null), "");
  assert.deepEqual(A.chromeArmorOf(old("Zetatech Superarmor")), A.CHROME_ARMOR["subdermal armor"]);
  assert.equal(R.repairRuleOf(old("Zetatech Superarmor")), "healing");
  assert.deepEqual(P.popupMountOf(old("Kendachi Opti-Blade")), { kind: "melee", limb: "arm" });
  assert.deepEqual(B.builtInsOf(old("Moore Tech Liskamm-C")), ["Gorilla Arm", "Reinforced Cyberlimb Upgrade"]);
  assert.equal(A.chromeArmorOf({ type: "cyberware", name: "Zetatech Superarmor", flags: {} }), null, "by its own name it's nothing");
});

test("an Arasaka Neural Bridge in a Cybersuite: one more Hardware slot here, its first as an Ex-Disk's (Neon At Home)", () => {
  const suite = { id: "suite", type: "cyberware", name: "Cybersuite", flags: {}, system: { installedItems: { list: ["bridge"] } } };
  const bridge = { ...piece("bridge", "Arasaka Neural Bridge"), system: { ...named("Arasaka Neural Bridge").system } };
  const grant = D.deckGrant([suite, bridge], ["suite"]);
  assert.deepEqual([grant.hardware, grant.sources], [1, ["Arasaka Neural Bridge"]]);
  const plain = { ...suite, system: { installedItems: { list: ["disk"] } } };
  assert.equal(D.deckGrant([plain, piece("disk", "Ex-Disk")], ["suite"]).hardware, 0, "a plain Ex-Disk's slot is Neon At Home's");
});
