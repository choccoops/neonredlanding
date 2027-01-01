/** Onboard guns come loaded; an empty Vehicle Heavy Weapon Mount asks the GM for a weapon. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { SHAPES, fitted, gunAt, only } from "./helpers/shapes.mjs";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const load = (pack) => readdirSync(path.join(root, "packs/_source", pack)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source", pack, f), "utf8")));
const rides = load("rides-2070").filter((d) => d.flags?.[MOD]?.vehicle2070);
const items = load("items-2070");
const hooks = {};
const notes = [];
globalThis.Hooks = { on: (name, fn) => (hooks[name] = fn) };
const modules = new Map();
globalThis.ui = { notifications: { info: (m) => notes.push(m), warn: (m) => notes.push(m) } };
globalThis.game = { user: { id: "gm", isGM: true }, users: { activeGM: { id: "gm" } }, i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` }, packs: new Map(), actors: [], scenes: [], modules };
const M = await import("../scripts/items/ride-mounts.js");
const { VehicleSource } = await import("../scripts/vehicle-source.js");
const { loadsFor, NO_ASK } = await import("../scripts/items/ride-upgrades.js");
M.RideMounts.init();

test("in the pack, onboard guns come loaded: a machine gun with rifle rounds, a Rocket Pod with Armor-Piercing rockets", () => {
  let pods = 0;
  for (const d of rides) {
    for (const gun of d.items.filter((i) => i.type === "weapon" && i.flags?.[MOD]?.onboard)) {
      const [ammoId] = gun.system.installedItems.list;
      const ammo = d.items.find((i) => i._id === ammoId);
      assert.ok(ammo && ammo.type === "ammo", `${d.name}: ${gun.name} has its ammo installed`);
      assert.ok(gun.system.ammoVariety.includes(ammo.system.variety), `${d.name}: ${gun.name} takes it`);
      assert.equal(gun.system.magazine.value, gun.system.magazine.max, `${d.name}: ${gun.name} is full`);
      if (gun.name === "Onboard Rocket Pod") {
        pods++;
        assert.deepEqual([gun.system.magazine.max, ammo.name], [3, "Armor-Piercing Ammunition (Rocket)"]);
      } else assert.ok(ammo.system.amount >= 30, `${d.name}: a spare load aboard`);
    }
  }
  assert.ok(pods >= 5);
});

test("a world's empty onboard gun is loaded from the rounds aboard", () => {
  const gun = (id, extra = {}) => ({ _id: id, type: "weapon", name: "Onboard Machine Gun", flags: { [MOD]: { onboard: true } }, system: { ammoVariety: ["rifle"], magazine: { value: 0, max: 30 }, installedItems: { list: [] }, ...extra } });
  const rounds = { _id: "a1", type: "ammo", name: "Basic Ammunition (Rifle)", flags: { [MOD]: { onboard: true } }, system: { variety: "rifle", amount: 30 } };
  assert.deepEqual(loadsFor([gun("g1"), rounds]), [{ _id: "g1", "system.magazine.value": 30, "system.installedItems.list": ["a1"] }]);
  assert.deepEqual(loadsFor([gun("g1", { magazine: { value: 12, max: 30 } }), rounds]), [], "one with rounds in it is left alone");
  assert.deepEqual(loadsFor([gun("g1", { installedItems: { list: ["a1"] } }), rounds]), [], "one already loaded from them too");
  assert.deepEqual(loadsFor([gun("g1"), { ...rounds, system: { variety: "rocket" } }]), [], "the wrong rounds");
  assert.deepEqual(loadsFor([{ ...gun("g1"), flags: {} }, rounds]), [], "a gun that isn't an upgrade's own");
  assert.deepEqual(loadsFor([gun("g1", { installedItems: { list: ["scope"] } }), rounds])[0]["system.installedItems.list"], ["scope", "a1"], "its attachments stay");
});

for (const shape of SHAPES) {
  test(`${shape}: which mounts are empty, the seat a mounted gun is fired from, and what's on offer`, () => {
    const up = (name, mounted = true) => ({ type: "itemUpgrade", name, flags: mounted ? fitted(shape) : {} });
    const gun = (flags) => ({ type: "weapon", name: "Gun", flags });
    assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount"), up("Vehicle Heavy Weapon Mount")]), 2);
    assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount"), up("Vehicle Heavy Weapon Mount"), gun({ [MOD]: { mount: true } })]), 1);
    assert.equal(M.emptyMounts([up("Vehicle Heavy Weapons Mount"), gun(gunAt(shape, "s1"))]), 0, "a gun someone mounted by hand counts");
    assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount"), gun({ ...gunAt(shape, "s0"), [MOD]: { onboard: true } })]), 1, "an Onboard Machine Gun isn't on the mount");
    assert.equal(M.emptyMounts([up("Dual Weapon Mount")]), 2);
    assert.equal(M.emptyMounts([up("Vehicle Heavy Weapon Mount", false), up("NOS")]), 0, "a mount in the cargo, not fitted");
    const seats = [{ id: "d", kind: "driver", drives: true, fires: true }, { id: "p", kind: "passenger" }, { id: "b", kind: "passenger" }];
    assert.equal(M.gunSeat([...seats, { id: "g", kind: "gunner", fires: true }]).id, "g");
    assert.equal(M.gunSeat(seats).id, "d", "no gunner, and no passenger fires: the driver's");
    assert.equal(M.gunSeat([{ id: "d", fires: false }, ...seats.slice(1)]).id, "b", "nobody fires: a passenger's");
    assert.equal(M.gunSeat([seats[0], { id: "c", kind: "copilot", fires: true }, seats[2]]).id, "c");
    assert.equal(M.gunSeat([seats[0]]).id, "d");
    assert.equal(M.gunSeat([]), null);
    // A Dual Weapon Mount is the second of two, listed beside both or beside one.
    const [one, dual] = [up("Vehicle Heavy Weapon Mount"), up("Dual Weapon Mount")];
    assert.deepEqual([M.mountCount([one, dual]), M.mountCount([one, one, dual])], [2, 2]);
    assert.equal(M.mountCount([up("Combat Sidecar")]), 0, "a sidecar's mount comes empty: its gun is bought");
  });
}

test("the weapons a mount can come with: what their cards say, and what the model is listed with", () => {
  const gun = (name, text, system = {}) => ({ _id: name, name, type: "weapon", system: { isRanged: true, handsReq: 2, description: { value: `<p>${text}</p>` }, ...system } });
  const fixture = [
    gun("Rocket Launcher", "Explosive.", { weaponSkill: "Heavy Weapons" }),
    { ...gun("Named Cannon", "One of a kind.", { weaponSkill: "Heavy Weapons" }), flags: { "cpr-neon-hub": { source2070: { chapter: "Iconics" } } } },
    gun("Assault Rifle", "Autofire.", { weaponSkill: "Shoulder Arms" }),
    gun("Two-Handed Sniper", "BODY 10+ unless mounted."),
    gun("Kolac", "A Nomad can take one when they first install a <strong>Vehicle Heavy Weapon Mount</strong>."),
    gun("Mini-Swarm Launcher", "BODY 17+ unless mounted. A Nomad can take one when they first install a Vehicle Heavy Weapon Mount."),
    gun("Twin-Linked Autocannons", "Vehicle mount only.", { handsReq: 1 }),
    gun("Belt-fed", "Fits a Vehicle Heavy Weapon Mount."),
    gun("Militech Mk. 31 HMG", "A Nomad may take it with their first Vehicle Heavy Weapon Mount."),
    gun("Axe", "Vehicle mount only.", { isRanged: false }),
    { ...gun("Scope", "Fits a Vehicle Heavy Weapon Mount."), type: "itemUpgrade" }
  ];
  const list = (...model) => M.choices(fixture, model).map((e) => `${e.group}: ${e.name}`);
  assert.deepEqual(list(), ["first: Militech Mk. 31 HMG", "first: Kolac", "first: Mini-Swarm Launcher", "mount: Belt-fed", "mount: Twin-Linked Autocannons", "heavy: Rocket Launcher"],
    "every Heavy Weapons gun comes free with a mount, bar the Iconics; other guns don't");
  assert.deepEqual(list("Two-Handed Sniper", "Twin-Linked Autocannons").slice(0, 2), ["model: Twin-Linked Autocannons", "model: Two-Handed Sniper"], "a model's own gun, whatever its card says");
  const real = M.choices(items).map((e) => `${e.group}: ${e.name}`);
  const heavy = real.filter((n) => n.startsWith("heavy: "));
  assert.equal(heavy.length, 32, "the other Heavy Weapons guns in the Item Compendium");
  for (const n of ["Rocket Launcher", "Grenade Launcher", "Nokota Condor", "Militech Basilisk-Stinger Launcher", "United Armaments Modern Assault Weapon (MAW)"]) assert.ok(heavy.includes(`heavy: ${n}`), n);
  for (const n of ["Sparky", "Overwatch (Panam’s Rifle)"]) assert.ok(!real.some((r) => r.endsWith(`: ${n}`)), `${n} is an Iconic`);
  assert.deepEqual(real.filter((n) => !n.startsWith("heavy: ")), [
    "first: Militech M-156E Laramie", "first: Militech Mk. 31 HMG", "first: Rhinemetall EMG-70 Railgun",
    "first: Constitutional Arms M2067 Defender", "first: Midnight Arms MA70 HB", "first: Militech Mk. 29 LMG", "first: MINI-SWARM LAUNCHER", "first: Rostović Kolac",
    "mount: MIL-40L 20MM RECOILLESS AUTOCANNON", "mount: MILITECH VMAT MULTI-LAUNCHER", "mount: Techtronika BMG-570", "mount: TWIN-LINKED AUTOCANNONS"
  ]);
});

test("the one free weapon of each mount: not again once it's been taken off", () => {
  const mount = (flags = {}) => ({ type: "itemUpgrade", name: "Vehicle Heavy Weapon Mount", flags: { ...fitted(SHAPES[0]), [MOD]: flags } });
  const came = { type: "weapon", name: "HMG", flags: { [MOD]: { mount: true } } };
  const byHand = { type: "weapon", name: "Rifle", flags: gunAt(SHAPES[0], "s1") };
  const used = mount({ mountGunUsed: true, mountAsked: true });
  const free = (...list) => [M.emptyMounts(list), M.freeMounts(list)];
  assert.deepEqual(free(mount()), [1, 1]);
  assert.deepEqual(free(mount(), came), [0, 0]);
  assert.deepEqual(free(used), [1, 0], "empty, and its free weapon is spent");
  assert.deepEqual(free(used, mount(), came), [1, 0]);
  assert.deepEqual(free(used, mount()), [2, 1]);
  assert.deepEqual(free(used, mount(), byHand), [1, 1], "a gun put on by hand is on the mount that lost its own");
  assert.deepEqual(free(mount(), byHand), [0, 0], "a gun someone put there counts");
  assert.equal(M.unasked([mount()]), true);
  assert.equal(M.unasked([mount({ mountAsked: true })]), false);
  assert.equal(M.unasked([mount({ mountAsked: true }), mount()]), true, "another mount was added");
  assert.equal(M.unasked([mount()], 1), false, "left empty under an older version");
  assert.equal(M.unasked([mount(), mount()], 1), true);
});

const MODULE = { "cpr-neon-vehicles": { active: true, api: null }, "mmutons-cyberpunk-red-vas": { active: true } };
const wait = () => new Promise((r) => setTimeout(r, 20));
const catalog = (name) => items.find((i) => i.name === name);
/** A compendium vehicle as a world's actor of this shape, recording what's written to it. */
function world(shape, doc) {
  const d = only(shape, doc);
  const actor = { name: d.name, uuid: `Actor.${d._id}`, flags: d.flags, items: [], writes: [] };
  const add = (data) => { const it = { ...structuredClone(data), id: data._id ?? `new${actor.items.length}`, parent: actor }; it._id = it.id; actor.items.push(it); return it; };
  const put = (o, changes) => {
    for (const [k, v] of Object.entries(changes)) {
      if (k === "_id") continue;
      const keys = k.split(".");
      const last = keys.pop();
      const at = keys.reduce((x, p) => (x[p] ??= {}), o);
      if (last.startsWith("-=")) delete at[last.slice(2)];
      else at[last] = v;
    }
  };
  for (const i of d.items) add(i);
  actor.createEmbeddedDocuments = async (t, list, options = {}) => { const made = list.map(add); actor.writes.push(["create", ...made.map((i) => i.name)]); for (const i of made) hooks.createItem(i, options); return made; };
  actor.updateEmbeddedDocuments = async (t, list) => { actor.writes.push(["update", ...list]); for (const u of list) put(actor.items.find((i) => i.id === u._id), u); };
  actor.update = async (u) => { actor.writes.push(["actor", u]); put(actor, u); };
  actor.remove = (item) => { actor.items.splice(actor.items.indexOf(item), 1); hooks.deleteItem(item); };
  return actor;
}
const packs = () => {
  const index = (docs) => async () => docs.map((x) => ({ _id: x._id, name: x.name, type: x.type, system: x.system }));
  game.packs.set(`${MOD}.items-2070`, { getIndex: index(items), getDocument: async (id) => items.find((x) => x._id === id) });
  game.packs.set(`${MOD}.rides-2070`, { getIndex: index(rides), getDocument: async (id) => rides.find((x) => x._id === id) });
};
/** Answer the menu with these, in turn (a weapon's name, or "" to leave it empty), keeping what was asked. */
function answers(...list) {
  const asked = [];
  M.RideMounts.pick = async (a, offer, { empty }) => { asked.push({ empty, offer: offer.map((e) => e.name) }); const name = list.shift() ?? ""; return name && catalog(name)._id; };
  return asked;
}
const vaquero = rides.find((d) => /Vaquero/.test(d.name));
const mounted = (a) => a.items.filter((i) => i.flags?.[MOD]?.mount);

for (const shape of SHAPES) {
  const setup = () => { modules.clear(); modules.set(shape, MODULE[shape]); packs(); };

  test(`${shape}: the GM opening a vehicle with an empty mount is asked once; the pick is mounted, loaded and free`, async () => {
    setup();
    const actor = world(shape, vaquero);
    // Somebody with money, whom nobody charges.
    const buyer = { name: "V", type: "character", system: { wealth: { value: 500, transactions: [] } }, update: () => assert.fail("nobody pays"), createEmbeddedDocuments: () => assert.fail("nobody buys") };
    game.actors = [buyer, actor];
    const asked = answers("");
    hooks.renderActorSheetV2({ actor });
    hooks.renderActorSheetV2({ actor });
    await wait();
    hooks.renderActorSheetV2({ actor });
    await wait();
    assert.deepEqual(asked.map((a) => a.empty), [1], "left empty: asked once, however often the sheet draws");
    assert.equal(mounted(actor).length, 0);
    // The header menu brings it back.
    const controls = [];
    hooks.getHeaderControlsActorSheetV2({ actor }, controls);
    assert.equal(controls.length, 1);
    const again = answers("TWIN-LINKED AUTOCANNONS");
    actor.writes.length = 0;
    await controls[0].onClick();
    assert.equal(again.length, 1);
    const [gun] = mounted(actor);
    const rounds = actor.items.find((i) => i.name === "Basic Ammunition (Rifle)");
    assert.deepEqual([gun.name, gun.system.equipped, gun.system.magazine, rounds.system.amount, rounds.flags[MOD].onboard, gun.system.installedItems.list], ["TWIN-LINKED AUTOCANNONS", "equipped", { value: 250, max: 250 }, 250, true, [rounds.id]]);
    assert.equal(VehicleSource.mountedSeat(gun, { vehicle: actor }), M.gunSeat(VehicleSource.seats(actor)).id);
    assert.ok(!JSON.stringify(actor.writes).match(/wealth|transactions|price/), "no money and no record of a purchase");
    assert.deepEqual(buyer.system, { wealth: { value: 500, transactions: [] } });
    // Full: no button, nothing to ask. Taken off: the mount has had its free weapon.
    for (const gone of [false, true]) {
      if (gone) actor.remove(gun);
      await wait();
      const none = [];
      hooks.getHeaderControlsActorSheetV2({ actor }, none);
      hooks.renderActorSheetV2({ actor });
      await wait();
      assert.deepEqual([none.length, again.length, M.emptyMounts(actor.items)], [0, 1, gone ? 1 : 0], gone ? "swapping later isn't free" : "mounted");
    }
  });

  test(`${shape}: a mount fitted in play is asked about then, whoever fits it; not in the cargo, and not by Neon Hub's own refit`, async () => {
    setup();
    const actor = world(shape, rides.find((d) => d.name === "Militech Hellhound"));
    const asked = answers("", "Militech Mk. 31 HMG");
    const up = (on) => ({ name: "Vehicle Heavy Weapon Mount", type: "itemUpgrade", system: { type: "vehicle" }, flags: on ? fitted(shape) : {} });
    const [loose] = await actor.createEmbeddedDocuments("Item", [up(false)]);
    await wait();
    assert.equal(asked.length, 0, "aboard, not fitted");
    Object.assign(loose.flags, fitted(shape));
    hooks.updateItem(loose, { flags: fitted(shape) });
    await wait();
    assert.equal(asked.length, 1, "fitted: asked");
    hooks.updateItem(loose, { name: "x" });
    hooks.renderActorSheetV2({ actor });
    await wait();
    assert.equal(asked.length, 1, "and left empty: that's the answer");
    // A second one: asked again, and its machine gun rounds go on the vehicle's own stack.
    const stack = actor.items.find((i) => i.name === "Basic Ammunition (Rifle)");
    const before = stack.system.amount;
    await actor.createEmbeddedDocuments("Item", [up(true)]);
    await wait();
    assert.deepEqual([asked.slice(1).map((a) => a.empty), stack.system.amount - before], [[2, 1], 300]);
    await actor.createEmbeddedDocuments("Item", [up(true)], { [NO_ASK]: true });
    await wait();
    assert.equal(asked.length, 3);
    // Another GM's client is the one that asks.
    game.users.activeGM = { id: "other" };
    await actor.createEmbeddedDocuments("Item", [up(true)]);
    await wait();
    assert.equal(asked.length, 3);
    game.users.activeGM = { id: "gm" };
  });

  test(`${shape}: an old copy whose mount should have had the gun its model names is offered it first`, async () => {
    setup();
    const old = structuredClone(rides.find((d) => d.name === "MaxTac Surveyor"));
    const from = old.items.findIndex((i) => i.flags[MOD]?.mount);
    old.items.length = from;
    const actor = world(shape, old);
    const asked = answers("Militech M-179E Achilles", "Militech Basilisk-Stinger Launcher");
    hooks.renderActorSheetV2({ actor });
    await wait();
    assert.deepEqual(asked.map((a) => a.empty), [2, 1], "two mounts, not four: the Dual Weapon Mount is the second");
    assert.deepEqual(asked[0].offer.slice(0, 2), ["Militech Basilisk-Stinger Launcher", "Militech M-179E Achilles"]);
    assert.deepEqual(mounted(actor).map((g) => g.system.magazine.value), [9, 1]);
    // One left empty on purpose before 1.46.0 isn't asked about by itself; the button is there.
    const left = world(shape, vaquero);
    left.flags[MOD].mountsLeftEmpty = 1;
    hooks.renderActorSheetV2({ actor: left });
    const controls = [];
    hooks.getHeaderControlsActorSheetV2({ actor: left }, controls);
    await wait();
    assert.deepEqual([asked.length, controls.length], [2, 1]);
  });
}

test("nobody is asked: a player, a compendium's own copy, or a world with no vehicle sheet module", async () => {
  packs();
  modules.clear();
  modules.set(SHAPES[0], MODULE[SHAPES[0]]);
  const actor = world(SHAPES[0], vaquero);
  const asked = answers();
  const open = async (a = actor) => { const c = []; hooks.renderActorSheetV2({ actor: a }); hooks.getHeaderControlsActorSheetV2({ actor: a }, c); await wait(); return asked.length + c.length; };
  game.user.isGM = false;
  assert.equal(await open(), 0);
  game.user.isGM = true;
  assert.equal(await open(Object.assign(world(SHAPES[0], vaquero), { pack: "cpr-neon-hub.rides-2070" })), 0);
  modules.clear();
  assert.equal(await open(), 0);
  assert.deepEqual(actor.writes, []);
});

test("the rounds that come with a gun: what its card names, else a magazine of what it's loaded with", () => {
  const rounds = (name) => M.roundsFor(catalog(name), items).map((r) => [r.entry.name, r.amount]);
  assert.deepEqual(rounds("MILITECH VMAT MULTI-LAUNCHER"), [["Improved Smart Ammunition (Rocket)", 24]]);
  assert.deepEqual(rounds("MINI-SWARM LAUNCHER"), [["Armor-Piercing Ammunition (Rocket)", 8]]);
  assert.deepEqual(rounds("MIL-40L 20MM RECOILLESS AUTOCANNON"), [["Grenade (Armor-Piercing)", 20], ["Grenade (EMP)", 4], ["Grenade (Incendiary)", 4], ["Grenade (Smoke)", 8], ["Grenade (Teargas)", 4]]);
  // Armor-Piercing rockets aboard for a Rocket Pod aren't the VMAT's.
  const vmat = { ...structuredClone(catalog("MILITECH VMAT MULTI-LAUNCHER")), _id: "v", flags: { [MOD]: { mount: true } } };
  const ap = { ...structuredClone(catalog("Armor-Piercing Ammunition (Rocket)")), _id: "ap" };
  const smart = { ...structuredClone(catalog("Improved Smart Ammunition (Rocket)")), _id: "sm" };
  assert.equal(M.unstocked([vmat, ap]).length, 1);
  assert.deepEqual(loadsFor([vmat, ap]), []);
  assert.deepEqual(loadsFor([vmat, ap, smart])[0]["system.installedItems.list"], ["sm"]);
});

test("the rounds a mounted gun is loaded with: Basic of its kind, Armor-Piercing where there's no Basic", () => {
  const index = items.map((x) => ({ _id: x._id, name: x.name, type: x.type, system: x.system }));
  const takes = (...kinds) => ({ system: { ammoVariety: kinds } });
  assert.equal(M.ammoFor(takes("rifle"), index).name, "Basic Ammunition (Rifle)");
  assert.equal(M.ammoFor(takes("rocket"), index).name, "Armor-Piercing Ammunition (Rocket)");
  assert.equal(M.ammoFor(takes("grenade"), index).system.variety, "grenade");
  assert.equal(M.ammoFor(takes("nothing"), index), null);
  assert.equal(M.ammoFor({}, index), null);
  const gun = (extra = {}) => ({ type: "weapon", name: "HMG", flags: { [MOD]: { mount: true } }, system: { ammoVariety: ["rifle"], magazine: { max: 100, value: 0 } }, ...extra });
  assert.equal(M.unstocked([gun()]).length, 1);
  assert.equal(M.unstocked([gun(), { type: "ammo", system: { variety: "rifle" } }]).length, 0, "there are rounds for it aboard");
  assert.equal(M.unstocked([gun({ flags: {} })]).length, 0, "not a mount's gun");
  assert.equal(M.unstocked([gun({ system: { ammoVariety: [], magazine: { max: 0 } } })]).length, 0, "nothing to load");
  // In the pack, a model that names its mount's gun has it loaded.
  const grodno = rides.find((d) => d.items.some((i) => i.flags?.[MOD]?.mount));
  const named = grodno.items.find((i) => i.flags?.[MOD]?.mount);
  assert.equal(named.system.magazine.value, named.system.magazine.max, `${grodno.name}: ${named.name} is full`);
  assert.ok(grodno.items.some((i) => i._id === named.system.installedItems.list[0] && i.type === "ammo"));
});
