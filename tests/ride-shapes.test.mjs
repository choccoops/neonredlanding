/** The rides carry Neon Vehicles' data and the older vehicle sheet's, saying the same; a new one opens on the sheet that's there. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { SHAPES, NEW, OLD, only } from "./helpers/shapes.mjs";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const dir = path.join(root, "packs/_source/rides-2070");
const rides = readdirSync(dir).map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8"))).filter((d) => d.flags?.[MOD]?.vehicle2070 || d.flags?.[MOD]?.acpa2070);
const hooks = {};
globalThis.Hooks = { on: (name, fn) => (hooks[name] ??= []).push(fn) };
const modules = new Map();
globalThis.game = { user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" } }, modules, actors: [], scenes: [], settings: { register() {} }, i18n: { localize: (k) => k, format: (k) => k } };
const { VehicleSource } = await import("../scripts/vehicle-source.js");
const { Items2070 } = await import("../scripts/items/items-2070.js");
const { RideEffects } = await import("../scripts/items/ride-effects.js");
const { gunSeat } = await import("../scripts/items/ride-mounts.js");

test("both kinds of data on every ride say the same", () => {
  assert.equal(rides.length, 197);
  const says = (d) => ({
    kind: VehicleSource.kind(d),
    seats: VehicleSource.seats(d).map((s) => [s.id, s.name, s.kind, s.places, s.drives, s.fires, s.movesToken, s.skills, s.glass, s.crew]),
    items: d.items.map((i) => [i._id, VehicleSource.isFitted(i, { vehicle: d }), VehicleSource.mountedSeat(i, { vehicle: d })]),
    gun: gunSeat(VehicleSource.seats(d))?.id
  });
  for (const d of rides) {
    assert.ok(d.flags[NEW].vehicle && d.flags[OLD].positions, d.name);
    const [ours, old] = SHAPES.map((shape) => says(only(shape, d)));
    assert.deepEqual(ours, old, d.name);
    assert.ok(ours.items.some(([, on, seat]) => on || seat) || !d.items.some((i) => i.type === "itemUpgrade" && i.flags?.[OLD]), d.name);
  }
});

test("the rides are what Neon Vehicles' own conversion makes of them", { skip: !existsSync(path.join(root, "../cpr-neon-vehicles/scripts/rules/legacy.js")) && "cpr-neon-vehicles isn't beside this module" }, () => {
  const run = spawnSync(process.execPath, [path.join(root, "tools/vehicle-flags.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /197 rides .* 0 to change, 8 without vehicle data, 0 warnings/);
});

function copy(doc) {
  const d = structuredClone(doc);
  const drop = (o, u) => {
    for (const [k, v] of Object.entries(u)) {
      if (k === "flags.core.sheetClass") o.flags.core.sheetClass = v;
      else if (k.startsWith("flags.-=")) delete o.flags[k.slice(8)];
    }
  };
  return Object.assign(d, { uuid: `Actor.${d._id}`, async update(u) { drop(d, u); }, async updateEmbeddedDocuments(t, list) { for (const u of list) drop(d.items.find((i) => i._id === u._id), u); } });
}

test("a new ride opens on the vehicle sheet whose module is on", async () => {
  const car = rides.find((d) => d.items.some((i) => i.flags?.[NEW]));
  const on = (...ids) => {
    modules.clear();
    for (const id of ids) modules.set(id, { active: true });
  };
  for (const ids of [[NEW], [NEW, OLD], []]) {
    on(...ids);
    const d = copy(car);
    assert.equal(await Items2070.settle(d), false, `${ids}: as it comes`);
    assert.ok(d.flags[NEW].vehicle);
  }
  on(OLD);
  const d = copy(car);
  assert.equal(await Items2070.settle(d), true);
  assert.equal(d.flags.core.sheetClass, `${OLD}.VehicleSheet`);
  assert.ok(!d.flags[NEW] && d.items.every((i) => !i.flags?.[NEW]), "a later conversion starts from the older sheet's data");
  assert.ok(d.flags[OLD].positions.length);
  on(NEW);
  assert.equal(await Items2070.settle(d), true);
  assert.equal(d.flags.core.sheetClass, `${NEW}.VehicleSheet`);
  assert.equal(await Items2070.settle(copy({ ...car, flags: { core: { sheetClass: `${OLD}.VehicleSheet` } } })), false, "someone else's vehicle is left alone");
  game.users.activeGM = { id: "other" };
  on(OLD);
  assert.equal(await Items2070.settle(copy(car)), false, "one client does it");
  game.users.activeGM = { id: "gm" };
  modules.clear();
});

test("mounting is seen in either kind of data, and so is an undone conversion", () => {
  Items2070.register();
  RideEffects.init();
  const queued = [];
  RideEffects.queue = (a, o) => queued.push(o?.was?.mounted ?? "seats");
  const car = { flags: { [MOD]: { vehicle2070: {} }, [NEW]: { vehicle: { seats: [] } } } };
  const up = { id: "u", type: "itemUpgrade", parent: car, flags: { [NEW]: { fitted: true } } };
  for (const fn of hooks.updateItem) fn(up, { flags: { [NEW]: { fitted: true } } });
  for (const fn of hooks.updateItem) fn(up, { system: {} });
  const old = { ...up, parent: { flags: { [MOD]: { vehicle2070: {} }, [OLD]: { positions: [] } } }, flags: { [OLD]: {} } };
  for (const fn of hooks.updateItem) fn(old, { flags: { [OLD]: { "-=mounted": null } } });
  for (const fn of hooks.updateActor) fn(car, { flags: { [`-=${NEW}`]: null } });
  for (const fn of hooks.updateActor) fn(car, { flags: { [NEW]: { vehicle: {} } } });
  assert.deepEqual(queued, [false, true, "seats"]);
});

test("Neon Vehicles refusing a layout is said, and doesn't stop the rest", async () => {
  const said = [];
  globalThis.ui = { notifications: { warn: (m) => said.push(m), info() {} } };
  const d = copy(only(NEW, rides.find((r) => r.name === "Thorton Colby C125")));
  d.documentName = "Actor";
  d.flags[MOD].vehicle2070.base = { sdp: 50, sp: 0, move: d.system.stats.move.value, seats: 1 };
  d.flags[MOD].vehicle2070.baseV = 2;
  d.createEmbeddedDocuments = async () => [];
  const views = VehicleSource.seats(d);
  modules.set(NEW, { active: true, api: { isVehicle: () => true, isManaged: () => true, seats: () => structuredClone(views), setSeats: async () => ({ ok: false, reason: "full", message: "There's no room." }) } });
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.ok(await RideEffects.sync(d));
  } finally {
    console.warn = warn;
    modules.clear();
  }
  assert.deepEqual(said, [`${d.name}: There's no room.`]);
});
