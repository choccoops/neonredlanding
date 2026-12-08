/** A 2070 vehicle's mounted upgrades set its SDP, SP, MOVE, seats and glass. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const VAS = "mmutons-cyberpunk-red-vas";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const load = (pack) => readdirSync(path.join(root, "packs/_source", pack)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source", pack, f), "utf8")));
const rides = load("rides-2070").filter((d) => d.flags?.[MOD]?.vehicle2070);
const hooks = {};
globalThis.Hooks = { on: (name, fn) => (hooks[name] = fn) };
globalThis.game = { user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" }, find: () => null }, i18n: { localize: (k) => k, format: (k) => k }, actors: [], scenes: [] };
const R = await import("../scripts/items/ride-effects.js");
const { staleText } = await import("../scripts/items/ride-upgrades.js");
R.RideEffects.init();

test("what the upgrades add up to", () => {
  assert.deepEqual(R.effectOf("Heavy Chassis"), { sdp: 20 });
  assert.deepEqual(R.effectOf("Bulwark Armor (+2 SP)"), R.effectOf("Bulwark Armor"), "a note in brackets is the same upgrade");
  assert.equal(R.effectOf("Communications Center"), null);
  assert.deepEqual(R.effectOf("Bulletproof Glass (Bicycle)"), { trikeGlass: 1 });
  const base = { sdp: 50, sp: 0, move: 20, seats: 4 };
  assert.deepEqual(R.stats(base, []), { sdp: 50, sp: 0, move: 20, seats: 4, glass: 0 });
  assert.deepEqual(R.stats(base, ["Heavy Chassis", "Armored Chassis", "Bulletproof Glass", "Seating Upgrade"]), { sdp: 70, sp: 13, move: 20, seats: 6, glass: 15 });
  assert.equal(R.stats(base, ["Bulletproof Glass", "Bulletproof Glass"]).glass, 30, "a second install: Thick");
  assert.equal(R.stats(base, ["Bulletproof Glass (Bicycle)"]).glass, 7);
  // Armor: the higher chassis counts, and Bulwark adds to it.
  assert.equal(R.stats(base, ["Light Armored Chassis", "Armored Chassis"]).sp, 13);
  assert.equal(R.stats(base, ["Light Armored Chassis", "Bulwark Armor"]).sp, 12);
  assert.equal(R.stats({ ...base, sp: 15 }, ["Armored Chassis"]).sp, 15, "its own SP when that's more");
  // An Improved Engine goes by the vehicle's full SDP; each Bulwark past the first costs 5 MOVE, never under 8.
  assert.equal(R.stats(base, ["Improved Engine"]).move, 30);
  assert.equal(R.stats(base, ["Improved Engine", "Heavy Chassis"]).move, 25, "70 SDP: +5");
  assert.equal(R.stats({ ...base, sdp: 120 }, ["Improved Engine", "Improved Engine"]).move, 22, "doesn't stack");
  assert.equal(R.stats(base, ["Armored Chassis", "Bulwark Armor", "Bulwark Armor"]).move, 15);
  assert.equal(R.stats({ ...base, move: 10 }, ["Bulwark Armor", "Bulwark Armor", "Bulwark Armor"]).move, 8);
  // Turbocharged doubles the Improved Engine's bonus, and is nothing without one.
  assert.deepEqual(R.effectOf("Turbocharged"), { turbo: 1 });
  assert.equal(R.stats(base, ["Improved Engine", "Turbocharged"]).move, 40);
  assert.equal(R.stats(base, ["Improved Engine", "Turbocharged", "Heavy Chassis"]).move, 30, "70 SDP: +5, doubled");
  assert.equal(R.stats({ ...base, sdp: 120 }, ["Turbocharged", "Improved Engine"]).move, 24);
  assert.equal(R.stats(base, ["Turbocharged"]).move, 20);
  assert.equal(R.baseFrom({ sdp: 50, sp: 0, move: 40, seats: 4 }, ["Improved Engine", "Turbocharged"]).move, 20);
});

test("a base kept before Turbocharged counted is brought up to date, and the vehicle's MOVE stays as it was", async () => {
  const old = { sdp: 50, sp: 0, move: 70, seats: 2 };
  assert.deepEqual(R.baseAt(old, undefined, ["Improved Engine", "Turbocharged"]), { ...old, move: 60 });
  assert.deepEqual(R.baseAt({ ...old, sdp: 100 }, 1, ["Improved Engine", "Turbocharged", "Heavy Chassis"]), { ...old, sdp: 100, move: 68 }, "120 SDP with the chassis: +2");
  assert.equal(R.baseAt(old, undefined, ["Improved Engine"]), null, "nothing counted differently");
  assert.equal(R.baseAt(old, undefined, ["Turbocharged"]), null);
  assert.equal(R.baseAt(old, R.BASE_VERSION, ["Improved Engine", "Turbocharged"]), null, "already current");

  // A world's Sasquatch from before: its base has the doubled half of the engine's MOVE in it.
  const cab = vehicle(rides.find((d) => d.name.includes("Sasquatch")));
  const printed = cab.system.stats.move.value;
  cab.flags[MOD].vehicle2070.base = R.baseFrom({ ...R.RideEffects.now(cab), move: printed + 10 }, R.mountedNames(cab.items));
  assert.equal(cab.flags[MOD].vehicle2070.base.move, printed - 10, "as it was kept");
  assert.equal(R.RideEffects.preview(cab).want.move, printed);
  game.actors = [cab];
  assert.equal(await R.RideEffects.ready(), 1, "seen again at ready, because of its Turbocharged engine");
  assert.deepEqual([cab.system.stats.move.value, cab.flags[MOD].vehicle2070.base.move, cab.flags[MOD].vehicle2070.baseV], [printed, printed - 20, R.BASE_VERSION]);
  assert.equal(await R.RideEffects.ready(), 0, "once");
  // One with an old base and no Turbocharged is left alone at ready; a Turbocharged mounted on it later counts.
  const stock = vehicle(rides.find((d) => d.name === "Thorton Colby C125"));
  await R.RideEffects.sync(stock);
  delete stock.flags[MOD].vehicle2070.baseV;
  game.actors = [stock];
  assert.equal(await R.RideEffects.ready(), 0);
  const move = stock.system.stats.move.value;
  stock.items.push({ _id: "ie", id: "ie", name: "Improved Engine", type: "itemUpgrade", flags: { [VAS]: { mounted: true } } }, { _id: "tc", id: "tc", name: "Turbocharged", type: "itemUpgrade", flags: { [VAS]: { mounted: true } } });
  await R.RideEffects.sync(stock, { was: new Map([["ie", false], ["tc", false]]) });
  assert.equal(stock.system.stats.move.value, move + 2 * R.engineMove(stock.system.derivedStats.hp.max));
  assert.equal(stock.flags[MOD].vehicle2070.baseV, R.BASE_VERSION);
  game.actors = [];
});

test("every model in the pack comes out as printed with its listed upgrades on", () => {
  let checked = 0;
  for (const d of rides) {
    const names = R.mountedNames(d.items);
    const armor = R.armorOf(d.items);
    const pos = d.flags[VAS].positions;
    const now = { sdp: d.system.derivedStats.hp.max, sp: armor?.system.bodyLocation.sp ?? 0, move: d.system.stats.move.value, seats: pos.reduce((a, p) => a + p.maxOccupants, 0) };
    const want = R.stats(R.baseFrom(now, names), names);
    assert.deepEqual([want.sdp, want.move, want.seats], [now.sdp, now.move, now.seats], d.name);
    // SP only differs where the model lists a chassis and the book printed no SP for it: the chassis' SP is right.
    if (want.sp !== now.sp) assert.ok(now.sp === 0 && names.some((n) => R.effectOf(n)?.armor), `${d.name}: SP ${now.sp} -> ${want.sp}`);
    assert.equal(R.seatsWith(pos, { seats: want.seats, glass: want.glass }).reduce((a, p) => a + p.maxOccupants, 0), now.seats, `${d.name}: seats`);
    checked++;
  }
  assert.ok(checked > 180);
});

test("seats and glass on the sheet", () => {
  const pos = [{ id: "d", name: "Driver's Seat", maxOccupants: 1, glassHpMax: 15, glassHp: 9, occupants: ["x"] }, { id: "b", name: "Back Seat", maxOccupants: 3, glassHpMax: 15, glassHp: 15, occupants: [] }];
  const more = R.seatsWith(pos, { seats: 6, glass: 30 });
  assert.deepEqual(more.map((p) => [p.maxOccupants, p.glassHpMax, p.glassHp, p.bulletproofGlass]), [[1, 30, 24, true], [5, 30, 30, true]], "the damage a window took stays");
  assert.deepEqual(more[0].occupants, ["x"]);
  assert.deepEqual(R.seatsWith(pos, { seats: 4, glass: 0 }).map((p) => [p.glassHpMax, p.bulletproofGlass]), [[0, false], [0, false]]);
  const bike = R.seatsWith([{ id: "d", name: "Driver's Seat", maxOccupants: 1, occupants: [] }], { seats: 2, glass: null });
  assert.deepEqual(bike.map((p) => [p.name, p.maxOccupants]), [["Driver's Seat", 1], ["Passenger Seat", 1]]);
  assert.equal(pos[1].maxOccupants, 3, "the original isn't touched");
});

/** A vehicle actor that takes updates the way Foundry's would. */
function vehicle(src) {
  const d = structuredClone(src);
  const actor = { name: d.name, uuid: `Actor.${d._id}`, system: d.system, flags: d.flags, updates: [] };
  const wrap = (i) => Object.assign(i, { id: i._id });
  actor.items = d.items.map(wrap);
  const set = (o, k, v) => { const keys = k.split("."); let t = o; for (const key of keys.slice(0, -1)) t = t[key] ??= {}; t[keys.at(-1)] = v; };
  actor.update = async (u) => { actor.updates.push(u); for (const [k, v] of Object.entries(u)) set(actor, k, v); };
  actor.updateEmbeddedDocuments = async (t, list) => { for (const u of list) { const it = actor.items.find((i) => i.id === u._id); for (const [k, v] of Object.entries(u)) if (k !== "_id") set(it, k, v); } };
  actor.createEmbeddedDocuments = async (t, list) => { for (const data of list) actor.items.push(wrap({ _id: `new${actor.items.length}`, ...structuredClone(data) })); };
  return actor;
}

test("mounting and unmounting changes the vehicle; its armor carries the SP", async () => {
  const cab = vehicle(rides.find((d) => d.name.includes("Sasquatch")));
  const before = R.RideEffects.now(cab);
  assert.deepEqual(await R.RideEffects.sync(cab).then((w) => [w.sdp, w.sp, w.move]), [before.sdp, 13, before.move], "as printed, to begin with");
  assert.deepEqual(cab.flags[MOD].vehicle2070.base, { sdp: 50, sp: 0, move: 60, seats: 2 }, "what it is with nothing on it (its Improved Engine is Turbocharged: +20)");
  assert.equal(cab.flags[MOD].vehicle2070.baseV, R.BASE_VERSION);

  // The Armored Chassis comes off: no SP. Its armor item stays, at SP0.
  const chassis = cab.items.find((i) => i.name === "Armored Chassis");
  delete chassis.flags[VAS].mounted;
  await R.RideEffects.sync(cab);
  const armor = R.armorOf(cab.items);
  assert.deepEqual([armor.system.bodyLocation.sp, armor.system.headLocation.sp, armor.name.endsWith("(SP0)")], [0, 0, true]);
  // Back on, with a Bulwark Armor and a Heavy Chassis added: SP15, +20 SDP (and the SDP it has goes up with it).
  chassis.flags[VAS].mounted = true;
  cab.system.derivedStats.hp.value = 31;
  cab.items.push({ _id: "hc", id: "hc", name: "Heavy Chassis", type: "itemUpgrade", flags: { [VAS]: { mounted: true } } }, { _id: "ba", id: "ba", name: "Bulwark Armor", type: "itemUpgrade", flags: { [VAS]: { mounted: true } } });
  const want = await R.RideEffects.sync(cab);
  assert.deepEqual([want.sp, want.sdp], [15, 70]);
  assert.deepEqual([cab.system.derivedStats.hp.max, cab.system.derivedStats.hp.value], [70, 51]);
  assert.equal(R.armorOf(cab.items).system.bodyLocation.sp, 15);
  // The engine off: back to its own MOVE. One window pane fewer: Thin glass.
  delete cab.items.find((i) => i.name === "Improved Engine").flags[VAS].mounted;
  delete cab.items.find((i) => i.name === "Bulletproof Glass").flags[VAS].mounted;
  await R.RideEffects.sync(cab);
  assert.equal(cab.system.stats.move.value, 60, "Turbocharged does nothing without the engine");
  assert.ok(cab.flags[VAS].positions.every((p) => p.glassHpMax === 15));
  assert.deepEqual(R.RideEffects.preview(cab).want.sp, 15);

  // A vehicle with no armor of its own gains an Armored Chassis: an armor item is made for it.
  const stock = vehicle(rides.find((d) => d.name === "Thorton Colby C125"));
  assert.equal(R.armorOf(stock.items), null);
  await R.RideEffects.sync(stock);
  assert.equal(R.armorOf(stock.items), null, "nothing mounted: nothing made");
  stock.items.push({ _id: "ac", id: "ac", name: "Armored Chassis", type: "itemUpgrade", flags: { [VAS]: { mounted: true } } });
  await R.RideEffects.sync(stock);
  const made = R.armorOf(stock.items);
  assert.deepEqual([made.system.bodyLocation.sp, made.system.equipped, made.flags[MOD].rideArmor], [13, "equipped", true]);

  // Not ours: an ACPA, a person.
  assert.equal(await R.RideEffects.sync({ flags: { [MOD]: { acpa2070: {} } }, items: [] }), null);
  assert.equal(R.RideEffects.preview({ flags: {}, items: [] }), null);
});

test("a vehicle first seen as an upgrade is being mounted still gets the right base", async () => {
  const stock = vehicle(rides.find((d) => d.name === "Thorton Colby C125"));
  // A Heavy Chassis was dropped on and mounted before the base was ever kept: the hook says it wasn't mounted a moment ago.
  stock.items.push({ _id: "hc", id: "hc", name: "Heavy Chassis", type: "itemUpgrade", flags: { [VAS]: { mounted: true } } });
  await R.RideEffects.sync(stock, { was: new Map([["hc", false]]) });
  assert.deepEqual([stock.flags[MOD].vehicle2070.base.sdp, stock.system.derivedStats.hp.max], [50, 70]);
  // And one deleted while mounted, on a vehicle never seen: its +20 comes off.
  const cab = vehicle(rides.find((d) => d.name.includes("Thrax 388")));
  const sdp = cab.system.derivedStats.hp.max;
  cab.items = cab.items.filter((i) => i.name !== "Heavy Chassis");
  await R.RideEffects.sync(cab, { gone: ["Heavy Chassis"] });
  assert.equal(cab.system.derivedStats.hp.max, sdp - 20);
});

test("Bulletproof Glass is the general upgrade, and a world's copy with the trike's text is corrected", () => {
  const items = load("items-2070");
  const glass = items.find((d) => d.name === "Bulletproof Glass");
  assert.match(glass.system.description.value, /Thin bulletproof glass \(15 HP\)/);
  assert.doesNotMatch(glass.system.description.value, /trike/i);
  assert.match(items.find((d) => d.name === "Bulletproof Glass (Bicycle)").system.description.value, /trike/i);
  for (const d of rides) for (const i of d.items.filter((x) => x.name === "Bulletproof Glass")) assert.doesNotMatch(i.system.description.value, /trike/i, d.name);
  const model = rides.find((d) => d.name.includes("Sasquatch")).items;
  const have = [{ _id: "a", name: "Bulletproof Glass", type: "itemUpgrade", system: { description: { value: "<p>The trike's windows become Thin Cover with 7 HP.</p>" } } }, { _id: "b", name: "NOS", type: "itemUpgrade", system: model.find((i) => i.name === "NOS").system }, { _id: "c", name: "My Own Mod", type: "itemUpgrade", system: { description: { value: "x" } } }];
  const fix = staleText(have, model);
  assert.deepEqual(fix.map((f) => f._id), ["a"], "only the one that's wrong; your own mods are left alone");
  assert.match(fix[0]["system.description.value"], /15 HP/);
});

test("Titanic Hull by rooms, a Stalwart Shell on the armor, and a suit's cyberware", async () => {
  assert.deepEqual([1, 4, 5, 8, 9, 12, 13, 50].map(R.titanicSdp), [100, 100, 180, 180, 250, 250, 380, 380]);
  const zep = { sdp: 120, sp: 0, move: 20, seats: 10, rooms: 50 };
  assert.equal(R.stats(zep, ["Titanic Hull"]).sdp, 500);
  assert.equal(R.stats({ ...zep, rooms: 0 }, ["Titanic Hull", "Housing Capacity", "Housing Capacity"]).sdp, 220, "no room count: by its Housing Capacity installs");
  assert.deepEqual(R.baseFrom({ sdp: 500, sp: 13, move: 20, seats: 216, rooms: 50 }, ["Titanic Hull", "Heavy Chassis", "Armored Chassis"]), { sdp: 100, sp: 0, move: 20, seats: 216, rooms: 50 });
  const queen = rides.find((d) => d.name === "Dayton Sky Queen");
  assert.equal(queen.flags[MOD].vehicle2070.rooms, 50);

  // Ablation, 1 less each time with a Stalwart Shell.
  assert.deepEqual([R.lessAblation(0, 1), R.lessAblation(2, 4), R.lessAblation(3, 3), R.lessAblation(3, 0)], [0, 3, 3, 0]);
  const cab = rides.find((d) => d.name.includes("Sasquatch"));
  const items = cab.items.map((i) => Object.assign(structuredClone(i), { id: i._id }));
  const actor = { flags: cab.flags, items };
  const armor = items.find((i) => i.type === "armor");
  armor.parent = actor;
  armor.system.bodyLocation.ablation = 2;
  const changes = { system: { bodyLocation: { ablation: 3 }, headLocation: { ablation: 1 } } };
  assert.equal(hooks.preUpdateItem(armor, changes), true, "the write goes on");
  assert.deepEqual([changes.system.bodyLocation.ablation, changes.system.headLocation.ablation], [2, 0], "1 less each");
  // Cyberpunk RED's own ablation (_ablateArmor) changes item.system before it sends the update: what the armor had
  // before is what's stored, and the update may come flat.
  armor._source = { system: { bodyLocation: { ablation: 2 }, headLocation: { ablation: 0 } } };
  armor.system.bodyLocation.ablation = 4;
  armor.system.headLocation.ablation = 1;
  const cpr = { system: { bodyLocation: { sp: 13, ablation: 4 }, headLocation: { sp: 13, ablation: 1 } } };
  assert.equal(R.RideEffects.ablate(armor, cpr), true);
  assert.deepEqual([cpr.system.bodyLocation.ablation, cpr.system.headLocation.ablation], [3, 0], "2 more is 1 more; the first point is soaked");
  const flat = { "system.bodyLocation.ablation": 4 };
  hooks.preUpdateItem(armor, flat);
  assert.deepEqual(flat, { "system.bodyLocation.ablation": 3 });
  const undo = { system: { bodyLocation: { ablation: 1 } } };
  assert.equal(R.RideEffects.ablate(armor, undo), false, "an ablation taken back goes back in full");
  assert.equal(undo.system.bodyLocation.ablation, 1);
  assert.equal(R.RideEffects.ablate(armor, { name: "x" }), false);
  armor.system.bodyLocation.ablation = 2;
  armor.system.headLocation.ablation = 0;
  // Without the Shell mounted, or on any other armor, nothing changes.
  delete items.find((i) => i.name === "Stalwart Shell").flags[VAS].mounted;
  const plainChange = { system: { bodyLocation: { ablation: 3 } } };
  hooks.preUpdateItem(armor, plainChange);
  assert.equal(plainChange.system.bodyLocation.ablation, 3);

  // A suit: cyberware the sheet installs is installed for Cyberpunk RED.
  assert.equal(R.isSuit({ flags: { [MOD]: { acpa2070: {} } } }), true);
  assert.equal(R.isSuit({ flags: { core: { sheetClass: `${VAS}.VehicleSheet` } } }), true, "anything else on the vehicle sheet");
  assert.equal(R.isSuit({ flags: cab.flags }), false, "a 2070 vehicle isn't");
  assert.equal(R.isSuit({ flags: {} }), false);
  // As in Cyberpunk RED: "installed" isn't stored on the item, it's read from the lists of what's installed where.
  const suit = { flags: { [MOD]: { acpa2070: {} } }, system: { installedItems: { list: ["frame"] } }, async update(u) { this.system.installedItems.list = u["system.installedItems.list"]; } };
  const arm = { id: "arm", type: "cyberware", parent: suit, flags: { [VAS]: { installed: true } }, system: { get isInstalled() { return suit.system.installedItems.list.includes("arm"); } } };
  assert.equal(await R.RideEffects.syncChrome(arm), true);
  assert.equal(arm.system.isInstalled, true);
  assert.deepEqual(suit.system.installedItems.list, ["frame", "arm"], "on the suit's own list, beside what was there");
  assert.equal(await R.RideEffects.syncChrome(arm), false, "once");
  delete arm.flags[VAS].installed;
  await R.RideEffects.syncChrome(arm);
  assert.equal(arm.system.isInstalled, false);
  assert.deepEqual(suit.system.installedItems.list, ["frame"]);
  assert.equal(await R.RideEffects.syncChrome({ ...arm, parent: { flags: cab.flags } }), false, "not on a vehicle");
});

test("an Onboard Machine Gun is a gun on the driver's seat with a first load; a world's copy gets one", async () => {
  const { missingOnboard } = await import("../scripts/items/ride-upgrades.js");
  const coyote = rides.find((d) => d.name.includes("Coyote"));
  const gun = coyote.items.find((i) => i.type === "weapon" && i.name === "Onboard Machine Gun");
  assert.deepEqual([gun.system.magazine.max, gun.system.fireModes.autoFire, gun.system.equipped, gun.flags[MOD].onboard], [30, 4, "equipped", true]);
  assert.equal(gun.flags[VAS].mountedPosition, coyote.flags[VAS].positions[0].id, "the driver fires it");
  assert.equal(coyote.items.find((i) => i.type === "ammo").system.amount, 30);
  for (const d of rides) {
    const mg = d.items.filter((i) => i.type === "itemUpgrade" && i.name === "Onboard Machine Gun").length;
    assert.equal(d.items.filter((i) => i.type === "weapon" && i.name === "Onboard Machine Gun").length, mg, `${d.name}: a gun for each install`);
    assert.equal(new Set(d.items.map((i) => i._id)).size, d.items.length, `${d.name}: item ids`);
  }
  const have = coyote.items.filter((i) => !i.flags?.[MOD]?.onboard).map((i) => ({ name: i.name, type: i.type }));
  assert.deepEqual(missingOnboard(have, coyote.items).map((i) => [i.type, i.name]), [["weapon", "Onboard Machine Gun"], ["ammo", "Basic Ammunition (Rifle)"]]);
  assert.deepEqual(missingOnboard(coyote.items, coyote.items), [], "nothing twice");
  assert.deepEqual(missingOnboard([...have, { name: "Basic Ammunition (Rifle)", type: "ammo" }], coyote.items).map((i) => i.type), ["weapon"], "ammo they already have isn't doubled");
});
