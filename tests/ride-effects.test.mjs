/** A 2070 vehicle's mounted upgrades set its SDP, SP, MOVE, seats and glass. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { SHAPES, NEW, OLD, fit, fitted, gunAt, only } from "./helpers/shapes.mjs";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const load = (pack) => readdirSync(path.join(root, "packs/_source", pack)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source", pack, f), "utf8")));
const rides = load("rides-2070").filter((d) => d.flags?.[MOD]?.vehicle2070);
const hooks = {};
globalThis.Hooks = { on: (name, fn) => (hooks[name] = fn) };
globalThis.game = { user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" }, find: () => null }, i18n: { localize: (k) => k, format: (k) => k }, actors: [], scenes: [] };
const R = await import("../scripts/items/ride-effects.js");
const { VehicleSource } = await import("../scripts/vehicle-source.js");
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

for (const shape of SHAPES) {
  test(`${shape}: a base kept before Turbocharged counted is brought up to date, and the vehicle's MOVE stays as it was`, async () => {
    const old = { sdp: 50, sp: 0, move: 70, seats: 2 };
    assert.deepEqual(R.baseAt(old, undefined, ["Improved Engine", "Turbocharged"]), { ...old, move: 60 });
    assert.deepEqual(R.baseAt({ ...old, sdp: 100 }, 1, ["Improved Engine", "Turbocharged", "Heavy Chassis"]), { ...old, sdp: 100, move: 68 }, "120 SDP with the chassis: +2");
    assert.equal(R.baseAt(old, undefined, ["Improved Engine"]), null, "nothing counted differently");
    assert.equal(R.baseAt(old, undefined, ["Turbocharged"]), null);
    assert.equal(R.baseAt(old, R.BASE_VERSION, ["Improved Engine", "Turbocharged"]), null, "already current");

    // A world's Sasquatch from before: its base has the doubled half of the engine's MOVE in it.
    const cab = vehicle(shape, rides.find((d) => d.name.includes("Sasquatch")));
    const printed = cab.system.stats.move.value;
    cab.flags[MOD].vehicle2070.base = R.baseFrom({ ...R.RideEffects.now(cab), move: printed + 10 }, R.mountedNames(cab.items));
    assert.equal(cab.flags[MOD].vehicle2070.base.move, printed - 10, "as it was kept");
    assert.equal(R.RideEffects.preview(cab).want.move, printed);
    game.actors = [cab];
    assert.equal(await R.RideEffects.ready(), 1, "seen again at ready, because of its Turbocharged engine");
    assert.deepEqual([cab.system.stats.move.value, cab.flags[MOD].vehicle2070.base.move, cab.flags[MOD].vehicle2070.baseV], [printed, printed - 20, R.BASE_VERSION]);
    assert.equal(await R.RideEffects.ready(), 0, "once");
    // One with an old base and no Turbocharged is left alone at ready; a Turbocharged mounted on it later counts.
    const stock = vehicle(shape, rides.find((d) => d.name === "Thorton Colby C125"));
    await R.RideEffects.sync(stock);
    delete stock.flags[MOD].vehicle2070.baseV;
    game.actors = [stock];
    assert.equal(await R.RideEffects.ready(), 0);
    const move = stock.system.stats.move.value;
    stock.items.push({ _id: "ie", id: "ie", name: "Improved Engine", type: "itemUpgrade", flags: fitted(shape) }, { _id: "tc", id: "tc", name: "Turbocharged", type: "itemUpgrade", flags: fitted(shape) });
    await R.RideEffects.sync(stock, { was: new Map([["ie", false], ["tc", false]]) });
    assert.equal(stock.system.stats.move.value, move + 2 * R.engineMove(stock.system.derivedStats.hp.max));
    assert.equal(stock.flags[MOD].vehicle2070.baseV, R.BASE_VERSION);
    game.actors = [];
  });
}

for (const shape of SHAPES) {
  test(`${shape}: every model in the pack comes out as printed with its listed upgrades on`, () => {
    let checked = 0;
    for (const d of rides.map((r) => only(shape, r))) {
      const names = R.mountedNames(d.items);
      const armor = R.armorOf(d.items);
      const pos = VehicleSource.seats(d);
      const now = { sdp: d.system.derivedStats.hp.max, sp: armor?.system.bodyLocation.sp ?? 0, move: d.system.stats.move.value, seats: pos.reduce((a, p) => a + p.places, 0) };
      const want = R.stats(R.baseFrom(now, names), names);
      assert.deepEqual([want.sdp, want.move, want.seats], [now.sdp, now.move, now.seats], d.name);
      // SP only differs where the model lists a chassis and the book printed no SP for it: the chassis' SP is right.
      if (want.sp !== now.sp) assert.ok(now.sp === 0 && names.some((n) => R.effectOf(n)?.armor), `${d.name}: SP ${now.sp} -> ${want.sp}`);
      assert.equal(R.seatsWith(pos, { seats: want.seats, glass: want.glass }).reduce((a, p) => a + p.places, 0), now.seats, `${d.name}: seats`);
      checked++;
    }
    assert.ok(checked > 180);
  });
}

test("seats and glass on the sheet", () => {
  const seat = (id, name, places, hp, max, crew = []) => ({ id, name, kind: "custom", places, drives: id === "d", fires: true, movesToken: id === "d", skills: ["Drive Land Vehicle"], glass: { fitted: max > 0, hp, max }, crew });
  const seats = [seat("d", "Driver's Seat", 1, 9, 15, ["x"]), seat("b", "Back Seat", 3, 15, 15)];
  const more = R.seatsWith(seats, { seats: 6, glass: 30 });
  assert.deepEqual(more.map((s) => [s.places, s.glass]), [[1, { fitted: true, hp: 24, max: 30 }], [5, { fitted: true, hp: 30, max: 30 }]], "the damage a window took stays");
  assert.deepEqual(more[0].crew, ["x"]);
  assert.deepEqual(R.seatsWith(seats, { seats: 4, glass: 0 }).map((s) => [s.glass.max, s.glass.fitted]), [[0, false], [0, false]]);
  const bike = R.seatsWith([seat("d", "Driver's Seat", 1, 0, 0)], { seats: 2, glass: null });
  assert.deepEqual(bike.map((s) => [s.id, s.name, s.kind, s.places, s.drives, s.fires, s.movesToken]), [["d", "Driver's Seat", "custom", 1, true, true, true], ["d-rear", "Passenger Seat", "passenger", 1, false, false, false]]);
  assert.equal(seats[1].places, 3, "the original isn't touched");
  assert.equal(seats[0].glass.max, 15);
});

/** A vehicle actor that takes updates the way Foundry's would. */
function vehicle(shape, src) {
  const d = only(shape, src);
  const actor = { name: d.name, uuid: `Actor.${d._id}`, system: d.system, flags: d.flags, updates: [] };
  const wrap = (i) => Object.assign(i, { id: i._id });
  actor.items = d.items.map(wrap);
  const set = (o, k, v) => { const keys = k.split("."); let t = o; for (const key of keys.slice(0, -1)) t = t[key] ??= {}; t[keys.at(-1)] = v; };
  actor.update = async (u) => { actor.updates.push(u); for (const [k, v] of Object.entries(u)) set(actor, k, v); };
  actor.updateEmbeddedDocuments = async (t, list) => { for (const u of list) { const it = actor.items.find((i) => i.id === u._id); for (const [k, v] of Object.entries(u)) if (k !== "_id") set(it, k, v); } };
  actor.createEmbeddedDocuments = async (t, list) => { for (const data of list) actor.items.push(wrap({ _id: `new${actor.items.length}`, ...structuredClone(data) })); };
  return actor;
}

for (const shape of SHAPES) {
  test(`${shape}: mounting and unmounting changes the vehicle; its armor carries the SP`, async () => {
    const cab = vehicle(shape, rides.find((d) => d.name.includes("Sasquatch")));
    const before = R.RideEffects.now(cab);
    assert.deepEqual(await R.RideEffects.sync(cab).then((w) => [w.sdp, w.sp, w.move]), [before.sdp, 13, before.move], "as printed, to begin with");
    assert.deepEqual(cab.flags[MOD].vehicle2070.base, { sdp: 50, sp: 0, move: 60, seats: 2 }, "what it is with nothing on it (its Improved Engine is Turbocharged: +20)");
    assert.equal(cab.flags[MOD].vehicle2070.baseV, R.BASE_VERSION);

    // The Armored Chassis comes off: no SP. Its armor item stays, at SP0.
    const chassis = cab.items.find((i) => i.name === "Armored Chassis");
    fit(shape, chassis, false);
    await R.RideEffects.sync(cab);
    const armor = R.armorOf(cab.items);
    assert.deepEqual([armor.system.bodyLocation.sp, armor.system.headLocation.sp, armor.name.endsWith("(SP0)")], [0, 0, true]);
    // Back on, with a Bulwark Armor and a Heavy Chassis added: SP15, +20 SDP (and the SDP it has goes up with it).
    fit(shape, chassis);
    cab.system.derivedStats.hp.value = 31;
    cab.items.push({ _id: "hc", id: "hc", name: "Heavy Chassis", type: "itemUpgrade", flags: fitted(shape) }, { _id: "ba", id: "ba", name: "Bulwark Armor", type: "itemUpgrade", flags: fitted(shape) });
    const want = await R.RideEffects.sync(cab);
    assert.deepEqual([want.sp, want.sdp], [15, 70]);
    assert.deepEqual([cab.system.derivedStats.hp.max, cab.system.derivedStats.hp.value], [70, 51]);
    assert.equal(R.armorOf(cab.items).system.bodyLocation.sp, 15);
    // The engine off: back to its own MOVE. One window pane fewer: Thin glass.
    fit(shape, cab.items.find((i) => i.name === "Improved Engine"), false);
    fit(shape, cab.items.find((i) => i.name === "Bulletproof Glass"), false);
    await R.RideEffects.sync(cab);
    assert.equal(cab.system.stats.move.value, 60, "Turbocharged does nothing without the engine");
    assert.ok(VehicleSource.seats(cab).every((s) => s.glass.max === 15 && s.glass.fitted));
    assert.deepEqual(R.RideEffects.preview(cab).want.sp, 15);

    // A vehicle with no armor of its own gains an Armored Chassis: an armor item is made for it.
    const stock = vehicle(shape, rides.find((d) => d.name === "Thorton Colby C125"));
    assert.equal(R.armorOf(stock.items), null);
    await R.RideEffects.sync(stock);
    assert.equal(R.armorOf(stock.items), null, "nothing mounted: nothing made");
    stock.items.push({ _id: "ac", id: "ac", name: "Armored Chassis", type: "itemUpgrade", flags: fitted(shape) });
    await R.RideEffects.sync(stock);
    const made = R.armorOf(stock.items);
    assert.deepEqual([made.system.bodyLocation.sp, made.system.equipped, made.flags[MOD].rideArmor], [13, "equipped", true]);

    // Not ours: an ACPA, a person.
    assert.equal(await R.RideEffects.sync({ flags: { [MOD]: { acpa2070: {} } }, items: [] }), null);
    assert.equal(R.RideEffects.preview({ flags: {}, items: [] }), null);
  });
}

for (const shape of SHAPES) {
  test(`${shape}: a vehicle first seen as an upgrade is being mounted still gets the right base`, async () => {
    const stock = vehicle(shape, rides.find((d) => d.name === "Thorton Colby C125"));
    // A Heavy Chassis was dropped on and mounted before the base was ever kept: the hook says it wasn't mounted a moment ago.
    stock.items.push({ _id: "hc", id: "hc", name: "Heavy Chassis", type: "itemUpgrade", flags: fitted(shape) });
    await R.RideEffects.sync(stock, { was: new Map([["hc", false]]) });
    assert.deepEqual([stock.flags[MOD].vehicle2070.base.sdp, stock.system.derivedStats.hp.max], [50, 70]);
    // And one deleted while mounted, on a vehicle never seen: its +20 comes off.
    const cab = vehicle(shape, rides.find((d) => d.name.includes("Thrax 388")));
    const sdp = cab.system.derivedStats.hp.max;
    cab.items = cab.items.filter((i) => i.name !== "Heavy Chassis");
    await R.RideEffects.sync(cab, { gone: ["Heavy Chassis"] });
    assert.equal(cab.system.derivedStats.hp.max, sdp - 20);
  });
}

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

for (const shape of SHAPES) {
  test(`${shape}: Titanic Hull by rooms, a Stalwart Shell on the armor, and a suit's cyberware`, async () => {
    assert.deepEqual([1, 4, 5, 8, 9, 12, 13, 50].map(R.titanicSdp), [100, 100, 180, 180, 250, 250, 380, 380]);
    const zep = { sdp: 120, sp: 0, move: 20, seats: 10, rooms: 50 };
    assert.equal(R.stats(zep, ["Titanic Hull"]).sdp, 500);
    assert.equal(R.stats({ ...zep, rooms: 0 }, ["Titanic Hull", "Housing Capacity", "Housing Capacity"]).sdp, 220, "no room count: by its Housing Capacity installs");
    assert.deepEqual(R.baseFrom({ sdp: 500, sp: 13, move: 20, seats: 216, rooms: 50 }, ["Titanic Hull", "Heavy Chassis", "Armored Chassis"]), { sdp: 100, sp: 0, move: 20, seats: 216, rooms: 50 });
    const queen = rides.find((d) => d.name === "Dayton Sky Queen");
    assert.equal(queen.flags[MOD].vehicle2070.rooms, 50);

    // Ablation, 1 less each time with a Stalwart Shell.
    assert.deepEqual([R.lessAblation(0, 1), R.lessAblation(2, 4), R.lessAblation(3, 3), R.lessAblation(3, 0)], [0, 3, 3, 0]);
    const cab = only(shape, rides.find((d) => d.name.includes("Sasquatch")));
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
    fit(shape, items.find((i) => i.name === "Stalwart Shell"), false);
    const plainChange = { system: { bodyLocation: { ablation: 3 } } };
    hooks.preUpdateItem(armor, plainChange);
    assert.equal(plainChange.system.bodyLocation.ablation, 3);

    // A suit: cyberware the sheet installs is installed for Cyberpunk RED.
    assert.equal(R.isSuit({ flags: { [MOD]: { acpa2070: {} } } }), true);
    assert.equal(R.isSuit({ flags: { core: { sheetClass: `${OLD}.VehicleSheet` } } }), true, "anything else on the older vehicle sheet, which doesn't say");
      assert.deepEqual(["suit", "land"].map((kind) => R.isSuit({ flags: { [NEW]: { vehicle: { kind, seats: [] } } } })), [true, false], "Neon Vehicles says");
    assert.equal(R.isSuit({ flags: cab.flags }), false, "a 2070 vehicle isn't");
    assert.equal(R.isSuit({ flags: {} }), false);
    // As in Cyberpunk RED: "installed" isn't stored on the item, it's read from the lists of what's installed where.
    const suit = { flags: { [MOD]: { acpa2070: {} }, ...(shape === OLD ? { [OLD]: { positions: [] } } : { [NEW]: { vehicle: { kind: "suit", seats: [] } } }) }, system: { installedItems: { list: ["frame"] } }, async update(u) { this.system.installedItems.list = u["system.installedItems.list"]; } };
    const arm = { id: "arm", type: "cyberware", parent: suit, flags: fitted(shape, "cyberware"), system: { get isInstalled() { return suit.system.installedItems.list.includes("arm"); } } };
    assert.equal(await R.RideEffects.syncChrome(arm), true);
    assert.equal(arm.system.isInstalled, true);
    assert.deepEqual(suit.system.installedItems.list, ["frame", "arm"], "on the suit's own list, beside what was there");
    assert.equal(await R.RideEffects.syncChrome(arm), false, "once");
    fit(shape, arm, false);
    await R.RideEffects.syncChrome(arm);
    assert.equal(arm.system.isInstalled, false);
    assert.deepEqual(suit.system.installedItems.list, ["frame"]);
    assert.equal(await R.RideEffects.syncChrome({ ...arm, parent: { flags: cab.flags } }), false, "not on a vehicle");
  });
}

test("an Onboard Machine Gun is a gun on the driver's seat with a first load; a world's copy gets one", async () => {
  const { missingOnboard } = await import("../scripts/items/ride-upgrades.js");
  const coyote = rides.find((d) => d.name.includes("Coyote"));
  const gun = coyote.items.find((i) => i.type === "weapon" && i.name === "Onboard Machine Gun");
  assert.deepEqual([gun.system.magazine.max, gun.system.fireModes.autoFire, gun.system.equipped, gun.flags[MOD].onboard], [30, 4, "equipped", true]);
  for (const shape of SHAPES) assert.deepEqual(gun.flags[shape], gunAt(shape, VehicleSource.seats(only(shape, coyote))[0].id)[shape], "the driver fires it");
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
