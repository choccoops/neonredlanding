/**
 * Chrome that is one gun or another by its ammo (a Projectile Launch System), chrome that adds slots to a
 * Cybersuite's deck (a Cogito Lattice, a Memory Boost), and chrome that holds a weapon (the popup mounts).
 */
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
const home = { active: false, api: { rig: () => null } };
globalThis.Hooks = { on: (name, fn) => (hooks[name] = [...(hooks[name] ?? []), fn]) };
globalThis.Handlebars = { escapeExpression: (s) => String(s) };
globalThis.ui = { notifications: { warn: (m) => notes.push(m), info: (m) => notes.push(m) } };
let answer = null;
globalThis.foundry = { applications: { api: { DialogV2: { wait: async (o) => (typeof answer === "function" ? answer(o) : answer) } } } };
globalThis.game = {
  user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" } }, items: { get: () => null }, actors: [], scenes: [],
  modules: { get: (id) => (id === "cpr-neon-at-home" ? home : null) },
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  settings: { register: (m, k, o) => settings.set(k, o.default), get: (m, k) => settings.get(k), set: async (m, k, v) => settings.set(k, v) }
};
const B = await import("../scripts/items/by-ammo.js");
const D = await import("../scripts/items/deck-slots.js");
const P = await import("../scripts/items/popup-mounts.js");
const U = await import("../scripts/items/upgrade-effects.js");
B.ByAmmo.init();
D.DeckSlots.init();
P.PopupMounts.init();

const piece = (id, name, type = "cyberware", list = [], more = {}) => { const d = structuredClone(named(name, type)); return { ...d, id, system: { ...d.system, installedItems: { ...(d.system.installedItems ?? {}), list }, ...more } }; };
const setPath = (o, p, v) => { const parts = p.split("."); let at = o; for (const k of parts.slice(0, -1)) at = at[k] ??= {}; if (parts.at(-1).startsWith("-=")) delete at[parts.at(-1).slice(2)]; else at[parts.at(-1)] = v; };
function actorWith(body, ...list) {
  const actor = {
    id: "a", uuid: "Actor.a", name: "V", isOwner: true, list, log: [],
    system: { installedItems: { list: body } },
    items: { get: (id) => actor.list.find((i) => i.id === id), [Symbol.iterator]: () => actor.list[Symbol.iterator]() },
    async updateEmbeddedDocuments(type, data, options) {
      actor.log.push(structuredClone(data));
      for (const { _id, ...u } of data) for (const [k, v] of Object.entries(u)) setPath(actor.items.get(_id), k, v);
      actor.options = options;
    }
  };
  for (const i of list) i.parent = actor;
  return actor;
}
const fire = (name, ...args) => (hooks[name] ?? []).map((fn) => fn(...args));

/* ------------------------------------------ */
/*  A Projectile Launch System by its ammo     */
/* ------------------------------------------ */

test("a Projectile Launch System is a Grenade Launcher or a Rocket Launcher by what's loaded", () => {
  const pls = piece("pls", "Projectile Launch System");
  assert.deepEqual(B.byAmmoOf(pls), named("Projectile Launch System").flags[MOD].byAmmo);
  assert.deepEqual(B.byAmmoOf({ type: "cyberware", name: "Projectile Launch System", flags: {} }), B.BY_AMMO["projectile launch system"], "an older copy, by its name");
  assert.equal(B.byAmmoOf(piece("s", "Popup Shotgun")), null);
  const rocket = { id: "r", type: "ammo", system: { variety: "rocket" } };
  const grenade = { id: "g", type: "ammo", system: { variety: "grenade" } };
  const resolve = (id) => [rocket, grenade].find((i) => i.id === id) ?? null;
  assert.deepEqual(B.byAmmoUpdate(pls, ["r"], resolve), { weaponType: "rocketLauncher", damage: "8d6", dvTable: "DV Rocket Launcher" });
  assert.equal(B.byAmmoUpdate(pls, ["g"], resolve), null, "a grenade: it's a Grenade Launcher already");
  assert.equal(B.byAmmoUpdate(pls, [], resolve), null, "unloaded: it stays what it was");
  assert.equal(B.byAmmoUpdate(pls, ["x"], resolve), null);
  // On a character: the rocket goes in, and the same update makes it a Rocket Launcher (both shapes CPR writes).
  const actor = actorWith(["arm"], pls, rocket, grenade);
  const nested = { system: { installedItems: { list: ["r"], usedSlots: 0 } } };
  assert.deepEqual(fire("preUpdateItem", pls, nested, {}, "gm").filter((r) => r !== true), [], "the write goes through");
  assert.deepEqual([nested.system.weaponType, nested.system.damage, nested.system.dvTable], ["rocketLauncher", "8d6", "DV Rocket Launcher"]);
  const flat = { "system.installedItems": { list: ["r"], usedSlots: 0 } };
  fire("preUpdateItem", pls, flat, {}, "gm");
  assert.equal(flat["system.damage"], "8d6");
  Object.assign(pls.system, { weaponType: "rocketLauncher", damage: "8d6", dvTable: "DV Rocket Launcher" });
  const back = { system: { installedItems: { list: ["g"] } } };
  fire("preUpdateItem", pls, back, {}, "gm");
  assert.deepEqual([back.system.weaponType, back.system.damage, back.system.dvTable], ["grenadeLauncher", "6d6", "DV Grenade Launcher"]);
  assert.equal(actor.log.length, 0, "nothing written apart");
});

test("copies in a world: a launcher bought before it was a gun becomes one, and a Launch Capacity Override gets its number", () => {
  const model = (n, type) => structuredClone(named(n, type));
  const copy = (n, type, system) => { const d = model(n, type); return { ...d, system: system ?? d.system, flags: { [MOD]: { source2070: d.flags[MOD].source2070 } }, effects: [] }; };
  const before = { type: "cyberArm", size: 2, isWeapon: false, concealable: { concealable: false, isConcealed: false }, installedItems: { allowed: true, allowedTypes: ["itemUpgrade"], list: [], slots: 0, usedSlots: 0 } };
  const pgl = U.upgradeFix(copy("Popup Grenade Launcher", "cyberware", before), model("Popup Grenade Launcher", "cyberware")).update;
  assert.deepEqual([pgl["system.isWeapon"], pgl["system.weaponType"], pgl["system.weaponSkill"], pgl["system.damage"], pgl["system.magazine"], pgl["system.dvTable"], pgl["system.installedItems.allowedTypes"]],
    [true, "grenadeLauncher", "Heavy Weapons", "6d6", { value: 0, max: 1, ammoData: null }, "DV Grenade Launcher", ["itemUpgrade", "ammo"]]);
  const pls = U.upgradeFix(copy("Projectile Launch System", "cyberware", before), model("Projectile Launch System", "cyberware")).update;
  assert.deepEqual([pls["system.isWeapon"], pls["system.ammoVariety"], pls[`flags.${MOD}.byAmmo`]], [true, ["grenade", "rocket"], named("Projectile Launch System").flags[MOD].byAmmo]);
  const lco = U.upgradeFix(copy("Launch Capacity Override", "itemUpgrade", { type: "cyberware", size: 0 }), model("Launch Capacity Override", "itemUpgrade")).update;
  assert.deepEqual(lco["system.modifiers.magazine"], { type: "modifier", value: 4, isSituational: false, onByDefault: false });
  for (const [n, type, flag] of [["Cogito Lattice", "itemUpgrade", "deckSlots"], ["Memory Boost", "cyberware", "deckSlots"], ["Popup Melee Weapon", "cyberware", "popupMount"], ["Knee Mounting", "itemUpgrade", "popupMountMod"], ["Polska Watchdog", "cyberware", "cybersuite"]]) {
    assert.deepEqual(U.upgradeFix(copy(n, type), model(n, type)).update[`flags.${MOD}.${flag}`], named(n, type).flags[MOD][flag], `${n}: ${flag}`);
  }
  // A Memory Boost already in someone's head is left where it is: only the plan is added.
  assert.deepEqual(Object.keys(U.upgradeFix(copy("Memory Boost", "cyberware", { ...model("Memory Boost").system, isFoundational: true, size: 0 }), model("Memory Boost", "cyberware")).update), [`flags.${MOD}.deckSlots`]);
});

/* ------------------------------------------ */
/*  Slots for the deck in a Cybersuite         */
/* ------------------------------------------ */

test("in the pack: a Cogito Lattice and a Memory Boost add to the deck, and the Cybersuites are marked", () => {
  assert.deepEqual(named("Cogito Lattice", "itemUpgrade").flags[MOD].deckSlots, { hardware: 1, asSuit: true });
  assert.deepEqual(named("Memory Boost").flags[MOD].deckSlots, { booster: 1 });
  for (const [n, type] of [["Cogito Lattice", "itemUpgrade"], ["Memory Boost", "cyberware"]]) assert.deepEqual(D.deckSlotsOf({ type, name: n, flags: {} }), named(n, type).flags[MOD].deckSlots, `${n}: an older copy`);
  // A Memory Boost takes a Neural Link slot and holds no chrome of its own.
  const mb = named("Memory Boost").system;
  assert.deepEqual([mb.isFoundational, mb.size, mb.installedItems.slots, mb.installedItems.allowedTypes], [false, 1, 0, ["itemUpgrade"]]);
  const suites = items.filter((d) => d.flags?.[MOD]?.cybersuite).map((d) => d.name.toLowerCase()).sort();
  assert.equal(suites.length, 10);
  assert.deepEqual(suites.filter((n) => !n.startsWith("cybersuite")), [...D.CYBERSUITES].sort(), "the branded ones, by name");
  for (const n of suites) assert.equal(D.isCybersuite({ type: "cyberware", name: n, flags: {} }), true, n);
  assert.equal(D.isCybersuite(named("Neural Link")), false);
});

test("what a character's chrome adds to their Cybersuite's deck", () => {
  const suite = piece("suite", "Cybersuite");
  const link = (...list) => piece("link", "Neural Link", "cyberware", list);
  const sub = (...list) => piece("sub", "Subdermal Armor", "cyberware", list);
  const cogito = piece("cog", "Cogito Lattice", "itemUpgrade");
  const boost = (id) => piece(id, "Memory Boost");
  const suit = (equipped) => ({ id: "bw", name: "Bodyweight Suit (Body)", type: "armor", system: { equipped } });
  const grant = (items, body = ["link", "sub"]) => { const g = D.deckGrant(items, body); return [g.hardware, g.booster, g.total]; };
  assert.deepEqual(grant([link("suite"), suite, sub("cog"), cogito]), [1, 0, 1]);
  assert.deepEqual(D.deckGrant([link("suite"), suite, sub("cog"), cogito], ["link", "sub"]).sources, ["Cogito Lattice"]);
  assert.deepEqual(grant([link(), sub("cog"), cogito]), [0, 0, 0], "no Cybersuite: no deck of its to add to");
  assert.deepEqual(grant([link("suite"), suite, sub(), cogito]), [0, 0, 0], "not fitted");
  assert.deepEqual(grant([link("suite"), suite, sub("cog"), cogito], ["link"]), [0, 0, 0], "the armor isn't installed");
  assert.deepEqual(grant([link("suite"), suite, sub("cog"), cogito, suit("equipped")]), [0, 0, 0], "a Bodyweight Suit worn gives that slot already");
  assert.deepEqual(grant([link("suite"), suite, sub("cog"), cogito, suit("carried")]), [1, 0, 1]);
  assert.deepEqual(grant([link("suite", "m1", "m2"), suite, boost("m1"), boost("m2")]), [0, 2, 2], "one for a Booster per Memory Boost");
  assert.deepEqual(grant([link("suite", "m1"), suite, boost("m1"), sub("cog"), cogito]), [1, 1, 2]);
  assert.deepEqual(grant([link("suite"), suite, boost("m1")]), [0, 0, 0], "a Memory Boost that isn't installed");
  // The deck's number: what was added before comes off, what's wanted now goes on.
  assert.deepEqual(D.deckSlotsUpdate({ slots: 7, added: 0 }, 1), { slots: 8, added: 1 });
  assert.equal(D.deckSlotsUpdate({ slots: 8, added: 1 }, 1), null);
  assert.deepEqual(D.deckSlotsUpdate({ slots: 8, added: 1 }, 0), { slots: 7, added: 0 });
  assert.deepEqual(D.deckSlotsUpdate({ slots: 9, added: 1 }, 2), { slots: 10, added: 2 }, "a count edited by hand keeps the edit");
  // With Neon At Home: on top of its rig's number, which it writes back whenever it syncs; never fewer than what's in the deck.
  assert.deepEqual(D.deckSlotsUpdate({ slots: 7, added: 1, used: 3 }, 1, { total: 7 }), { slots: 8, added: 1 }, "that module rewrote the count: the slot goes back on");
  assert.equal(D.deckSlotsUpdate({ slots: 8, added: 1, used: 8 }, 1, { total: 7 }), null);
  assert.deepEqual(D.deckSlotsUpdate({ slots: 8, added: 1, used: 8 }, 0, { total: 7 }), { slots: 8, added: 0 }, "full: the count stays what's in it");
  assert.deepEqual(D.deckSlotsUpdate({ slots: 8, added: 1, used: 5 }, 0, { total: 7 }), { slots: 7, added: 0 });
});

test("the added slots are for what the piece says: a notice, nothing refused", () => {
  const hw = { type: "itemUpgrade", system: { size: 1 } };
  const booster = { type: "program", system: { size: 1, class: "booster" } };
  const attacker = { type: "program", system: { size: 1, class: "attacker" } };
  const n = (x, count) => Array.from({ length: count }, () => x);
  assert.equal(D.grantMisuse(8, { hardware: 1 }, [...n(attacker, 7), hw]), null);
  assert.equal(D.grantMisuse(8, { hardware: 1 }, n(attacker, 8)), "hardware", "a Program in the Hardware-only slot");
  assert.equal(D.grantMisuse(8, { booster: 1 }, [...n(attacker, 7), booster]), null);
  assert.equal(D.grantMisuse(8, { booster: 1 }, [...n(attacker, 7), hw]), "booster", "Hardware in the Booster's slot");
  assert.equal(D.grantMisuse(8, { booster: 1 }, n(attacker, 8)), "booster");
  // A quickhack is stored as a booster but counts as an Attacker: it can't use the Booster's slot.
  const quickhack = { type: "program", system: { size: 1, class: "booster" }, flags: { "cpr-neon-hub": { quickhack: true } } };
  assert.equal(D.grantMisuse(8, { booster: 1 }, [...n(attacker, 7), quickhack]), "booster", "a quickhack in the Booster's slot");
  assert.equal(D.grantMisuse(8, { booster: 1 }, [...n(attacker, 6), quickhack, booster]), null);
  assert.equal(D.grantMisuse(9, { hardware: 1, booster: 1 }, [...n(attacker, 7), hw, booster]), null);
  assert.equal(D.grantMisuse(9, { hardware: 1, booster: 1 }, [...n(attacker, 8), hw]), "booster");
  assert.equal(D.grantMisuse(7, {}, n(attacker, 7)), null, "nothing added: nothing to say");
});

test("on a character: the running deck gets the slots, loses them with the piece, and a deck put away gives them back", async () => {
  const deck = { id: "deck", name: "Cyberdeck", type: "cyberdeck", flags: {}, system: { equipped: "equipped", installedItems: { list: [], slots: 7, usedSlots: 0 } } };
  const spare = { id: "spare", name: "Spare", type: "cyberdeck", flags: {}, system: { equipped: "carried", installedItems: { list: [], slots: 5, usedSlots: 0 } } };
  const actor = actorWith(["link", "sub"], piece("link", "Neural Link", "cyberware", ["suite", "mb"]), piece("suite", "Cybersuite"), piece("mb", "Memory Boost"),
    piece("sub", "Subdermal Armor", "cyberware", ["cog"]), piece("cog", "Cogito Lattice", "itemUpgrade"), deck, spare);
  assert.deepEqual(D.DeckSlots.of(actor).sources.sort(), ["Cogito Lattice", "Memory Boost"]);
  assert.equal(await D.DeckSlots.sync(actor), 1);
  assert.deepEqual([deck.system.installedItems.slots, deck.flags[MOD].deckSlotsAdded, spare.system.installedItems.slots], [9, 2, 5]);
  assert.deepEqual(actor.options, { [MOD]: { deckSlots: true } }, "its own write isn't answered");
  assert.equal(await D.DeckSlots.sync(actor), 0, "nothing to do twice");
  // A Program in the last slot that isn't a Booster: said, and the install goes through.
  const programs = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, type: "program", system: { size: 1, class: "attacker" } }));
  actor.list.push(...programs);
  notes.length = 0;
  deck.system.installedItems.list = programs.slice(0, 7).map((p) => p.id);
  assert.deepEqual(fire("preUpdateItem", deck, { system: { installedItems: { list: programs.map((p) => p.id) } } }, {}, "gm").filter((r) => r !== true), []);
  assert.equal(notes.length, 1);
  assert.match(notes[0], /NEONHUB\.DeckSlots\.Misuse\.booster/);
  deck.system.installedItems.list = [];
  // The other deck is run instead.
  deck.system.equipped = "carried";
  spare.system.equipped = "equipped";
  await D.DeckSlots.sync(actor);
  assert.deepEqual([deck.system.installedItems.slots, deck.flags[MOD].deckSlotsAdded, spare.system.installedItems.slots, spare.flags[MOD].deckSlotsAdded], [7, 0, 7, 2]);
  // The Lattice comes off the armor.
  actor.items.get("sub").system.installedItems.list = [];
  await D.DeckSlots.sync(actor);
  assert.deepEqual([spare.system.installedItems.slots, spare.flags[MOD].deckSlotsAdded], [6, 1]);
  // Neon At Home runs the rig: hand-held, the deck isn't the Cybersuite's; in the suite it's on top of the rig's number.
  home.active = true;
  home.api.rig = () => ({ link: "hand", deck: spare, cap: { total: 5 } });
  await D.DeckSlots.sync(actor);
  assert.deepEqual([spare.system.installedItems.slots, spare.flags[MOD].deckSlotsAdded], [5, 0]);
  home.api.rig = () => ({ link: "suite", deck: spare, cap: { total: 5 } });
  await D.DeckSlots.sync(actor);
  assert.deepEqual([spare.system.installedItems.slots, spare.flags[MOD].deckSlotsAdded], [6, 1]);
  spare.system.installedItems.slots = 5; // that module set its own number again
  await D.DeckSlots.sync(actor);
  assert.equal(spare.system.installedItems.slots, 6);
  home.active = false;
});

/* ------------------------------------------ */
/*  Popup weapon mounts                        */
/* ------------------------------------------ */

const weapon = (id, name, more = {}) => ({ id, name, type: "weapon", flags: {}, system: { isRanged: false, weaponType: "medMelee", handsReq: 1, equipped: "carried", concealable: { concealable: false, isConcealed: false }, ...more } });

test("in the pack: four mounts, by kind and limb, and a Knee Mounting", () => {
  const own = items.filter((d) => !d.flags?.[MOD]?.corpochrome);  // a Kendachi Opti-Blade is a mount as its base piece: corpochrome.test.mjs
  const mounts = Object.fromEntries(own.filter((d) => d.flags?.[MOD]?.popupMount).map((d) => [d.name.toLowerCase(), d.flags[MOD].popupMount]));
  assert.deepEqual(mounts, P.POPUP_MOUNTS);
  for (const d of own.filter((x) => x.flags?.[MOD]?.popupMount)) {
    assert.equal(d.system.type, d.flags[MOD].popupMount.limb === "leg" ? "cyberLeg" : "cyberArm", d.name);
    assert.deepEqual(P.popupMountOf({ type: "cyberware", name: d.name, flags: {} }), d.flags[MOD].popupMount, `${d.name}: an older copy`);
    // Cyberpunk RED can't put a weapon in it: its allowed types stay what the system knows.
    assert.ok(!d.system.installedItems.allowedTypes.includes("weapon"), d.name);
  }
  assert.deepEqual(named("Knee Mounting", "itemUpgrade").flags[MOD].popupMountMod, { veryHeavy: true });
  assert.equal(P.popupMountOf(named("Popup Shotgun")), null, "a gun of its own, not a mount");
});

test("what a mount takes", () => {
  const melee = { kind: "melee" };
  const ranged = { kind: "ranged" };
  assert.equal(P.mountRefuses(melee, weapon("k", "Knife", { weaponType: "lightMelee" })), null);
  assert.equal(P.mountRefuses(melee, weapon("s", "Sword", { weaponType: "heavyMelee" })), null);
  assert.equal(P.mountRefuses(melee, weapon("c", "Chainsaw", { weaponType: "vHeavyMelee" })), "veryHeavy");
  assert.equal(P.mountRefuses(melee, weapon("c", "Chainsaw", { weaponType: "vHeavyMelee" }), { veryHeavy: true }), null, "with a Knee Mounting");
  assert.equal(P.mountRefuses(melee, weapon("c", "Sledgehammer", { weaponType: "vHeavyMelee", handsReq: 2 }), { veryHeavy: true }), "twoHanded");
  assert.equal(P.mountRefuses(melee, weapon("p", "Pistol", { isRanged: true, weaponType: "heavyPistol" })), "notMelee");
  assert.equal(P.mountRefuses(ranged, weapon("p", "Pistol", { isRanged: true, weaponType: "heavyPistol" })), null);
  assert.equal(P.mountRefuses(ranged, weapon("r", "Rifle", { isRanged: true, weaponType: "assaultRifle", handsReq: 2 })), "twoHanded");
  assert.equal(P.mountRefuses(ranged, weapon("k", "Knife")), "notRanged");
  assert.equal(P.mountRefuses(ranged, { type: "cyberware", system: { isWeapon: true, isRanged: true } }), "notWeapon");
  assert.equal(P.mountRefuses(null, weapon("k", "Knife")), "notMount");
  const knee = piece("knee", "Knee Mounting", "itemUpgrade");
  assert.equal(P.takesVeryHeavy(piece("m", "Popup Melee Weapon (Cyberleg)", "cyberware", ["knee"]), () => knee), true);
  assert.equal(P.takesVeryHeavy(piece("m", "Popup Melee Weapon (Cyberleg)"), () => knee), false);
});

test("on a character: a weapon goes in a mount, stays concealed and carried, and comes out with the mount", async () => {
  const mount = piece("mount", "Popup Melee Weapon");
  const arm = { id: "arm", name: "Cyberarm", type: "cyberware", flags: {}, system: { installedItems: { list: ["mount"] } } };
  const knife = weapon("knife", "Knife", { weaponType: "lightMelee", equipped: "owned" });
  const saw = weapon("saw", "Chainsaw", { weaponType: "vHeavyMelee" });
  const gun = weapon("gun", "Pistol", { isRanged: true, weaponType: "heavyPistol" });
  const actor = actorWith(["arm"], arm, mount, knife, saw, gun);
  assert.deepEqual(P.candidates(mount, actor.list).map((c) => [c.weapon.name, c.reason]), [["Knife", null], ["Chainsaw", "veryHeavy"], ["Pistol", "notMelee"]]);
  // Installed: it asks which weapon, offering what fits.
  let offered = null;
  answer = (o) => { offered = o.buttons.map((b) => b.label); return "knife"; };
  const options = {};
  assert.deepEqual(fire("preUpdateItem", arm, { system: { installedItems: { list: ["mount"] } } }, options, "gm").filter((r) => r !== true), [], "the write goes through");
  options[`${MOD}PopupAdded`] = ["mount"]; // as if the mount had just gone in
  fire("updateItem", arm, { system: { installedItems: { list: ["mount"] } } }, options, "gm");
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(offered, ["Knife"]);
  assert.deepEqual([mount.flags[MOD].popup, knife.flags[MOD].popupOf, knife.flags[MOD].popupBase, knife.system.concealable.concealable, knife.system.equipped], ["knife", "mount", { concealable: false }, true, "carried"]);
  assert.equal(P.PopupMounts.of(knife), mount);
  assert.equal(P.PopupMounts.weapon(mount), knife);
  assert.deepEqual(P.PopupMounts.mounts(actor).map((m) => [m.mount.id, m.kind, m.limb, m.weapon?.id]), [["mount", "melee", "arm", "knife"]]);
  // It can't be left behind: Owned becomes Carried, and the write still goes through. In hand is fine.
  const drop = { system: { equipped: "owned" } };
  assert.deepEqual(fire("preUpdateItem", knife, drop, {}, "gm").filter((r) => r !== true), []);
  assert.equal(drop.system.equipped, "carried");
  const draw = { system: { equipped: "equipped" } };
  fire("preUpdateItem", knife, draw, {}, "gm");
  assert.equal(draw.system.equipped, "equipped");
  // What the entry doesn't take is refused with a notice; a GM can put it in anyway. One weapon per mount.
  notes.length = 0;
  assert.equal(await P.PopupMounts.link(mount, saw), false);
  assert.match(notes[0], /NEONHUB\.Popup\.Refused\.veryHeavy/);
  assert.equal(mount.flags[MOD].popup, "knife");
  assert.equal(await P.PopupMounts.link(mount, saw, { force: true }), true);
  assert.deepEqual([mount.flags[MOD].popup, saw.flags[MOD].popupOf, knife.flags[MOD].popupOf, knife.system.concealable.concealable], ["saw", "mount", undefined, false], "the knife is out, and as concealable as it was");
  // The mount comes out of the arm: the link goes.
  arm.system.installedItems.list = [];
  assert.equal(P.PopupMounts.of(saw), null, "not installed: not in a mount");
  const out = { [`${MOD}PopupRemoved`]: ["mount"] };
  fire("updateItem", arm, { system: { installedItems: { list: [] } } }, out, "gm");
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual([mount.flags[MOD].popup, saw.flags[MOD].popupOf, saw.system.concealable.concealable], [undefined, undefined, false]);
  // A weapon whose mount was deleted lets go too.
  gun.flags[MOD] = { popupOf: "gone", popupBase: { concealable: false } };
  gun.system.concealable.concealable = true;
  assert.equal(await P.PopupMounts.tidy(actor), 1);
  assert.deepEqual([gun.flags[MOD].popupOf, gun.system.concealable.concealable], [undefined, false]);
});
