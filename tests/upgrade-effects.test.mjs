/** What an upgrade does counts while it's fitted: the compendium's numbers and effects, a shield's HP, older copies. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const CPR = "cyberpunk-red-core";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const items = readdirSync(path.join(root, "packs/_source/items-2070")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source/items-2070", f), "utf8")));
const named = (n, type = null) => items.find((d) => d.name === n && (!type || d.type === type));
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
const U = await import("../scripts/items/upgrade-effects.js");
U.UpgradeEffects.init();

/** An item's effects as { name: { key: value }, ... }, and which changes are tick-boxes ("?"), ticked to begin with ("?!"). */
const fx = (n, type) => Object.fromEntries(named(n, type).effects.map((e) => [e.name, Object.fromEntries(e.changes.map((c, i) => {
  const s = e.flags[CPR].changes.situational[i];
  return [c.key.replace(/^bonuses\.|^system\.stats\.|\.value$/g, ""), `${c.value}${s.isSituational ? "?" : ""}${s.onByDefault ? "!" : ""}`];
}))]));
const mods = (n) => Object.fromEntries(Object.entries(named(n, "itemUpgrade").system.modifiers ?? {}).map(([k, m]) => [k, m.isSituational ? `${m.value}?` : m.value]));

test("in the pack: the numbers an upgrade adds are CPR's own upgrade modifiers", () => {
  assert.deepEqual(mods("Better Coverage"), { shieldHp: 5 });
  assert.deepEqual(mods("Superdense Layer"), { shieldHp: 3 });
  assert.deepEqual(mods("Brawler Style"), { shieldHp: -2 });
  assert.deepEqual(mods("Carbon Plated"), { bodySp: 1, headSp: 1 });
  assert.deepEqual(mods("Superheavy Plates"), { bodySp: 3, headSp: 3 });
  assert.deepEqual(mods("Reactive Armor Panels"), { bodySp: 1 });
  assert.deepEqual(mods("Compatibility Rail"), { slots: 1 });
  assert.deepEqual(mods("Flared Magwell"), { slots: 1 });
  assert.deepEqual(mods("Modular Rails"), { slots: 2 });
  assert.deepEqual(mods("Rangefinder Scope"), { attackmod: "1?" }, "a tick-box on the attack");
  assert.deepEqual(mods("Expanded Housing"), { slots: 1 });
  assert.deepEqual(mods("ICE-Silo"), { slots: 2 });
  assert.deepEqual(mods("Kiroshi Premier Cybereye"), { slots: 1 });
  for (const d of items.filter((x) => x.type === "itemUpgrade")) {
    for (const [k, m] of Object.entries(d.system.modifiers ?? {})) {
      if (k === "secondaryWeapon") continue; // an underbarrel that is a weapon of its own: CPR's switch, not a number
      assert.deepEqual(Object.keys(m).sort(), ["isSituational", "onByDefault", "type", "value"], `${d.name}: ${k}`);
      assert.ok(m.type === "modifier" && Number.isInteger(m.value) && m.value !== 0, `${d.name}: ${k}`);
      // CPR drops a minus on an attack or damage roll (getAllUpgradeMods); it only counts where CPR sums (slots, SP, shield HP).
      if (m.value < 0) assert.ok(["shieldHp", "bodySp", "headSp", "slots"].includes(k), `${d.name}: ${k} ${m.value}`);
    }
  }
  // The stopgap tick-boxes aren't there: those wait for the attachment rules.
  for (const n of ["Short Scope", "Glow Sights", "Auto-Compensator", "Zenith"]) assert.equal(named(n, "itemUpgrade").system.modifiers, undefined, n);
});

test("in the pack: an Enhancement's effects are on while it's fitted", () => {
  assert.deepEqual(fx("Clairvoyant Optics"), { "Clairvoyant Optics (situational)": { perception: "1?", lipReading: "1?", concealOrRevealObject: "1?" } });
  assert.deepEqual(fx("Epimorphic Skeleton"), { "Epimorphic Skeleton": { maxHp: "5" } });
  assert.deepEqual(fx("Feedback Circuit"), { "Feedback Circuit (situational)": { driveLandVehicle: "1?", pilotAirVehicle: "1?", pilotSeaVehicle: "1?", ranged: "1?" } });
  assert.deepEqual(fx("Hardpoint Bracing"), { "Hardpoint Bracing": { ref: "1", dex: "1", move: "1" } });
  assert.deepEqual(fx("Immune Primer"), { "Immune Primer (situational)": { resistTortureOrDrugs: "2?" } });
  assert.deepEqual(fx("Independent Tracking"), { "Independent Tracking (situational)": { perceptionSight: "1?" } });
  assert.deepEqual(fx("Latency Trim"), { "Latency Trim (situational)": { evasion: "1?" } });
  for (const n of ["Clairvoyant Optics", "Epimorphic Skeleton", "Feedback Circuit", "Hardpoint Bracing", "Immune Primer", "Independent Tracking", "Latency Trim", "Plate Padding", "Spinal Bus", "War Paint"]) {
    const d = named(n, "itemUpgrade");
    assert.deepEqual([d.system.usage, d.flags[MOD].fittedEffects, d.effects.every((e) => !e.disabled)], ["installed", true, true], n);
  }
  assert.equal(named("Hardpoint Bracing").flags[MOD].needsHostEffect, true, "only against its piece's own penalty");
  assert.equal(items.filter((d) => d.flags?.[MOD]?.needsHostEffect).length, 1);
  // An Operating System's bonus "while it runs" is a switch, off until it does: not on for as long as it's fitted.
  assert.deepEqual(named("Zetatech ‘Reflex-Plus’ OS").effects.map((e) => [e.name, e.disabled]), [["Zetatech ‘Reflex-Plus’ OS (active)", true]]);
  assert.deepEqual(named("Militech ‘Falcon’ OS").effects.map((e) => [e.name, e.disabled, e.changes.length]), [["Militech ‘Falcon’ OS (active)", true, 1]]);
});

test("in the pack: chrome's effects, with CPR's keys", () => {
  assert.deepEqual(fx("Pain Editor"), { "Pain Editor": { hasPainSuppression: "1" } });
  assert.deepEqual(fx("Raven Microcybernetics MicroWaldo"), { "Raven Microcybernetics MicroWaldo": { surgery: "1" } });
  assert.deepEqual(fx("Medtool Cyberfinger"), { "Medtool Cyberfinger (situational)": { surgery: "1?" } });
  assert.equal(named("Medtool Cyberfinger").system.isWeapon, true, "still the Light Melee Weapon it is");
  assert.deepEqual(fx("Visual Cortex Support"), { "Visual Cortex Support (situational)": { perceptionSight: "1?" } });
  assert.deepEqual(fx("Opti-Zoom"), { "Opti-Zoom (situational)": { singleShot: "1?" } }, "CPR adds Single Shot's to Aimed Shots too");
  assert.deepEqual(fx("TeleOptics"), {}, "its +1 from 51 m is Neon Combat Manager's, by the distance: no tick-box beside it");
  assert.deepEqual(fx("XtremSight"), {}, "its Opti-Zoom and TeleOptics are options fixed in it");
  assert.deepEqual(fx("Stabber"), { "Stabber (situational)": { melee: "1?", aimedShot: "2?" } });
  assert.deepEqual(fx("Immovable Force"), { "Immovable Force (situational)": { autofire: "1?" } });
  assert.deepEqual(fx("Shock Absorber"), { "Shock Absorber (situational)": { autofire: "1?" } }, "the +1 it adds to");
  assert.deepEqual(fx("Oracle Cybereyes"), { "Oracle Cybereyes (situational)": { perception: "1?" } });
  assert.deepEqual(fx("Kairos 6-M"), { "Kairos 6-M (situational)": { pickLock: "2?", tactics: "2?", perception: "2?" } });
  assert.deepEqual(fx("Remote Sync"), { "Remote Sync (situational)": { electronicsAndSecurityTech: "2?" } });
  assert.deepEqual(fx("Neo-Soviet Cyberarm"), { "Neo-Soviet Cyberarm (situational)": { allActionsHands: "-1?" } });
  assert.deepEqual(fx("Chitin"), { Chitin: { universalDamageReduction: "2" } });
  assert.deepEqual(fx("C-Link Socket"), { "C-Link Socket (situational)": { interface: "1?!" } }, "ticked to begin with: an Interface roll has no tick-boxes for it");
  for (const n of ["Pain Editor", "Chitin", "Stabber", "C-Link Socket"]) assert.deepEqual([named(n).system.usage, named(n).effects.every((e) => !e.disabled)], ["installed", true], n);
  // What the wider reading mustn't catch: a drug's bonus for the surgeon, Initiative that depends on the moment, a choice.
  assert.deepEqual(fx("Blue Butter"), {});
  for (const n of ["Higurashi 20-13 Mantis Blades", "Freedom Style", "Dynalar ‘Professional’ OS"]) assert.deepEqual(fx(n), {}, n);
  assert.deepEqual(fx("Neo-Kabuto"), { "Neo-Kabuto (situational)": { meleeWeapon: "1?" } });
});

test("in the pack: three entries that didn't match their own text", () => {
  const eyes = named("Cockatrice Optics").system;
  assert.deepEqual([eyes.isFoundational, eyes.size, eyes.installedItems.slots, eyes.installedItems.allowedTypes], [true, 0, 2, ["cyberware", "itemUpgrade"]]);
  const arm = named("Radline Blitzkrieg Arc-Thrower Cyberarm").system;
  assert.deepEqual([arm.humanityLoss, arm.installedItems.slots, arm.isFoundational, arm.isWeapon], [{ static: 14, roll: "4d6" }, 0, true, true]);
  assert.match(arm.description.value, /HL:<\/strong> 14 \(4d6\)/);
  const blades = named("Higurashi 20-13 Mantis Blades").flags[MOD];
  assert.deepEqual([blades.countsAsBorgware, blades.borgwareCount], [true, 2]);
  assert.deepEqual([named("Oracle Cybereyes").system.installedItems.slots, named("Cyberarm").system.installedItems.slots], [2, 4], "the others as they were");
});

test("a shield's HP: what its upgrades make of it, and the damage it has taken stays", () => {
  const up = (n) => ({ type: "itemUpgrade", system: named(n).system });
  assert.deepEqual(U.shieldHpMod([]), { type: "modifier", value: 0 });
  assert.deepEqual(U.shieldHpMod([up("Better Coverage"), up("Superdense Layer"), up("Brawler Style"), up("Carbon Plated")]), { type: "modifier", value: 6 });
  assert.deepEqual(U.shieldHpMod([up("Better Coverage"), { system: { modifiers: { shieldHp: { type: "override", value: 20 } } } }]), { type: "override", value: 20 }, "as CPR: an override wins");
  assert.equal(U.shieldMax(10, { type: "modifier", value: 5 }), 15);
  assert.equal(U.shieldMax(10, { type: "override", value: 20 }), 20);
  const none = U.shieldHpMod([]);
  const plus5 = U.shieldHpMod([up("Better Coverage")]);
  const minus2 = U.shieldHpMod([up("Brawler Style")]);
  assert.equal(U.shieldAfter({ value: 10, max: 10 }, none, plus5), 15, "whole: whole");
  assert.equal(U.shieldAfter({ value: 4, max: 10 }, none, plus5), 9, "6 down stays 6 down");
  assert.equal(U.shieldAfter({ value: 9, max: 10 }, plus5, none), 4);
  assert.equal(U.shieldAfter({ value: 15, max: 10 }, plus5, none), 10);
  assert.equal(U.shieldAfter({ value: 10, max: 10 }, none, minus2), 8);
  assert.equal(U.shieldAfter({ value: 1, max: 10 }, none, minus2), 0, "never under 0");
  assert.equal(U.shieldAfter({ value: 8, max: 10 }, minus2, none), 10);
  assert.equal(U.shieldAfter({ value: 7, max: 10 }, none, none), null, "nothing changes");
  assert.equal(U.shieldAfter({ value: 7, max: 10 }, plus5, plus5), null);
});

test("fitting an upgrade to a shield moves its HP in the same update", () => {
  const parent = { items: new Map() };
  const add = (id, n) => parent.items.set(id, { id, type: "itemUpgrade", name: n, system: named(n).system });
  add("bc", "Better Coverage");
  add("bs", "Brawler Style");
  add("cp", "Carbon Plated");
  const shield = (value, list = []) => ({ type: "armor", name: "Bulletproof Shield", parent, system: { isShield: true, shieldHitPoints: { value, max: 10 }, installedItems: { list, slots: 3, usedSlots: 0 } } });
  // As CPR installs: the whole installedItems, nested.
  let changes = { _id: "s", system: { installedItems: { list: ["bc"], slots: 3, usedSlots: 0 } } };
  assert.equal(hooks.preUpdateItem(shield(10), changes), true);
  assert.deepEqual(changes.system.shieldHitPoints, { value: 15 });
  // A second one; flat keys.
  changes = { "system.installedItems.list": ["bc", "bs"], "system.installedItems.usedSlots": 1 };
  hooks.preUpdateItem(shield(12, ["bc"]), changes);
  assert.equal(changes["system.shieldHitPoints.value"], 10, "3 down of 15: 3 down of 13");
  // Taken out again.
  changes = { system: { installedItems: { list: [] } } };
  hooks.preUpdateItem(shield(15, ["bc"]), changes);
  assert.equal(changes.system.shieldHitPoints.value, 10);
  // Nothing to do: an upgrade that isn't about HP, an update that isn't about what's fitted, one that sets the HP itself,
  // armor that isn't a shield, a shield in the sidebar.
  changes = { system: { installedItems: { list: ["cp"] } } };
  hooks.preUpdateItem(shield(10), changes);
  assert.equal(changes.system.shieldHitPoints, undefined);
  changes = { system: { shieldHitPoints: { value: 3 } } };
  hooks.preUpdateItem(shield(10, ["bc"]), changes);
  assert.deepEqual(changes, { system: { shieldHitPoints: { value: 3 } } });
  changes = { system: { installedItems: { list: ["bc"] }, shieldHitPoints: { value: 15 } } };
  hooks.preUpdateItem(shield(10), changes);
  assert.equal(changes.system.shieldHitPoints.value, 15, "a Repair's own number stands");
  changes = { system: { installedItems: { list: ["bc"] } } };
  hooks.preUpdateItem({ ...shield(10), system: { ...shield(10).system, isShield: false } }, changes);
  hooks.preUpdateItem({ ...shield(10), parent: null }, changes);
  assert.equal(changes.system.shieldHitPoints, undefined);
});

test("a fitted upgrade's effects wait for what it's fitted to", () => {
  const upgrade = (id, flags = {}) => ({ id, type: "itemUpgrade", system: { usage: "installed" }, flags: { [MOD]: flags } });
  const host = (id, type, list, system = {}, effects = []) => ({ id, type, system: { ...system, installedItems: { list } }, effects });
  const pad = upgrade("pad");
  assert.equal(U.heldBack(pad, [pad], []), true, "loose in the gear");
  assert.equal(U.heldBack(pad, [pad, host("jack", "armor", ["pad"], { equipped: "owned" })], []), true, "on armor that isn't worn");
  assert.equal(U.heldBack(pad, [pad, host("jack", "armor", ["pad"], { equipped: "carried" })], []), true);
  assert.equal(U.heldBack(pad, [pad, host("jack", "armor", ["pad"], { equipped: "equipped" })], []), false);
  // Chrome: in the body, or an option in another piece; a suit on a vehicle sheet keeps no list.
  const eye = host("eye", "cyberware", ["opt"]);
  const option = host("opt", "cyberware", ["pad"]);
  assert.equal(U.heldBack(pad, [pad, host("lace", "cyberware", ["pad"])], []), true, "chrome on the shelf");
  assert.equal(U.heldBack(pad, [pad, host("lace", "cyberware", ["pad"])], ["lace"]), false);
  assert.equal(U.heldBack(pad, [pad, option, eye], ["eye"]), false);
  assert.equal(U.heldBack(pad, [pad, host("lace", "cyberware", ["pad"])], null), false);
  // In a holder: by what the holder is on.
  const mount = host("mount", "itemUpgrade", ["pad"]);
  assert.equal(U.heldBack(pad, [pad, mount, host("gun", "weapon", ["mount"], { equipped: "equipped" })], []), false);
  assert.equal(U.heldBack(pad, [pad, mount, host("gun", "weapon", ["mount"], { equipped: "owned" })], []), true);
  assert.equal(U.heldBack(pad, [pad, mount], []), true);
  // Hardpoint Bracing: only while its piece has an effect on (Dragoon Plating's −2; Heavy Subdermal Plating has none yet).
  const brace = upgrade("pad", { needsHostEffect: true });
  assert.equal(U.heldBack(brace, [brace, host("plate", "cyberware", ["pad"], {}, [{ disabled: false }])], ["plate"]), false);
  assert.equal(U.heldBack(brace, [brace, host("plate", "cyberware", ["pad"], {}, [])], ["plate"]), true);
  assert.equal(U.heldBack(brace, [brace, host("plate", "cyberware", ["pad"], {}, [{ disabled: true }])], ["plate"]), true);
  // Not ours to hold back: another usage, another kind of item.
  assert.equal(U.heldBack({ ...pad, system: { usage: "toggled" } }, [pad], []), false);
  assert.equal(U.heldBack({ id: "c", type: "cyberware", system: { usage: "installed" } }, [], []), false);
});

test("the patch: Installed is offered on an upgrade's sheet, and CPR's suppression also asks what the upgrade is on", () => {
  class Item {
    constructor(type) {
      this.type = type;
      this.system = {};
    }
    loadMixins() {
      // As CPR does: the method afresh, and the list the sheet reads.
      this.getAllowedUsage = () => (this.type === "cyberware" ? ["always", "toggled", "installed"] : ["always", "toggled", "carried", "equipped"]);
      this.system.allowedUsage = this.getAllowedUsage();
    }
  }
  class Effect {
    constructor(parent, disabled = false) {
      this.parent = parent;
      this.disabled = disabled;
      this.system = {};
    }
    determineSuppression() {
      this.system.isSuppressed = false;
      if (this.disabled) return;
      this.system.isSuppressed = this.parent.system.usage === "installed" && !this.parent.fitted;
    }
  }
  assert.equal(U.UpgradeEffects.patch(Item.prototype, Effect.prototype), true);
  assert.equal(U.UpgradeEffects.patch(Item.prototype, Effect.prototype), false, "once");
  const up = new Item("itemUpgrade");
  up.loadMixins();
  up.loadMixins();
  assert.deepEqual(up.system.allowedUsage, ["always", "toggled", "carried", "equipped", "installed"]);
  assert.deepEqual(up.getAllowedUsage(), ["always", "toggled", "carried", "equipped", "installed"]);
  const gun = new Item("weapon");
  gun.loadMixins();
  assert.deepEqual(gun.system.allowedUsage, ["always", "toggled", "carried", "equipped"]);
  const chrome = new Item("cyberware");
  chrome.loadMixins();
  assert.deepEqual(chrome.getAllowedUsage(), ["always", "toggled", "installed"]);

  // On a character: Plate Padding in an armorjack.
  const jack = { id: "jack", type: "armor", system: { equipped: "owned", installedItems: { list: ["pad"] } } };
  const pad = Object.assign(up, { id: "pad", fitted: true });
  pad.system.usage = "installed";
  const actor = { items: [pad, jack], system: { installedItems: { list: [] } } };
  pad.actor = actor;
  const e = new Effect(pad);
  e.determineSuppression();
  assert.equal(e.system.isSuppressed, true, "the armorjack isn't worn");
  jack.system.equipped = "equipped";
  e.determineSuppression();
  assert.equal(e.system.isSuppressed, false);
  pad.fitted = false;
  e.determineSuppression();
  assert.equal(e.system.isSuppressed, true, "CPR's own answer stands");
  const off = new Effect(pad, true);
  off.determineSuppression();
  assert.equal(off.system.isSuppressed, false, "a switched-off effect is left as CPR leaves it");
  // An effect on something else is CPR's alone, a toggled upgrade too.
  const other = new Effect({ type: "cyberware", system: { usage: "installed" }, fitted: true, actor });
  other.determineSuppression();
  assert.equal(other.system.isSuppressed, false);
  assert.equal(U.UpgradeEffects.idle({ type: "itemUpgrade", system: { usage: "toggled" }, actor }), false);
});

test("a sheet that couldn't show Installed doesn't turn a fitted upgrade to Always", () => {
  const pad = (allowed) => ({ type: "itemUpgrade", flags: { [MOD]: { fittedEffects: true } }, system: { usage: "installed", allowedUsage: allowed } });
  let changes = { "system.usage": "always", "system.price.market": 50 };
  assert.equal(U.keepUsage(pad(["always", "toggled"]), changes), true);
  assert.deepEqual(changes, { "system.price.market": 50 });
  changes = { system: { usage: "always", size: 1 } };
  hooks.preUpdateItem(pad(["always", "toggled"]), changes);
  assert.deepEqual(changes, { system: { size: 1 } });
  // Picked from a list that has Installed, or another usage, or not one of the compendium's: it stands.
  changes = { system: { usage: "always" } };
  assert.equal(U.keepUsage(pad(["always", "toggled", "installed"]), changes), false);
  assert.equal(U.keepUsage(pad(["always", "toggled"]), { system: { usage: "toggled" } }), false);
  assert.equal(U.keepUsage({ ...pad(["always"]), flags: {} }, changes), false);
  assert.equal(U.keepUsage({ ...pad(["always"]), type: "cyberware" }, changes), false);
  assert.equal(changes.system.usage, "always");
});

test("a world's older copies: what they lack, and nothing taken off", () => {
  const model = (n, type) => structuredClone(named(n, type));
  const copy = (n, over = {}) => {
    const d = model(n);
    return { _id: "x", name: d.name, type: d.type, system: structuredClone(d.system), flags: { [MOD]: { source2070: d.flags[MOD].source2070 } }, effects: d.effects.map((e) => ({ _id: e._id, name: e.name, disabled: e.disabled })), ...over };
  };
  assert.equal(U.upgradeFix(copy("Carbon Plated", { flags: model("Carbon Plated").flags }), model("Carbon Plated")), null, "as shipped: nothing to do");
  // An older Plate Padding: toggled, its effect off.
  const pad = copy("Plate Padding");
  pad.system.usage = "toggled";
  pad.effects[0].disabled = true;
  assert.deepEqual(U.upgradeFix(pad, model("Plate Padding")), { update: { [`flags.${MOD}.fittedEffects`]: true, "system.usage": "installed" }, toggle: [{ _id: pad.effects[0]._id, disabled: false }], add: [], drop: [] });
  // An Operating System's switch is left as it was; Reflex-Plus's old always-on effect stays (off), its switch arrives.
  const falcon = copy("Militech ‘Falcon’ OS");
  falcon.system.usage = "toggled";
  falcon.effects[0].disabled = false;
  assert.deepEqual(U.upgradeFix(falcon, model("Militech ‘Falcon’ OS")).toggle, []);
  const reflex = copy("Zetatech ‘Reflex-Plus’ OS", { effects: [{ _id: "old", name: "Zetatech ‘Reflex-Plus’ OS", disabled: true }] });
  reflex.system.usage = "toggled";
  const fixed = U.upgradeFix(reflex, model("Zetatech ‘Reflex-Plus’ OS"));
  assert.deepEqual([fixed.toggle, fixed.add.map((e) => [e.name, e.disabled, "_key" in e])], [[], [["Zetatech ‘Reflex-Plus’ OS (active)", true, false]]]);
  // Numbers and effects the compendium's item has now: Carbon Plated's SP, Hardpoint Bracing's and a Pain Editor's effect.
  const plated = copy("Carbon Plated");
  delete plated.system.modifiers;
  assert.deepEqual(U.upgradeFix(plated, model("Carbon Plated")).update, { "system.modifiers.bodySp": { type: "modifier", value: 1, isSituational: false, onByDefault: false }, "system.modifiers.headSp": { type: "modifier", value: 1, isSituational: false, onByDefault: false } });
  plated.system.modifiers = { bodySp: { type: "modifier", value: 2 }, headSp: { type: "modifier", value: null } };
  assert.deepEqual(Object.keys(U.upgradeFix(plated, model("Carbon Plated")).update), ["system.modifiers.headSp"], "a number set by hand stays");
  const brace = U.upgradeFix(copy("Hardpoint Bracing", { effects: [] }), model("Hardpoint Bracing"));
  assert.deepEqual([brace.update, brace.add.length], [{ [`flags.${MOD}.fittedEffects`]: true, [`flags.${MOD}.needsHostEffect`]: true }, 1]);
  const editor = U.upgradeFix(copy("Pain Editor", { effects: [] }), model("Pain Editor"));
  assert.deepEqual([editor.update, editor.toggle, editor.add.map((e) => e.changes[0].key)], [{}, [], ["bonuses.hasPainSuppression"]]);
  // Not ours: no compendium flag, another kind of item, another type of the same name.
  assert.equal(U.upgradeFix({ ...copy("Pain Editor", { effects: [] }), flags: {} }, model("Pain Editor")), null);
  assert.equal(U.upgradeFix(copy("Pain Editor", { effects: [], type: "gear" }), model("Pain Editor")), null);
  assert.equal(U.upgradeFix(null, model("Pain Editor")), null);
});

test("a world's older copies: the install plan the compendium's item now carries, and the pieces that became weapons", () => {
  const model = (n, type) => structuredClone(named(n, type));
  const copy = (n, type, system = null) => {
    const d = model(n, type);
    return { _id: "x", name: d.name, type: d.type, system: system ?? structuredClone(d.system), flags: { [MOD]: { source2070: d.flags[MOD].source2070 } }, effects: d.effects.map((e) => ({ _id: e._id, name: e.name, disabled: e.disabled })) };
  };
  assert.deepEqual(U.upgradeFix(copy("Drum Magazine"), model("Drum Magazine")).update, { [`flags.${MOD}.capacityMod`]: { column: "drum" } });
  assert.deepEqual(U.upgradeFix(copy("Sawn Off"), model("Sawn Off")).update, { [`flags.${MOD}.hostMod`]: { concealable: true, notWith: ["upsized power"] } });
  assert.deepEqual(U.upgradeFix(copy("Improved Reflexes"), model("Improved Reflexes")).update, { [`flags.${MOD}.armorMod`]: { zero: "ref" } });
  assert.deepEqual(U.upgradeFix(copy("Skin Weave", "cyberware"), model("Skin Weave", "cyberware")).update, { [`flags.${MOD}.chromeArmor`]: { sp: 7, kind: "skinweave", repair: "healing" } });
  assert.deepEqual(U.upgradeFix(copy("Chitin", "cyberware"), model("Chitin", "cyberware")).update, { [`flags.${MOD}.chromeArmorRepair`]: { add: 1 } });
  assert.deepEqual(U.upgradeFix(copy("XtremSight", "cyberware"), model("XtremSight", "cyberware")).update, { [`flags.${MOD}.builtIns`]: ["MicroOptics", "Opti-Zoom", "TeleOptics"] });
  // A piece whose penalty waits on a threshold: the threshold, and the penalty itself if the copy has none.
  const marrow = copy("Dense Marrow", "cyberware");
  marrow.effects = [];
  const fix = U.upgradeFix(marrow, model("Dense Marrow", "cyberware"));
  assert.deepEqual([fix.update, fix.add.map((e) => e.name)], [{ [`flags.${MOD}.effectUnless`]: { body: 13, fbc: true } }, ["Dense Marrow"]]);
  for (const flag of U.PLAN_FLAGS) assert.ok(items.some((d) => d.flags?.[MOD]?.[flag] !== undefined), `the pack uses ${flag}`);

  // A Popup Shotgun bought before it was a gun.
  const old = model("Popup Shotgun", "cyberware").system;
  const before = { type: old.type, size: old.size, isWeapon: false, concealable: { concealable: false, isConcealed: false }, installedItems: { allowed: true, allowedTypes: ["itemUpgrade"], list: [], slots: 0, usedSlots: 0 } };
  assert.deepEqual(U.upgradeFix(copy("Popup Shotgun", "cyberware", before), model("Popup Shotgun", "cyberware")).update, {
    "system.weaponType": "shotgun", "system.weaponSkill": "Shoulder Arms", "system.isRanged": true, "system.damage": "5d6", "system.rof": 1,
    "system.ammoVariety": ["shotgunShell", "shotgunSlug"], "system.usesType": "magazine", "system.dvTable": "DV Shotgun", "system.fireModes": { autoFire: 0, suppressiveFire: false },
    "system.magazine": { value: 0, max: 2, ammoData: null }, "system.isWeapon": true, "system.concealable": { concealable: true, isConcealed: false },
    "system.installedItems.allowedTypes": ["itemUpgrade", "ammo"]
  });
  assert.equal(U.upgradeFix(copy("Popup Shotgun", "cyberware"), model("Popup Shotgun", "cyberware")), null, "as shipped: nothing to do");
  assert.deepEqual(U.weaponFix(copy("Gorilla Arm", "cyberware"), model("Gorilla Arm", "cyberware")), {}, "already a weapon: its numbers are its owner's");
  // An underbarrel bought before it was a weapon of its own.
  const under = U.upgradeFix(copy("Micromissile Underbarrel", "itemUpgrade", { type: "weapon", size: 2 }), model("Micromissile Underbarrel"));
  assert.deepEqual(under.update, {
    "system.weaponType": "rocketLauncher", "system.weaponSkill": "Heavy Weapons", "system.isRanged": true, "system.damage": "5d6", "system.rof": 1,
    "system.ammoVariety": ["rocket"], "system.usesType": "magazine", "system.dvTable": "DV Missile Launcher", "system.fireModes": { autoFire: 0, suppressiveFire: false },
    "system.magazine": { value: 0, max: 3, ammoData: null }, "system.modifiers.secondaryWeapon": { configured: true }, "system.handsReq": 0, "system.installedItems.allowed": true,
    "system.installedItems.allowedTypes": ["ammo"], "system.installedItems.slots": 3
  });
  assert.equal(U.upgradeFix(copy("Micromissile Underbarrel"), model("Micromissile Underbarrel")), null);
  assert.deepEqual(U.weaponFix(copy("Grapple Gun Underbarrel"), model("Grapple Gun Underbarrel")), {}, "the compendium's isn't one");
  // One made a weapon while it still asked for a hand of its own.
  const handed = copy("Micromissile Underbarrel");
  handed.flags = model("Micromissile Underbarrel").flags;
  handed.system.handsReq = 1;
  assert.deepEqual(U.upgradeFix(handed, model("Micromissile Underbarrel")).update, { "system.handsReq": 0 });
  // A battery underbarrel: the weapon it is, and that it's fired with its gun's own Skill.
  const waver = U.upgradeFix(copy("Microwaver Underbarrel", "itemUpgrade", { type: "weapon", size: 2 }), model("Microwaver Underbarrel")).update;
  assert.deepEqual([waver[`flags.${MOD}.underbarrel`], waver["system.ammoVariety"], waver["system.magazine"].max, waver["system.handsReq"]], [{ hostSkill: true }, ["battery"], 4, 0]);
});

test("a world's older copies: TeleOptics' tick-box goes, a gun arm takes ammo, a shield has 4 slots", () => {
  const model = (n, type) => structuredClone(named(n, type));
  const tele = model("TeleOptics", "cyberware");
  const effect = (changes) => ({ _id: "fx", name: "TeleOptics (situational)", disabled: false, changes });
  const copy = (effects) => ({ _id: "x", name: tele.name, type: tele.type, system: structuredClone(tele.system), flags: { [MOD]: { source2070: {} } }, effects });
  assert.deepEqual(U.upgradeFix(copy([effect([{ key: "bonuses.singleShot", value: "1" }])]), tele), { update: {}, toggle: [], add: [], drop: ["fx"] });
  assert.equal(U.upgradeFix(copy([effect([{ key: "bonuses.singleShot", value: "1" }, { key: "bonuses.perception", value: "1" }])]), tele), null, "one its owner added to stays");
  assert.equal(U.upgradeFix(copy([{ _id: "own", name: "Zoom", disabled: false, changes: [{ key: "bonuses.singleShot", value: "1" }] }]), tele), null, "and one of another name");
  assert.equal(U.upgradeFix(copy([]), tele), null);
  const zoom = model("Opti-Zoom", "cyberware");
  assert.equal(U.upgradeFix({ _id: "x", name: zoom.name, type: zoom.type, system: zoom.system, flags: { [MOD]: { source2070: {} } }, effects: zoom.effects.map((e) => ({ _id: e._id, name: e.name, disabled: false, changes: e.changes })) }, zoom), null, "Opti-Zoom keeps its tick-box");

  // The Arc-Thrower: a gun since it was made, but nothing could be loaded into it.
  const arc = model("Radline Blitzkrieg Arc-Thrower Cyberarm", "cyberware");
  assert.deepEqual([arc.system.isWeapon, arc.system.isRanged, arc.system.installedItems.allowedTypes, arc.system.magazine.max], [true, true, ["cyberware", "itemUpgrade", "ammo"], 32]);
  const old = { _id: "x", name: arc.name, type: arc.type, system: { ...structuredClone(arc.system), installedItems: { ...arc.system.installedItems, allowedTypes: ["cyberware", "itemUpgrade"] } }, flags: { [MOD]: { source2070: {} } }, effects: [] };
  assert.deepEqual(U.upgradeFix(old, arc).update, { "system.installedItems.allowedTypes": ["cyberware", "itemUpgrade", "ammo"] });
  for (const d of items.filter((i) => i.type === "cyberware" && i.system.isWeapon && i.system.isRanged)) assert.ok(d.system.installedItems.allowedTypes.includes("ammo"), `${d.name} can be loaded`);

  // Shields: 4 upgrade slots (Core Rules Ch12), in the pack and on copies.
  const shields = items.filter((d) => d.type === "armor" && d.system.isShield);
  assert.deepEqual(shields.map((d) => d.name).sort(), ["Bulletproof Shield", "Gun Shield (Heavy)", "Gun Shield (Light)", "Gun Shield (Medium)"]);
  for (const d of shields) assert.deepEqual([d.system.installedItems.allowed, d.system.installedItems.allowedTypes, d.system.installedItems.slots], [true, ["itemUpgrade"], U.SHIELD_SLOTS], d.name);
  const shield = (slots, flags = { [MOD]: { source2070: {} } }) => ({ type: "armor", system: { isShield: true, installedItems: { allowed: true, slots } }, flags });
  assert.deepEqual(U.shieldSlotsFix(shield(3)), { "system.installedItems.slots": 4 });
  assert.equal(U.shieldSlotsFix(shield(4)), null);
  assert.equal(U.shieldSlotsFix(shield(6)), null, "more, set by hand, stays");
  assert.equal(U.shieldSlotsFix(shield(3, {})), null, "not the compendium's");
  assert.equal(U.shieldSlotsFix({ type: "armor", system: { isShield: false, installedItems: { slots: 3 } }, flags: { [MOD]: { source2070: {} } } }), null);
});

test("Hardpoint Bracing takes the edge off a penalty: not while the plating's own penalty is waived", () => {
  const plating = structuredClone(named("Heavy Subdermal Plating", "cyberware"));
  const bracing = structuredClone(named("Hardpoint Bracing", "itemUpgrade"));
  const host = { ...plating, id: "p", system: { ...plating.system, installedItems: { list: ["b"] } }, areEffectsSuppressed: () => false };
  const up = { ...bracing, id: "b" };
  const who = (body) => {
    const actor = { flags: {}, _source: { system: { stats: { body: { value: body } } } }, system: { installedItems: { list: ["p"] }, stats: {} }, items: [host, up], effects: [] };
    host.parent = actor;
    up.parent = actor;
    return actor;
  };
  who(10);
  assert.equal(U.UpgradeEffects.idle(up), false, "BODY 10: −2 from the plating, +1 back");
  who(14);
  assert.equal(U.UpgradeEffects.idle(up), true, "BODY 14: no penalty, so nothing to take the edge off");
});

test("in the pack: the underbarrels that are a weapon are weapons of their own, CPR's way", () => {
  const net = named("NET Launcher Underbarrel", "itemUpgrade").system;
  const missile = named("Micromissile Underbarrel", "itemUpgrade").system;
  const guns = items.filter((d) => d.system?.modifiers?.secondaryWeapon?.configured);
  assert.deepEqual(guns.map((d) => d.name).sort(), ["Crossbow Underbarrel", "Flamethrower Underbarrel", "Grenade Launcher Underbarrel", "Micromissile Underbarrel",
    "Microwaver Underbarrel", "NET Launcher Underbarrel", "Shotgun Underbarrel", "Shrieker Underbarrel", "Stun Gun Underbarrel"]);
  assert.equal(named("Grapple Gun Underbarrel", "itemUpgrade").system.modifiers?.secondaryWeapon?.configured ?? false, false, "a Grapple Gun isn't a weapon");
  const line = (n) => {
    const s = named(n, "itemUpgrade").system;
    return [s.weaponType, s.weaponSkill, s.damage, s.magazine.max, s.dvTable, s.ammoVariety];
  };
  assert.deepEqual(line("Shotgun Underbarrel"), ["shotgun", "Shoulder Arms", "5d6", 2, "DV Shotgun", ["shotgunShell", "shotgunSlug"]]);
  assert.deepEqual(line("Grenade Launcher Underbarrel"), ["grenadeLauncher", "Heavy Weapons", "6d6", 1, "DV Grenade Launcher", ["grenade"]]);
  assert.deepEqual(line("Crossbow Underbarrel"), ["bow", "Archery", "4d6", 1, "DV Bow", ["arrow"]]);
  assert.deepEqual(line("Flamethrower Underbarrel"), ["shotgun", "Heavy Weapons", "3d6", 2, "DV Shotgun", ["shotgunShell"]], "a Shotgun fired with Heavy Weapons, Incendiary Shells only");
  assert.deepEqual(line("Microwaver Underbarrel"), ["vHeavyPistol", "Handgun", "0", 4, "DV Pistol", ["battery"]]);
  assert.deepEqual(line("Shrieker Underbarrel"), ["vHeavyPistol", "Handgun", "0", 4, "DV Pistol", ["battery"]]);
  assert.deepEqual(line("Stun Gun Underbarrel"), ["heavyPistol", "Handgun", "3d6", 4, "DV Pistol", ["battery"]]);
  // The generic weapons each one doubles as, where the pack has it: same class, damage and range table.
  for (const [under, gun] of [["Shotgun Underbarrel", "Shotgun"], ["Grenade Launcher Underbarrel", "Grenade Launcher"], ["Crossbow Underbarrel", "Bow / Crossbow"], ["Microwaver Underbarrel", "Microwaver"], ["Shrieker Underbarrel", "Shrieker"]]) {
    const [u, g] = [named(under, "itemUpgrade").system, named(gun, "weapon").system];
    assert.deepEqual([u.weaponType, u.damage, u.dvTable], [g.weaponType, g.damage, g.dvTable], under);
  }
  for (const d of guns) {
    assert.equal(d.system.handsReq, 0, d.name);
    assert.deepEqual([d.system.installedItems.allowed, d.system.installedItems.allowedTypes, d.system.size, d.system.isRanged, d.system.rof], [true, ["ammo"], 2, true, 1], d.name);
  }
  // The net they fire is in the pack, to load.
  const slug = named("Net Slug", "ammo").system;
  assert.deepEqual([slug.variety, slug.price.market, slug.amount, slug.ablationValue, slug.overrides.damage], ["shotgunSlug", 50, 1, 0, { minimum: "", mode: "set", value: "0" }]);
  assert.ok(named("Popup Net Launcher", "cyberware").system.ammoVariety.includes(slug.variety) && net.ammoVariety.includes(slug.variety));
  assert.deepEqual([missile.weaponType, missile.weaponSkill, missile.damage, missile.magazine.max, missile.dvTable, missile.ammoVariety, missile.isRanged], ["rocketLauncher", "Heavy Weapons", "5d6", 3, "DV Missile Launcher", ["rocket"], true]);
  assert.deepEqual([net.weaponType, net.weaponSkill, net.damage, net.magazine.max, net.dvTable, net.ammoVariety], ["shotgun", "Shoulder Arms", "0", 2, "DV Shotgun (Slug)", ["shotgunSlug"]]);
  for (const s of [net, missile]) {
    assert.equal(s.handsReq, 0, "CPR adds an underbarrel's hands to the gun's own");
    assert.deepEqual([s.installedItems.allowed, s.installedItems.allowedTypes, s.size], [true, ["ammo"], 2], "loaded by installing its ammo; still 2 slots on the gun");
  }
});

test("the fix-up: once per world on the GM's client, and not through CPR's own Item#update", async () => {
  const log = [];
  const doc = (n, where, over = {}) => {
    const d = structuredClone(named(n));
    const effects = (over.effects ?? d.effects).map((e) => ({ id: e._id, name: e.name, disabled: over.off ? true : e.disabled }));
    return {
      id: `${where}-${n}`, name: d.name, type: d.type, system: { ...d.system, ...(over.system ?? {}) }, flags: { [MOD]: { source2070: {} } }, effects,
      update: async () => assert.fail("CPR's Item#update switches every effect on when usage changes"),
      updateEmbeddedDocuments: async (t, list) => log.push([where, n, t, list]),
      createEmbeddedDocuments: async (t, list) => log.push([where, n, "add", list.map((e) => e.name)]),
      constructor: { updateDocuments: async (list) => log.push([where, n, "Item", list]) }
    };
  };
  const actor = (name, list) => {
    const a = { name, items: list, updateEmbeddedDocuments: async (t, updates) => log.push([name, t, updates]) };
    for (const i of list) i.parent = a;
    return a;
  };
  const fetched = [];
  game.packs = { get: (id) => (id === `${MOD}.items-2070` ? {
    getIndex: async () => items.map((d) => ({ _id: d._id, name: d.name, type: d.type })),
    getDocument: async (id) => { fetched.push(id); return { toObject: () => structuredClone(items.find((d) => d._id === id)) }; }
  } : null) };
  const old = { system: { usage: "toggled" }, off: true };
  game.items = [doc("Spinal Bus", "world", old)];
  game.actors = [actor("V", [doc("Plate Padding", "V", old), doc("Pain Editor", "V", { effects: [] }), doc("Sandevistan", "V"), { id: "g", name: "Plate Padding", type: "gear", flags: {}, system: {} }])];
  game.scenes = [{ tokens: [{ actorLink: false, actor: actor("Ganger", [doc("Plate Padding", "Ganger", old)]) }, { actorLink: true, actor: game.actors[0] }] }];

  game.users.activeGM = { id: "someone-else" };
  await U.UpgradeEffects.ready();
  assert.equal(log.length, 0, "not the active GM: nothing");
  game.users.activeGM = { id: "gm" };
  await U.UpgradeEffects.ready();
  assert.equal(settings.get(U.EFFECTS_SETTING), U.EFFECTS_VERSION);
  const usage = { [`flags.${MOD}.fittedEffects`]: true, "system.usage": "installed" };
  assert.deepEqual(log.filter((l) => l[0] === "world"), [["world", "Spinal Bus", "Item", [{ _id: "world-Spinal Bus", ...usage }]], ["world", "Spinal Bus", "ActiveEffect", [{ _id: named("Spinal Bus").effects[0]._id, disabled: false }]]]);
  assert.deepEqual(log.filter((l) => l[0] === "V" && l[1] === "Item"), [["V", "Item", [{ _id: "V-Plate Padding", ...usage }]]]);
  assert.deepEqual(log.filter((l) => l[2] === "add"), [["V", "Pain Editor", "add", ["Pain Editor"]]]);
  assert.equal(log.filter((l) => l[0] === "Ganger").length, 2, "an unlinked token's own copy too");
  assert.equal(new Set(fetched).size, fetched.length, "each compendium item read once");
  assert.equal(fetched.length, 4, "and only the ones the world has (Sandevistan included: nothing to do for it)");
  assert.match(notes.at(-1), /UpgradeEffects\.Fixed.*"count":4/);
  const n = log.length;
  await U.UpgradeEffects.ready();
  assert.equal(log.length, n, "once");
  game.user.isGM = false;
  assert.equal(await U.UpgradeEffects.migrate(), 0);
  game.user.isGM = true;
});
