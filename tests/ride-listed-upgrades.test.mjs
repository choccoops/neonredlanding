/** Every upgrade a 2070 vehicle's text names is fitted on it, and the numbers it's printed with already count them. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { SHAPES, NEW, OLD, gunAt, only } from "./helpers/shapes.mjs";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const load = (pack) => readdirSync(path.join(root, "packs/_source", pack)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source", pack, f), "utf8")));
const rides = load("rides-2070").filter((d) => d.flags?.[MOD]?.vehicle2070);
const items = load("items-2070");
const R = await import("../scripts/items/ride-effects.js");
const M = await import("../scripts/items/ride-mounts.js");
const { VehicleSource } = await import("../scripts/vehicle-source.js");
const { takes } = await import("../scripts/items/ride-upgrades.js");

const CATALOG = items.filter((d) => d.type === "itemUpgrade" && d.system.type === "vehicle").map((d) => d.name);
// Other spellings the book uses -> the upgrade's name in the catalog.
const ALSO = {
  "Racing Tires": "Racing/Offroad Tires", "Offroad Tires": "Racing/Offroad Tires", "Vehicle Heavy Weapons Mount": "Vehicle Heavy Weapon Mount", "Reinforced Thrusters": "Reinforced Blades/Intakes",
  "Enhanced Interface Plug Integration": "Enhanced Interface Integration", "Deployable Spike Strips": "Deployable Spike Strip", "Housing Upgrade": "Housing Capacity", "Glow Lights": "Neon Lights",
  Seating: "Seating Upgrade", Smuggling: "Smuggling Upgrade", "Selfsealing Gasbag": "Aerozep Selfsealing Gasbag"
};
// Longest first, so an Armored Chassis isn't read out of a Light Armored Chassis.
const NAMES = [...CATALOG.map((n) => [n, n]), ...Object.entries(ALSO)].sort((a, b) => b[0].length - a[0].length);
const MOST = 12; // a carrier's 48 Hangars are fitted as 12

/** Named in a vehicle's text, and not on it. */
const NOT_FITTED = {
  'Bicycle (Yang\'s Wheels)': ["Reinforced Frame"], // what a heavy rider needs
  'Brennan Apollo "Artemis"': ["Bulletproof Glass"], // only while its canopy is closed
  "Chevillon Legatus 450 Aquila": ["NOS"], // its one NOS, again: the plow's damage "with NOS"
  "Mizutani 20XUF": ["Seating Upgrade"], // "One Seating Upgrade at most"
  "Thorton Mackinaw “Demiurge”": ["Turbocharged"], // its engine is "Ultra Turbocharged": the Tech's own, not that one
  "Yaiba Kusanagi ‘Misfit’": ["Onboard Rocket Pod", "Vehicle Heavy Weapon Mount"] // what it could take
};

const text = (html) => html.split("</p>")[0].replace(/<[^>]+>/g, " ").replaceAll("&amp;", "&");
/**
 * How many of each upgrade a vehicle's text names, wherever in it: a list cut short by a stray full stop is still read.
 * "[x2]", "×2" and "two" count, brackets before them or not; "No Seating Upgrade." and "Without Housing Capacity, …" don't. A name again in another
 * sentence is the same upgrade.
 */
function named(description) {
  const out = {};
  for (let s of text(description).replace(/\b[Nn]o\b[^.]*|\bWithout\b[^,.]*/g, "").split(/\.\s+/)) {
    const here = {};
    for (const [as, name] of NAMES) {
      const re = new RegExp(`(\\btwo (?:front )?)?(?<![\\w-])${as.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}s?(?![\\w-])((?:\\s*(?:\\((?:[^()]|\\([^()]*\\))*\\)|\\[(?!x\\d)[^\\]]*\\]))*\\s*(?:\\[x(\\d+)\\]|[×x](\\d+)))?`, "gi");
      s = s.replace(re, (hit, two, rest, a, b, at) => {
        // Prose ("climate control") isn't a listing: an upgrade's name has its capitals.
        if (/(?:^|[\s/])[a-z]/.test(hit.slice(two?.length ?? 0, hit.length - (rest?.length ?? 0)))) return hit;
        // Inside a mount's brackets, the count is after them: "(w/ Remote Weapon System & …) [x2]".
        const around = s.slice(at + hit.length).match(/^[^()]*\)\s*\[x(\d+)\]/);
        here[name] = (here[name] ?? 0) + Number(a ?? b ?? around?.[1] ?? (two ? 2 : 1));
        // Its own name is used up; what's in its brackets ("w/ Stalwart Shell") still counts.
        return `${"#".repeat(hit.length - (rest?.length ?? 0))}${rest ?? ""}`;
      });
    }
    for (const [name, n] of Object.entries(here)) out[name] = Math.max(out[name] ?? 0, Math.min(n, MOST));
  }
  return out;
}
const base = (name) => (CATALOG.includes(name) ? name : name.replace(/ \([^)]*\)$/, ""));
/** How many of each are fitted, by what both sheets go by. */
function fitted(d) {
  const out = {};
  for (const i of d.items) if (i.type === "itemUpgrade" && i.flags[NEW]?.fitted && i.flags[OLD]?.mounted) out[base(i.name)] = (out[base(i.name)] ?? 0) + 1;
  return out;
}
const ride = (name) => rides.find((d) => d.name === name) ?? rides.find((d) => d.name.includes(name));

test("reading the upgrades a text names", () => {
  assert.deepEqual(named("<p>Car. Upgrades: NOS [x2]. Combat Plow, TUp (Turbocharged) Improved Engine.</p>"), { NOS: 2, "Combat Plow": 1, Turbocharged: 1, "Improved Engine": 1 }, "past a stray full stop");
  assert.deepEqual(named("<p>Car: Armored Chassis (w/ Stalwart Shell), Smuggling ×3, two front Onboard Machine Guns. No NOS or Seating Upgrade. Climate control.</p>"), { "Armored Chassis": 1, "Stalwart Shell": 1, "Smuggling Upgrade": 3, "Onboard Machine Gun": 2 });
  assert.deepEqual(named("<p>Onboard Machine Gun (w/ Autoloader) [x2], Vehicle Heavy Weapon Mount (w/ Remote Weapon System &amp; Launcher) [x2], Light Armored Chassis.</p>"), { "Onboard Machine Gun": 2, "Vehicle Heavy Weapon Mount": 2, "Remote Weapon System": 2, "Light Armored Chassis": 1 });
});

test("every upgrade a vehicle's text names is fitted on it", () => {
  const short = [];
  const unused = new Set(Object.entries(NOT_FITTED).flatMap(([n, ups]) => ups.map((u) => `${n}: ${u}`)));
  let checked = 0;
  for (const d of rides) {
    const have = fitted(d);
    for (const [name, n] of Object.entries(named(d.system.information.description))) {
      checked++;
      if ((have[name] ?? 0) >= n) continue;
      if (NOT_FITTED[d.name]?.includes(name)) unused.delete(`${d.name}: ${name}`);
      else short.push(`${d.name}: ${name} ${have[name] ?? 0}/${n}`);
    }
    assert.equal(d.flags[MOD].vehicle2070.upgrades, d.items.filter((i) => i.type === "itemUpgrade" && i.system.type === "vehicle").length, `${d.name}: its count`);
  }
  assert.deepEqual(short, []);
  assert.deepEqual([...unused], [], "an exception that no longer applies");
  assert.ok(checked > 900, `${checked} named`);
});

// As the Item Compendium prints them: SDP, SP, MOVE, seats, and glass from the upgrades.
const PRINTED = {
  "Trailbruiser": [60, 18, 15, 4, 30], "Vaquero": [70, 0, 20, 6, 0], "AM-773": [200, 13, 20, 2, 30], "Raijin": [50, 13, 40, 4, 0],
  "AdZep": [35, 0, 15, 2, 0], "Garbage Aerozep": [300, 0, 20, 8, 0], "Galatine": [50, 20, 25, 6, 30], "Wygar": [50, 16, 40, 4, 30], "Missile Carrier": null
};
for (const shape of SHAPES) {
  test(`${shape}: the vehicles fitted in 1.45.3 have their printed numbers, upgrades counted once`, () => {
    for (const [name, want] of Object.entries(PRINTED)) {
      const d = only(shape, ride(name));
      const seats = VehicleSource.seats(d);
      const now = R.RideEffects.now(d);
      const made = R.stats(R.baseFrom(now, R.mountedNames(d.items)), R.mountedNames(d.items));
      if (want) assert.deepEqual([now.sdp, now.sp, now.move, now.seats, Math.max(...seats.map((s) => s.glass.max))], want, name);
      assert.deepEqual([made.sdp, made.sp, made.move, made.seats, made.glass], [now.sdp, now.sp, now.move, now.seats, seats[0].glass.max], `${name}: what Neon Hub makes of it`);
    }
  });
}

test("the Trailbruiser, the Vaquero and the AM-773 have what the book lists", () => {
  assert.deepEqual(fitted(ride("Trailbruiser")), {
    "Armored Chassis": 1, "Bulletproof Glass": 2, "Bulwark Armor": 2, "Combat Plow": 1, "Communications Center": 1, Crystaldome: 1, "Heavy Chassis": 1, "Improved Engine": 1, "Onboard Machine Gun": 1,
    "Reinforced Tires": 1, "Sealed Environment": 1, "Security Upgrade": 1, "Vehicle Heavy Weapon Mount": 1, "Remote Weapon System": 1
  });
  assert.deepEqual(fitted(ride("Vaquero")), { "AV-4 Engine Upgrade": 1, "Heavy Chassis": 1, "Seating Upgrade": 1, "Vehicle Heavy Weapon Mount": 1 });
  assert.equal(fitted(ride("AM-773"))["Heavy Chassis"], 1);
  for (const d of [...rides, ...items]) assert.doesNotMatch(d.system?.information?.description ?? d.system?.description?.value ?? "", /\[x2\]\. Combat Plow/, d.name);
  for (const [name, guns] of [["Trailbruiser", 1], ["Raijin", 2]]) {
    const d = ride(name);
    const mine = d.items.filter((i) => i.type === "weapon" && i.flags[MOD]?.onboard);
    assert.equal(mine.length, guns, name);
    for (const shape of SHAPES) for (const g of mine) assert.deepEqual(g.flags[shape], gunAt(shape, VehicleSource.seats(only(shape, d))[0].id)[shape], `${name}: the driver fires it`);
  }
});

// What each ride has on its mounts: [gun, its magazine, what's fitted to it], and the rounds that came with them.
const SMART = "Improved Smart Ammunition (Rocket)";
const AP = "Armor-Piercing Ammunition (Rocket)";
const RIFLE = "Basic Ammunition (Rifle)";
const times = (n, gun) => Array.from({ length: n }, () => gun);
const VMAT = ["MILITECH VMAT MULTI-LAUNCHER", 24, []];
const TWIN = ["TWIN-LINKED AUTOCANNONS", 250, []];
const SWARM = ["MINI-SWARM LAUNCHER", 8, []];
const STINGER = ["Militech Basilisk-Stinger Launcher", 5, ["Belt Box"]];
const ON_MOUNTS = {
  "Arasaka Kujira Supercarrier": { guns: [VMAT, VMAT, TWIN, TWIN], rounds: { [SMART]: 48, [RIFLE]: 500 } },
  "Archer Quartz ‘Sidewinder’": { guns: [SWARM], rounds: { [AP]: 8 } },
  "Barghest Combat-Zep": { guns: times(12, VMAT), rounds: { [SMART]: 288 } },
  "Dayton Sky Queen": { guns: times(2, ["Rhinemetall EMG-70 Railgun", 4, []]), rounds: { [RIFLE]: 8 } },
  "Kaukaz Grodno E-80": { guns: [["Techtronika BMG-570", 500, []]], rounds: { [RIFLE]: 500 } },
  "Mahir Supron ‘Barghest’": { guns: [SWARM], rounds: { [AP]: 8 } },
  "Mahir Supron ‘Trailbruiser’": { guns: [SWARM], rounds: { [AP]: 8 } },
  "MaxTac Surveyor": { guns: [["Militech M-179E Achilles", 13, ["Extended Magazine", "Infrared Nightvision Scope"]], STINGER], rounds: { [RIFLE]: 13, [AP]: 5 } },
  "Militech Basilisk (Military)": { guns: [["MIL-40L 20MM RECOILLESS AUTOCANNON", 40, []]], rounds: { "Grenade (Armor-Piercing)": 20, "Grenade (EMP)": 4, "Grenade (Incendiary)": 4, "Grenade (Smoke)": 8, "Grenade (Teargas)": 4 } },
  "Militech Basilisk (Militech-Internal)": { guns: [TWIN, SWARM], rounds: { [RIFLE]: 250, [AP]: 8 } },
  "Militech Behemoth MT-3": { guns: [["Militech Mk. 31 HMG", 300, []]], rounds: { [RIFLE]: 300 } },
  "Militech Hellhound": { guns: [SWARM], rounds: { [AP]: 8 } },
  "Militech Mayhem": { guns: [["Militech Mk. 31 HMG", 300, ["Upsized Power"]]], rounds: { [RIFLE]: 300 } },
  "Militech Missile Carrier": { guns: [VMAT, VMAT], rounds: { [SMART]: 48 } },
  "NCPD Riot Walker": { guns: [["United Armaments Modern Assault Weapon (MAW)", 14, []]], rounds: { "Grenade (Armor-Piercing)": 14 } },
  "Thorton Galena ‘Locust’": { guns: [SWARM], rounds: { [AP]: 8 } },
  "Zetatech Surveyor": { guns: [STINGER], rounds: { [AP]: 5 } }
};
// A mount whose gun the book names, and the weapon isn't an item anywhere: { ride: "weapon" }. None today.
const NO_SUCH_ITEM = {};
// Printed with a mount and no gun named: the GM picks one.
const PICKED = ["Militech Manticore \"Herakles\"", "Militech Manticore \"Herakles\" (MaxTac)", "Thorton Colby \"Vaquero\""];
// Seats the guns are on, where there's no Gunner's: the co-pilot's fires and the driver's hands are full; else the driver's.
const CO_PILOT = ["Barghest Combat-Zep", "MaxTac Surveyor", "Zetatech Surveyor"];
const DRIVER = ["Arasaka Kujira Supercarrier", "Militech Basilisk (Militech-Internal)", "Militech Behemoth MT-3", "Militech Missile Carrier", "NCPD Riot Walker"];

test("every ride that names the gun on a mount has it there, loaded, and the GM isn't asked", () => {
  const mounts = rides.filter((d) => M.mountCount(d.items)).map((d) => d.name).sort();
  assert.deepEqual(mounts, [...Object.keys(ON_MOUNTS), ...Object.keys(NO_SUCH_ITEM), ...PICKED].sort(), "every ride with a mount is one or the other");
  const catalog = (name) => items.find((i) => i.name === name);
  for (const [name, want] of Object.entries(ON_MOUNTS)) {
    const d = rides.find((r) => r.name === name);
    const byId = new Map(d.items.map((i) => [i._id, i]));
    const guns = d.items.filter((i) => i.flags[MOD]?.mount);
    const inGun = (g) => g.system.installedItems.list.map((id) => byId.get(id));
    assert.deepEqual(guns.map((g) => [g.name, g.system.magazine.value, inGun(g).filter((i) => i.type === "itemUpgrade").map((i) => i.name)]), want.guns, name);
    const rounds = new Map();
    for (const g of guns) {
      const parts = inGun(g);
      assert.ok(parts.every(Boolean), `${name}: ${g.name}'s fittings are aboard`);
      assert.equal(g.system.magazine.value, g.system.magazine.max + parts.reduce((n, i) => n + (i.system.modifiers?.magazine?.value ?? 0), 0), `${name}: ${g.name} is full`);
      const ammo = parts.filter((i) => i.type === "ammo");
      assert.equal(ammo.length, 1, `${name}: ${g.name}`);
      assert.ok(takes(g, ammo[0]), `${name}: ${g.name} takes ${ammo[0].name}`);
      rounds.set(ammo[0].name, ammo[0]);
      for (const p of parts.filter((i) => i.type === "itemUpgrade")) assert.ok(!VehicleSource.isFitted(p), `${name}: ${p.name} is the gun's, not the vehicle's`);
      // The catalog's own weapon, but for being mounted, fitted out and loaded.
      const [own, was] = [structuredClone(catalog(g.name).system), structuredClone(g.system)];
      for (const x of [own, was]) { x.magazine.value = 0; x.installedItems.list = []; x.installedItems.usedSlots = 0; x.equipped = ""; }
      if (name === "Militech Mayhem") {
        assert.deepEqual([was.damage, was.fireModes.autoFire, g.flags[MOD].autofireBase.autoFire], ["6d6", 6, 5], "Upsized Power, as the Mayhem's entry prints it");
        was.damage = own.damage;
        was.fireModes.autoFire = own.fireModes.autoFire;
      }
      assert.deepEqual(was, own, `${name}: ${g.name}`);
      assert.equal(g.system.equipped, "equipped");
    }
    const from = d.items.indexOf(guns[0]);
    const aboard = Object.fromEntries(d.items.filter((i, at) => i.type === "ammo" && i.flags[MOD].onboard && at > from).map((i) => [i.name, i.system.amount]));
    assert.deepEqual(aboard, want.rounds, `${name}: a magazine's worth more for each gun`);
    const ids = d.items.map((i) => i._id);
    assert.equal(new Set(ids).size, ids.length, `${name}: no id twice`);
    for (const i of d.items) assert.deepEqual([/^[A-Za-z0-9]{16}$/.test(i._id), i._key, "folder" in i], [true, `!actors.items!${d._id}.${i._id}`, false], `${name}: ${i.name}`);
    for (const shape of SHAPES) {
      const v = only(shape, d);
      const seats = VehicleSource.seats(v);
      const seat = M.gunSeat(seats);
      assert.equal(seat.kind, CO_PILOT.includes(name) ? "copilot" : DRIVER.includes(name) ? "driver" : "gunner", `${shape} ${name}`);
      assert.ok(seat.fires, `${shape} ${name}`);
      for (const g of v.items.filter((i) => i.flags[MOD]?.mount)) assert.deepEqual(g.flags[shape], gunAt(shape, seat.id)[shape], `${shape} ${name}: ${g.name}`);
      assert.deepEqual([M.emptyMounts(v.items), M.unasked(v.items)], [0, false], `${shape} ${name}: nothing to ask`);
    }
  }
  for (const shape of SHAPES) for (const name of PICKED) assert.deepEqual([M.emptyMounts(only(shape, ride(name)).items), M.unasked(only(shape, ride(name)).items)], [1, true], `${shape} ${name}: printed with no gun: the GM is asked`);
});

test("the Rayfield Wygar's SP is 16 everywhere", () => {
  const actor = ride("Rayfield Wygar");
  const plate = actor.items.filter((i) => i.type === "armor");
  assert.deepEqual(plate.map((a) => [a._id, a.name, a.system.bodyLocation.sp, a.system.headLocation.sp]), [["lw4yTPRBE7vYdc1f", "Rayfield Wygar Armor (SP16)", 16, 16]]);
  const item = items.find((i) => i.type === "vehicle" && i.name === "Rayfield Wygar");
  for (const t of [actor.system.information.description, item.system.description.value]) assert.match(t, /<strong>SP:<\/strong> 16<br>/);
});
