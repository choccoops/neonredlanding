/** Chrome that comes with options fixed in it gets them when it lands on a sheet; a penalty that waits on a threshold is held back. */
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
globalThis.Hooks = { on: (name, fn) => (hooks[name] = fn) };
globalThis.ui = { notifications: { warn: (m) => notes.push(m), info: (m) => notes.push(m) } };
globalThis.game = {
  user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" } }, items: [], actors: [], scenes: [],
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  settings: { register: (m, k, o) => settings.set(k, o.default), get: (m, k) => settings.get(k), set: async (m, k, v) => settings.set(k, v) },
  packs: { get: (id) => (id === `${MOD}.items-2070` ? { getIndex: async () => items.map((d) => ({ _id: d._id, name: d.name, type: d.type })), getDocument: async (id) => ({ toObject: () => structuredClone(items.find((d) => d._id === id)) }) } : null) }
};
const B = await import("../scripts/items/built-ins.js");
const C = await import("../scripts/items/conditional-effects.js");
B.BuiltIns.init();

function actorWith(...list) {
  let n = 0;
  const actor = {
    id: "a", name: "V", isOwner: true, list, created: [],
    items: { get: (id) => actor.list.find((i) => i.id === id), [Symbol.iterator]: () => actor.list[Symbol.iterator]() },
    async createEmbeddedDocuments(type, data, options) {
      const docs = data.map((d) => ({ ...structuredClone(d), id: `new${++n}`, parent: actor }));
      actor.created.push({ names: docs.map((d) => d.name), options });
      actor.list.push(...docs);
      return docs;
    },
    async updateEmbeddedDocuments(type, data) {
      for (const u of data) {
        const i = actor.items.get(u._id);
        if (u["system.installedItems.list"]) i.system.installedItems.list = u["system.installedItems.list"];
        for (const [k, v] of Object.entries(u)) if (k.startsWith(`flags.${MOD}.`)) i.flags[MOD][k.split(".").at(-1)] = v;
      }
    }
  };
  for (const i of list) i.parent = actor;
  return actor;
}
const piece = (id, name) => ({ ...structuredClone(named(name)), id });

test("in the pack: eight pieces name their fixed options, each one a piece of chrome in the compendium", () => {
  // (Corpochrome models carry their base piece's, and what comes fitted on top: corpochrome.test.mjs.)
  const flagged = items.filter((d) => d.flags?.[MOD]?.builtIns && !d.flags[MOD].corpochrome);
  assert.deepEqual(flagged.map((d) => d.name).sort(), ["Cockatrice Optics", "Hausstock-W Arms", "N-Tech Barrage Cyberarm", "Neo-Soviet Cyberarm", "Oracle Cybereyes", "Rocklin Augmentics Skydrivers", "Wyzard Romanova Cyberlegs", "XtremSight"]);
  for (const d of flagged) {
    assert.deepEqual(B.BUILT_INS[d.name.toLowerCase()], d.flags[MOD].builtIns, d.name);
    assert.ok(d.system.installedItems.allowed && d.system.installedItems.allowedTypes.includes("cyberware"), `${d.name} holds options`);
    for (const o of d.flags[MOD].builtIns) assert.ok(named(o), `${d.name}: ${o}`);
    assert.deepEqual(B.builtInsOf({ type: "cyberware", name: d.name, flags: {} }), d.flags[MOD].builtIns, `${d.name}: an older copy`);
  }
  assert.deepEqual(named("Wyzard Romanova Cyberlegs").flags[MOD].builtIns, ["Talon Foot"], "one Talon Foot");
  assert.deepEqual(B.builtInsOf(named("Cyberarm")), []);
});

test("a fixed option goes in at no Humanity Loss, no slot and no price", () => {
  const data = B.builtInData(named("Image Enhance"), "host");
  assert.deepEqual([data.system.size, data.system.humanityLoss, data.system.price.market, data.flags[MOD].builtInOf, data._id, data.folder], [0, { static: 0, roll: "0" }, 0, "host", undefined, undefined]);
  assert.equal(data.effects.length, 1, "what it does comes along");
  assert.equal(named("Image Enhance").system.size, 1, "the compendium's own is untouched");
});

test("landing on a sheet: its options are added and installed in it, once", async () => {
  const eyes = piece("eyes", "Oracle Cybereyes");
  const actor = actorWith(eyes);
  hooks.createItem(eyes, {}, "someone else");
  hooks.createItem(eyes, {}, "gm");
  assert.equal(await B.BuiltIns.add(eyes), 0, "the hook's own run did it");
  assert.deepEqual(actor.created, [{ names: ["Color Shift", "Image Enhance"], options: { createInstalled: false, CPRsplitStack: true, cprSkipMookAutoInstall: true } }]);
  assert.deepEqual([eyes.system.installedItems.list, eyes.system.installedItems.usedSlots, eyes.flags[MOD].builtInsDone], [["new1", "new2"], 0, true]);
  // Its owner pulls one out: it isn't put back.
  eyes.system.installedItems.list = ["new1"];
  actor.list = actor.list.filter((i) => i.id !== "new2");
  assert.equal(await B.BuiltIns.add(eyes), 0);
  assert.equal(actor.created.length, 1);
  // A plain piece of chrome, or one in the sidebar: nothing.
  const arm = piece("arm", "Cyberarm");
  hooks.createItem({ ...arm, parent: actor }, {}, "gm");
  hooks.createItem({ ...piece("x", "XtremSight"), parent: null }, {}, "gm");
  await B.BuiltIns.add(eyes);
  assert.equal(actor.created.length, 1);
});

test("a character who already has the piece: what's missing is added, what they fitted themselves counts", async () => {
  const sight = piece("sight", "XtremSight");
  const zoom = { ...piece("zoom", "Opti-Zoom") };
  sight.system.installedItems.list = ["zoom"];
  const actor = actorWith(sight, zoom);
  assert.deepEqual(B.missingBuiltIns(sight, [zoom]), ["MicroOptics", "TeleOptics"]);
  game.actors = [actor];
  await B.BuiltIns.ready();
  assert.deepEqual(actor.created.map((c) => c.names), [["MicroOptics", "TeleOptics"]]);
  assert.deepEqual(sight.system.installedItems.list, ["zoom", "new1", "new2"]);
  assert.equal(settings.get(B.BUILTINS_SETTING), B.BUILTINS_VERSION);
  assert.match(notes.at(-1), /BuiltIns\.Fixed .*"count":2/);
  assert.equal(await B.BuiltIns.migrate(), 0, "again: nothing");
  // An option that lost its place (made, never installed) is put back in.
  const legs = piece("legs", "Wyzard Romanova Cyberlegs");
  legs.flags[MOD].builtInsDone = true;
  const foot = { ...piece("foot", "Talon Foot") };
  foot.flags[MOD].builtInOf = "legs";
  const other = actorWith(legs, foot);
  assert.deepEqual(B.strayBuiltIns(legs, [legs, foot]), ["foot"]);
  game.actors = [other];
  await B.BuiltIns.migrate();
  assert.deepEqual([legs.system.installedItems.list, other.created], [["foot"], []]);
  game.actors = [];
});

test("in the pack: five pieces whose penalty waits on a threshold carry the penalty and the threshold", () => {
  const fx = (n) => Object.fromEntries(named(n).effects.flatMap((e) => e.changes.map((c) => [`${c.key.replace(/^bonuses\.|^system\.stats\.|\.value$/g, "")}${/situational/.test(e.name) ? "?" : ""}`, Number(c.value)])));
  assert.deepEqual(fx("Dense Marrow"), { ref: -1, dex: -1, move: -1 });
  assert.deepEqual(fx("Heavy Subdermal Plating"), { ref: -2, dex: -2, move: -2 });
  assert.deepEqual(fx("N-Tech Barrage Cyberarm"), { move: -1, "allActionsHands?": -1 });
  assert.deepEqual(fx("Needle Leg"), { move: -1 });
  assert.deepEqual(fx("Neo-Soviet Cyberarm"), { "allActionsHands?": -1 });
  for (const [name, unless] of Object.entries(C.CONDITIONAL)) {
    const doc = items.find((d) => d.type === "cyberware" && d.name.toLowerCase() === name);
    assert.deepEqual(doc.flags[MOD].effectUnless, unless, name);
    assert.ok(doc.effects.every((e) => !e.disabled), `${name}: on, and held back by the threshold`);
    assert.deepEqual(C.unlessOf({ type: "cyberware", name: doc.name, flags: {} }), unless);
  }
  assert.equal(items.filter((d) => d.flags?.[MOD]?.effectUnless).length, 5);
  assert.equal(C.unlessOf(named("Skin Weave")), null);
});

test("a STAT as the sheet will show it, and when a threshold is met", () => {
  assert.equal(C.statWith(6, [{ mode: 2, value: "2" }, { mode: 2, value: "-1" }]), 7);
  assert.equal(C.statWith(6, [{ mode: 2, value: "2" }, { mode: 4, value: "14", priority: 10 }]), 16, "a floor set before the adds");
  assert.equal(C.statWith(6, [{ mode: 5, value: "12" }, { mode: 2, value: "1" }]), 12);
  assert.equal(C.statWith(6, [{ mode: 3, value: "4" }, { mode: 2, value: "x" }]), 4);
  const who = (body, fbc = false, base = 0) => ({ body, fbc, skillBase: () => base });
  assert.equal(C.unlessMet({ body: 13, fbc: true }, who(12)), false);
  assert.equal(C.unlessMet({ body: 13, fbc: true }, who(13)), true);
  assert.equal(C.unlessMet({ body: 13, fbc: true }, who(6, true)), true);
  assert.equal(C.unlessMet({ body: 9 }, who(6, true)), false, "a conversion only counts where the entry says so");
  assert.equal(C.unlessMet({ skill: { name: "Athletics", base: 13 } }, who(20, true, 12)), false);
  assert.equal(C.unlessMet({ skill: { name: "Athletics", base: 13 } }, who(0, false, 13)), true);
  assert.equal(C.unlessMet(null, who(20)), false);
});

test("on a character: the penalty is suppressed while BODY, a conversion or the Skill Base is there", () => {
  const fxOf = (doc, extra = {}) => doc.effects.map((e) => ({ ...e, ...extra }));
  const chrome = (name, over = {}) => { const d = named(name); return { id: name, name, type: "cyberware", flags: d.flags, effects: fxOf(d), system: { isInstalled: true }, areEffectsSuppressed: () => false, ...over }; };
  const muscle = { id: "m", name: "Grafted Muscle", type: "cyberware", flags: {}, system: { isInstalled: true }, areEffectsSuppressed: () => false, effects: [{ disabled: false, changes: [{ key: "system.stats.body.value", mode: 2, value: "2" }] }] };
  const athletics = (level) => ({ id: "ath", name: "Athletics", type: "skill", system: { stat: "dex", level }, flags: {} });
  const actor = (body, dex, list, flags = {}) => {
    const a = { flags, _source: { system: { stats: { body: { value: body }, dex: { value: dex } } } }, system: { stats: { body: { value: 99 }, dex: { value: 99 } } }, items: list, effects: [] };
    for (const i of list) i.parent = a;
    return a;
  };
  const marrow = chrome("Dense Marrow");
  assert.equal(C.ConditionalEffects.met(marrow, actor(12, 6, [marrow])), false);
  assert.equal(C.ConditionalEffects.met(marrow, actor(13, 6, [marrow])), true);
  assert.equal(C.ConditionalEffects.met(marrow, actor(11, 6, [marrow, muscle])), true, "11 with a Grafted Muscle's +2");
  assert.equal(C.ConditionalEffects.met(marrow, actor(11, 6, [marrow, { ...muscle, areEffectsSuppressed: () => true }])), false, "muscle that isn't installed doesn't count");
  assert.equal(C.ConditionalEffects.met(marrow, actor(6, 6, [marrow], { "cpr-neon-full-borg": { fbcBody: true } })), true);
  assert.equal(C.ConditionalEffects.met(marrow, actor(6, 6, [marrow, { id: "f", name: "FBC Alpha", type: "cyberware", system: { isInstalled: true }, flags: {}, effects: [] }])), true);
  const arm = chrome("N-Tech Barrage Cyberarm");
  assert.equal(C.ConditionalEffects.met(arm, actor(9, 6, [arm])), true);
  assert.equal(C.ConditionalEffects.met(arm, actor(8, 6, [arm], { "cpr-neon-full-borg": { fbcBody: true } })), false);
  // A Needle Leg: DEX + Athletics, with the DEX another piece's live penalty leaves.
  const leg = chrome("Needle Leg");
  assert.equal(C.ConditionalEffects.met(leg, actor(6, 7, [leg, athletics(6)])), true);
  assert.equal(C.ConditionalEffects.met(leg, actor(6, 7, [leg, athletics(5)])), false);
  assert.equal(C.ConditionalEffects.met(leg, actor(6, 7, [leg, athletics(6), marrow])), false, "Dense Marrow's −1 DEX bites");
  assert.equal(C.ConditionalEffects.met(leg, actor(13, 7, [leg, athletics(6), marrow])), true, "and doesn't at BODY 13");
  assert.equal(C.ConditionalEffects.met(leg, actor(6, 7, [leg])), false, "no such Skill");
  assert.equal(C.ConditionalEffects.met(chrome("Skin Weave"), actor(20, 6, [])), false);

  // CPR asks each effect whether it's suppressed.
  class Effect {
    constructor(parent, disabled = false) { Object.assign(this, { parent, disabled, system: {} }); }
    determineSuppression() { this.system.isSuppressed = false; }
  }
  assert.equal(C.ConditionalEffects.patch(Effect.prototype), true);
  assert.equal(C.ConditionalEffects.patch(Effect.prototype), false, "once");
  const run = (parent, disabled) => { const e = new Effect(parent, disabled); e.determineSuppression(); return e.system.isSuppressed; };
  actor(13, 6, [marrow]);
  assert.equal(run(marrow), true);
  assert.equal(run(marrow, true), false, "an effect that's off is just off");
  actor(12, 6, [marrow]);
  assert.equal(run(marrow), false);
  assert.equal(run({ type: "weapon", name: "Dense Marrow", flags: {} }), false);
  assert.equal(run(null), false);
});

test("options are made through Foundry itself, so an open mook sheet doesn't treat them as dragged onto it", async () => {
  const eyes = piece("eyes", "Oracle Cybereyes");
  const actor = actorWith(eyes);
  const direct = [];
  let n = 0;
  globalThis.CONFIG = { Item: { documentClass: { async createDocuments(data, options) {
    direct.push({ names: data.map((d) => d.name), parent: options.parent });
    const docs = data.map((d) => ({ ...structuredClone(d), id: `made${++n}`, parent: actor }));
    // Something else removes the second one before the list is written.
    actor.list.push(docs[0]);
    return docs;
  } } } };
  try {
    await B.BuiltIns.add(eyes);
    assert.deepEqual(direct, [{ names: ["Color Shift", "Image Enhance"], parent: actor }]);
    assert.equal(actor.created.length, 0, "not through the actor's own create, where Cyberpunk RED's mook sheet steps in");
    assert.deepEqual(eyes.system.installedItems.list, ["made1"], "an option that's gone again isn't listed");
  } finally {
    delete globalThis.CONFIG;
  }
});
