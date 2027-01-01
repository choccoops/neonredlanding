import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const load = (pack) => readdirSync(path.join(root, "packs/_source", pack)).filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source", pack, f), "utf8")));
const split = (docs) => ({ folders: docs.filter((d) => !d.system && !d.results && d.type !== "mook"), docs: docs.filter((d) => d.system || d.results) });
const items = split(load("items-2070"));
const rides = split(load("rides-2070"));
const tables = load("dv-tables-2070");

// Cyberpunk RED - CORE 0.93.2's lists (module/system/config.js).
const CPR = {
  types: ["ammo", "armor", "clothing", "cyberdeck", "cyberware", "drug", "gear", "itemUpgrade", "program", "skill", "vehicle", "weapon"],
  weaponTypes: ["assaultRifle", "bow", "grenadeLauncher", "heavyMelee", "heavyPistol", "heavySmg", "lightMelee", "martialArts", "medMelee", "medPistol",
    "rocketLauncher", "shotgun", "smg", "sniperRifle", "thrownWeapon", "unarmed", "vHeavyMelee", "vHeavyPistol"],
  ammoVarieties: ["arrow", "battery", "grenade", "heavyPistol", "medPistol", "paintball", "rifle", "rocket", "shotgunShell", "shotgunSlug", "vHeavyPistol"],
  ammoTypes: ["basic", "acid", "armorPiercing", "biotoxin", "emp", "expansive", "flashbang", "incendiary", "poison", "rubber", "sleep", "smart", "smoke", "teargas", "special"],
  cyberwareTypes: ["cyberAudioSuite", "cyberEye", "cyberArm", "cyberLeg", "neuralWare", "cyberwareInternal", "cyberwareExternal", "fashionware", "borgware"],
  installs: ["mall", "clinic", "hospital", "notApplicable"],
  upgradeTypes: ["weapon", "vehicle", "cyberware", "cyberdeck", "armor", "clothing", "gear"],
  programClasses: ["antipersonnelattacker", "antiprogramattacker", "booster", "defender", "blackice"],
  qualities: ["poor", "standard", "excellent"]
};

test("the Item Compendium is all there", () => {
  assert.ok(items.docs.length > 1500, `${items.docs.length} items`);
  const by = (t) => items.docs.filter((d) => d.type === t).length;
  for (const t of ["weapon", "ammo", "armor", "cyberware", "itemUpgrade", "gear", "cyberdeck", "program", "drug", "vehicle"]) assert.ok(by(t) > 10, `${t}: ${by(t)}`);
  assert.ok(rides.docs.length > 180, `${rides.docs.length} rides`);
});

test("every item uses Cyberpunk RED 0.93.2's own types and lists", () => {
  for (const d of items.docs) {
    const s = d.system;
    const where = `${d.type} ${d.name}`;
    assert.ok(CPR.types.includes(d.type), where);
    // skills have no price in Cyberpunk RED
    if (d.type !== "skill") assert.equal(typeof s.price?.market, "number", where);
    assert.ok(s.description?.value?.length > 20, `${where}: has text`);
    if (d.type === "weapon") {
      assert.ok(CPR.weaponTypes.includes(s.weaponType), `${where}: ${s.weaponType}`);
      assert.ok(CPR.qualities.includes(s.quality), where);
      assert.ok(s.ammoVariety.every((v) => CPR.ammoVarieties.includes(v)), where);
      assert.match(s.damage, /^(\d+d\d+(dl\d)?|0)$/, where);
      assert.ok(s.rof >= 1 && s.handsReq >= 1, where);
    }
    if (d.type === "ammo") {
      assert.ok(CPR.ammoVarieties.includes(s.variety), `${where}: ${s.variety}`);
      assert.ok(CPR.ammoTypes.includes(s.type), `${where}: ${s.type}`);
    }
    if (d.type === "cyberware") {
      assert.ok(CPR.cyberwareTypes.includes(s.type), `${where}: ${s.type}`);
      assert.ok(CPR.installs.includes(s.installLocation), where);
      assert.equal(typeof s.humanityLoss.static, "number", where);
    }
    if (d.type === "itemUpgrade") assert.ok(CPR.upgradeTypes.includes(s.type), `${where}: ${s.type}`);
    if (d.type === "program") assert.ok(CPR.programClasses.includes(s.class), `${where}: ${s.class}`);
    if (d.type === "armor") assert.ok(s.isShield ? s.shieldHitPoints.max > 0 : s.bodyLocation.sp > 0 || s.headLocation.sp > 0, `${where}: has SP`);
    assert.equal(d.flags["cyberpunk-red-core"]._migration.current, 50, where);
  }
});

test("Active Effects use CPR's own keys and switch on the way CPR expects", () => {
  const usage = { cyberware: "installed", gear: "equipped", weapon: "equipped", armor: "equipped", drug: "snorted", program: "rezzed", itemUpgrade: "installed" };
  const withFx = items.docs.filter((d) => d.effects.length);
  assert.ok(withFx.length > 60, `${withFx.length} items with effects`);
  for (const d of withFx) {
    assert.equal(d.system.usage, usage[d.type], `${d.name}: usage`);
    for (const e of d.effects) {
      assert.equal(e._key, `!items.effects!${d._id}.${e._id}`, `${d.name}: effect key`);
      assert.ok(e.transfer && e.changes.length, `${d.name}: ${e.name}`);
      const flags = e.flags["cyberpunk-red-core"].changes;
      const keys = e.changes.map((c) => c.key);
      assert.equal(new Set(keys).size, keys.length, `${e.name}: one change per key`);
      e.changes.forEach((c, i) => {
        assert.match(c.key, /^(system\.stats\.(int|ref|dex|tech|cool|will|move|body)\.value|system\.stats\.emp\.max|bonuses\.[a-zA-Z]+|bonuses\.playInstrument\((Guitar|Piano|Singing|Violin|Drums)\))$/, `${e.name}: ${c.key}`);
        // added to (2) or a floor under (4) the stat; a Cyberchair's MOVE alone replaces it (5), as the system's own chairs do
        assert.ok([2, 4, ...(d.flags["cpr-neon-hub"].cyberchair ? [5] : [])].includes(c.mode) && Number.isInteger(Number(c.value)), `${e.name}: ${c.key} ${c.value}`);
        assert.ok(["stat", "skill", "combat", "netrun", "misc", "role"].includes(flags.cats[i]), `${e.name}: category`);
        assert.equal(flags.cats[i] === "stat", c.key.startsWith("system.stats."), `${e.name}: ${c.key} category`);
        // CPR never offers a stat as a tick-box; an Initiative bonus that depends on the moment stays at the table.
        if (flags.situational[i].isSituational) assert.ok(flags.cats[i] !== "stat" && c.key !== "bonuses.initiative", `${e.name}: ${c.key} can't be situational`);
        assert.equal(flags.situational[i].isSituational, e.name.endsWith("(situational)"), `${e.name}: a tick-box is named as one`);
        if (flags.situational[i].onByDefault) assert.ok(flags.situational[i].isSituational, `${e.name}: only a tick-box starts ticked`);
      });
      // Drugs only work once snorted, and "activate"-style chrome when you switch it on. Everything else counts while its
      // item is in use: an upgrade's while it's fitted (CPR's "installed", which Neon Hub's upgrade-effects.js looks after).
      assert.equal(e.disabled, d.type === "drug" || e.name.endsWith("(active)"), `${e.name}: ${e.disabled ? "starts off" : "starts on"}`);
    }
    if (d.type === "itemUpgrade") assert.equal(d.flags["cpr-neon-hub"].fittedEffects, true, `${d.name}: flagged as on while fitted`);
  }
  assert.equal(items.docs.some((d) => d.type !== "itemUpgrade" && d.flags["cpr-neon-hub"].fittedEffects), false);
  const fx = (n) => items.docs.find((d) => d.name === n).effects;
  assert.deepEqual(fx("Leeroy Ligament System")[0].changes.map((c) => [c.key, c.value]), [["system.stats.move.value", "2"]]);
  assert.ok(fx("Sandevistan")[0].disabled, "Speedware is switched on in play");
  assert.equal(fx("Voice Stress Analyzer")[0].changes.length, 2);
  assert.deepEqual(fx("Fūma Kotarō Linear Frame")[0].changes.find((c) => c.key === "system.stats.body.value"), { key: "system.stats.body.value", mode: 4, value: "12", priority: null });
  for (const n of ["Nymph Perfume", "Impair Movement", "Liche", "Heavy Armorjack (Body)"]) assert.equal(fx(n).length, 0, `${n} works on someone else, or CPR handles it`);
  // Chrome inside a ride carries its effects, keyed under the actor.
  for (const a of rides.docs) for (const i of a.items) for (const e of i.effects ?? []) assert.equal(e._key, `!actors.items.effects!${a._id}.${i._id}.${e._id}`);
});

test("everything is the 2070 Item Compendium's own", () => {
  for (const d of [...items.docs, ...rides.docs]) {
    const text = d.system.description?.value ?? d.system.information?.description ?? "";
    assert.match(text, /<p><small>(Item Compendium|Core Rules) \(2070\)( • [^<]+)?<\/small><\/p>$/, `${d.name}: source line`);
    assert.doesNotMatch(text, /Corgo 77|Corgo's 77|SoF 2045|Solo of Fortune|CEMK|Black Chrome|DLC|CORE p\.|Interface RED/, `${d.name}: names only the 2070 books`);
  }
  for (const t of tables) assert.match(t.description, /Core Rules \(2070\), Chapter 07/, t.name);
});

// The 2070 book's source, when it's on this machine (CI doesn't have it): NEON_2070_BOOK or the usual folder.
const book = process.env.NEON_2070_BOOK ?? "/home/eduardo/Documents/neonencountermanager/cpr-2070-books/source";
const markup = path.join(book, "out/compendium_markup.txt");

test("the ACPAs are the 2070 book's Production Models, and only those", (t) => {
  // Chapter 04, Production Models, of the 2070 Item Compendium. No Time of the Red suits.
  const models = ["Arasaka Standard-C", "GunMart Mecha Special", "Hydrosubsidium Neo Gorgon", "Militech War Commando", "Orbital Air Neo Spider",
    "Sanroo Hello Cutie Pwr-Up BigSuit"];
  const acpas = rides.docs.filter((d) => d.flags["cpr-neon-hub"]?.acpa2070).map((d) => d.name).sort();
  assert.deepEqual(acpas, models);
  const suitLike = /\b(ACPA|power armor|Metalgear)\b/i;
  for (const d of rides.docs.filter((x) => !x.flags["cpr-neon-hub"]?.acpa2070)) assert.doesNotMatch(d.name, suitLike, `${d.name} isn't a suit`);
  if (!existsSync(markup)) return t.diagnostic("2070 book source not found: checked against the recorded list only");
  const text = readFileSync(markup, "utf8");
  const chapter = text.slice(text.indexOf("@chapter 04"), text.indexOf("@chapter 05"));
  const printed = chapter.slice(chapter.indexOf("# Production Models")).match(/^### (.+)$/gm).map((h) => h.slice(4).trim()).sort();
  assert.deepEqual(acpas, printed, "the book's Production Models");
  // The suits' frames and shells are the chapter's own tables.
  const parts = items.docs.filter((d) => /^ACPA (Frame|Shell): /.test(d.name)).map((d) => d.name.replace(/^ACPA (Frame|Shell): /, "")).sort();
  const rows = [...chapter.matchAll(/^\| ([^|]+?) \| [\d,]+eb/gm)].map((m) => m[1].trim()).sort();
  assert.deepEqual(parts, rows, "the book's ACPA Linear Frames and Shells");
});

test("ranged weapons fire on a table the DV pack has", () => {
  const names = new Set(tables.map((t) => t.name));
  for (const w of items.docs.filter((d) => d.type === "weapon" && d.system.isRanged)) {
    assert.ok(names.has(w.system.dvTable), `${w.name}: ${w.system.dvTable}`);
  }
  for (const t of ["DV Pistol", "DV SMG", "DV Assault Rifle", "DV Shotgun", "DV Sniper Rifle", "DV Bows & Crossbows", "DV Thrown Weapon", "DV Shotgun (Slug)", "DV Long-Barrel Pistol"]) {
    assert.ok(names.has(t), `CPR's ${t} is kept`);
  }
  // CPR finds a weapon's Autofire table by name: it must contain the single-shot table's name and "Autofire".
  for (const base of ["DV Pistol", "DV SMG", "DV Assault Rifle", "DV Machine Gun"]) {
    assert.ok([...names].some((n) => n.includes(base) && n.includes("Autofire")), `${base} has an Autofire table`);
  }
  for (const t of tables) {
    let last = -1;
    for (const r of t.results) {
      assert.ok(r.range[0] > last && r.range[1] >= r.range[0], `${t.name}: ranges climb`);
      last = r.range[1];
      assert.match(r.description, /^\d*$/, `${t.name}: DVs are numbers`);
    }
  }
});

test("every table an autofire gun sits on has the Autofire table CPR looks for", () => {
  // CPR 0.93.2's _setDvTable (cpr-loadable.js) switches to exactly "<table> (Autofire)".
  const byName = new Map(tables.map((t) => [t.name, t]));
  const dvs = (name) => byName.get(name).results.map((r) => [r.range, r.description]);
  const autofire = items.docs.filter((d) => d.type === "weapon" && d.system.isRanged && d.system.fireModes?.autoFire > 0);
  assert.ok(autofire.length > 90, `${autofire.length} autofire guns`);
  for (const w of autofire) assert.ok(byName.has(`${w.system.dvTable} (Autofire)`), `${w.name}: ${w.system.dvTable} (Autofire)`);
  // A Range Table Modification moves a gun within its family, so its family's tables all need one.
  const mods = items.docs.filter((d) => d.flags?.["cpr-neon-hub"]?.rangeMod?.family);
  for (const m of mods.filter((d) => ["pistol", "smg", "shotgun", "rifle"].includes(d.flags["cpr-neon-hub"].rangeMod.family))) {
    assert.ok(byName.has(`${m.flags["cpr-neon-hub"].rangeMod.table} (Autofire)`), `${m.name}: its table has an Autofire table`);
  }
  // Each copies its family's Autofire table: a Carbine Barrel keeps an assault rifle on Assault Rifle.
  const family = { "Machine Pistol": "DV Pistol (Autofire, Machine Pistol)", SMG: "DV SMG (Autofire)", "Assault Rifle": "DV Assault Rifle (Autofire)" };
  const copies = {
    "Machine Pistol": ["Snubnose Pistol", "Pistol", "Long Barrel Pistol", "Short Barrel Shotgun", "Shotgun", "Long Barrel Shotgun"],
    SMG: ["Subcompact SMG"],
    "Assault Rifle": ["Carbine", "Battle Rifle", "Marksman Rifle"]
  };
  for (const [auto, bases] of Object.entries(copies)) {
    for (const base of bases) assert.deepEqual(dvs(`DV ${base} (Autofire)`), dvs(family[auto]), `DV ${base} (Autofire) is ${family[auto]}`);
  }
  assert.deepEqual(dvs("DV Carbine (Autofire)").map(([, dv]) => dv), ["22", "20", "17", "20", "25"], "the book's Assault Rifle Autofire DVs");
  // The sheet's toggle takes the first name holding the table's name and "Autofire": the same DVs either way.
  assert.deepEqual(dvs("DV Pistol (Autofire)"), dvs("DV Pistol (Autofire, Machine Pistol)"));
});

test("ids are unique, folders exist and nest at most three deep", () => {
  const all = [...items.docs, ...items.folders, ...rides.docs, ...rides.folders, ...tables];
  assert.equal(new Set(all.map((d) => d._id)).size, all.length);
  for (const { docs, folders } of [items, rides]) {
    const byId = new Map(folders.map((f) => [f._id, f]));
    for (const d of [...docs, ...folders]) {
      let depth = 0;
      for (let f = d.folder; f; f = byId.get(f)?.folder) {
        assert.ok(byId.has(f), `${d.name}: folder ${f}`);
        depth++;
      }
      assert.ok(depth <= 3, `${d.name}: ${depth} deep`);
    }
  }
  const keys = items.docs.map((d) => `${d.type}|${d.name.toLowerCase()}`);
  assert.equal(new Set(keys).size, keys.length, "one item per type and name");
});

test("nothing repeats what Neon Hub's other packs already have", () => {
  const elsewhere = new Set(["street-goods", "lifestyle-2070", "fashion-2070"].flatMap((p) => load(p).filter((d) => d.system).map((d) => d.name.toLowerCase())));
  for (const d of items.docs.filter((x) => x.type !== "vehicle")) assert.ok(!elsewhere.has(d.name.toLowerCase()), d.name);
});

test("the book's 2026-12-02 rulings: what went, what changed", () => {
  const all = (type, name) => items.docs.filter((d) => d.type === type && d.name === name);
  // The street Laced drug is gone, and the four Street Goods that were Houseware: Lifestyle (2070s) keeps those.
  assert.deepEqual(items.docs.filter((d) => /\blaced\b/i.test(d.name)).map((d) => d.name), []);
  const street = load("street-goods").filter((d) => d.system).map((d) => d.name);
  for (const n of ["All-Purpose Soundproofing", "PressureTech Shower Head", "SmartOven", "Virtual Barbeque"]) assert.ok(!street.includes(n), n);
  const houseware = load("lifestyle-2070").filter((d) => d.system).map((d) => d.name);
  assert.ok(["All-Purpose Soundproofing", "PressureTech Shower Head"].every((n) => houseware.includes(n)) && houseware.some((n) => /SmartOven/.test(n)) && houseware.some((n) => /Virtual Barbeque/.test(n)));
  // Burrowing takes Shotgun Shells at 40eb, High Precision doesn't, at 100eb.
  const ammo = (kind) => items.docs.filter((d) => d.type === "ammo" && d.name.startsWith(kind));
  assert.ok(ammo("Burrowing").some((d) => d.system.variety === "shotgunShell") && ammo("Burrowing").every((d) => d.system.price.market === 40));
  assert.ok(!ammo("High Precision").some((d) => d.system.variety === "shotgunShell") && ammo("High Precision").every((d) => d.system.price.market === 100));
  // A Kerenzikov is Speedware by itself; its Boost System adds +2 Initiative while fitted.
  const [boost] = all("itemUpgrade", "Kerenzikov Boost System");
  assert.deepEqual(boost.effects.flatMap((e) => e.changes.map((c) => [c.key, c.value])), [["bonuses.initiative", "2"]]);
  assert.equal(boost.flags["cpr-neon-hub"].fittedEffects, true);
  assert.match(all("cyberware", "Kerenzikov")[0].system.description.value, /Speedware/);
  // An Ironfake keeps its base gun's type.
  const type = (n) => items.docs.find((d) => d.type === "weapon" && d.name === n)?.flags["cpr-neon-hub"].weaponType2070;
  assert.deepEqual(["Ara-Sake No-Walking", "Constant-Shootin Guns Mutiny", "Mechromatica Hurricane", "Militiatech Tycoon"].map(type), ["smart", "power", "power", "tech"]);
});

test("vehicles and ACPAs open on Neon Vehicles' sheet, and carry the older vehicle sheet's data too", () => {
  const vas = "mmutons-cyberpunk-red-vas";
  const keys = ["id", "name", "maxOccupants", "canControlWeapons", "bulletproofGlass", "glassHpMax", "skills", "statMods", "grantsTokenControl"];
  for (const a of rides.docs.filter((d) => d.flags[vas])) {
    assert.equal(a.type, "mook");
    assert.equal(a.flags.core.sheetClass, "cpr-neon-vehicles.VehicleSheet");
    assert.ok(a.flags["cpr-neon-vehicles"].vehicle.seats.length, `${a.name}: seats for Neon Vehicles`);
    const seats = a.flags[vas].positions;
    assert.ok(seats.length >= 1, a.name);
    for (const s of seats) for (const k of keys) assert.ok(k in s, `${a.name}: ${s.name} ${k}`);
    assert.equal(seats.filter((s) => s.grantsTokenControl).length, 1, `${a.name}: one driver`);
    assert.ok(a.system.derivedStats.hp.max > 0, `${a.name}: SDP or HP`);
    const ids = new Set(seats.map((s) => s.id));
    for (const i of a.items) {
      const pos = i.flags?.[vas]?.mountedPosition;
      if (pos) assert.ok(ids.has(pos), `${a.name}: ${i.name} mounted on a real seat`);
      assert.ok(i._key.startsWith(`!actors.items!${a._id}.`), `${a.name}: ${i.name} key`);
    }
  }
  const acpa = rides.docs.find((a) => a.name === "Arasaka Standard-C");
  assert.ok(acpa.items.some((i) => i.type === "weapon" && i.flags[vas]?.mountedPosition));
  assert.ok(acpa.items.some((i) => i.type === "cyberware" && i.flags[vas]?.installed));
  // Every ACPA's kit: the guns' attachments fitted, barrels on their new range table, chrome installed where CPR looks.
  for (const a of rides.docs.filter((d) => d.flags["cpr-neon-hub"]?.acpa2070)) {
    const byId = new Map(a.items.map((i) => [i._id, i]));
    const chrome = a.items.filter((i) => i.type === "cyberware");
    assert.deepEqual([...a.system.installedItems.list].sort(), chrome.map((i) => i._id).sort(), `${a.name}: chrome installed`);
    for (const g of a.items.filter((i) => i.type === "weapon")) {
      const fitted = g.system.installedItems.list.map((id) => byId.get(id));
      // (a battery gun comes with its battery in it)
      assert.ok(fitted.every((u) => u?.type === "itemUpgrade" || (u?.type === "ammo" && u.system.variety === "battery")), `${a.name}: ${g.name} fits real upgrades`);
      assert.ok(g.system.installedItems.usedSlots <= g.system.installedItems.slots, `${a.name}: ${g.name} slots`);
    }
    assert.doesNotMatch(a.system.information.description, /not in the catalog/);
  }
  const gear = (acpa) => rides.docs.find((d) => d.name === acpa).items;
  const gorgon = gear("Hydrosubsidium Neo Gorgon");
  assert.equal(gorgon.find((i) => i.name === "Microwaver").system.dvTable, "DV Long Barrel Pistol", "Long Barrel puts it on that table");
  assert.ok(gorgon.some((i) => i.name === "Techscanner (arm)"));
  const homesafe = gear("GunMart Mecha Special").find((i) => i.name === "GunMart HomeSafe");
  assert.equal(homesafe.system.installedItems.list.length, 3, "Drum Magazine, Grapple Gun Underbarrel and Shotgun Automatic Control Group");
  assert.equal(gear("Orbital Air Neo Spider").filter((i) => i.name === "Malorian Arms 3570 Hailstorm").length, 2, "×2 means two");
  const kaukaz = rides.docs.find((d) => d.name === "Kaukaz Grodno E-80");
  const gunner = kaukaz.flags[vas].positions.find((p) => p.name === "Gunner");
  assert.equal(kaukaz.items.find((i) => i.name === "Techtronika BMG-570")?.flags[vas].mountedPosition, gunner?.id, "the book's mounted BMG-570, on the gunner's seat");
  for (const n of ["Microwaver", "Shrieker", "Techtronika BMG-570", "Bodyweight Autoinjector", "Drum Magazine", "Extended Magazine", "Belt Box", "Backpack Magazine", "Rocklin Augmentics Skydrivers", "Integrated Zetatech CyberConductor"]) {
    assert.ok(items.docs.some((d) => d.name === n), `${n} is in the compendium`);
  }
  const pets = rides.docs.filter((a) => !a.flags[vas]);
  assert.equal(pets.length, 8, "the eight cyberpets");
});

test("a vehicle with an Armored Chassis has its SP: on its armor, and in both descriptions", () => {
  const printed = (html) => Number(html.match(/<strong>SP:<\/strong> (\d+)/)?.[1] ?? 0);
  const catalog = new Map(items.docs.filter((d) => d.type === "vehicle").map((d) => [d.name, d]));
  let n = 0;
  for (const a of rides.docs.filter((d) => d.flags["cpr-neon-hub"]?.vehicle2070)) {
    const armor = a.items.filter((i) => i.type === "armor");
    const sp = armor[0]?.system.bodyLocation.sp ?? 0;
    assert.ok(armor.length <= 1, `${a.name}: one armor`);
    assert.equal(printed(a.system.information.description), sp, `${a.name}: its description and its armor`);
    assert.ok(catalog.has(a.name), `${a.name}: in the Item Compendium`);
    assert.equal(printed(catalog.get(a.name).system.description.value), sp, `${a.name}: the Item Compendium's copy`);
    if (!armor.length) assert.ok(!a.items.some((i) => /Armored Chassis$/.test(i.name)), `${a.name}: an Armored Chassis and no SP`);
    else {
      assert.equal(armor[0].system.headLocation.sp, sp, a.name);
      assert.equal(armor[0].name, `${a.name} Armor (SP${sp})`);
    }
    const plates = a.items.filter((i) => i.name === "Armored Chassis").length;
    if (plates) assert.ok(sp >= 13, `${a.name}: SP ${sp}`);
    n += plates ? 1 : 0;
  }
  assert.ok(n > 50, `${n} armored`);
  for (const name of ["Chevillon Thrax 388 Jefferson", "Brennan Apollo Barghest", "Mizutani Shion ‘Coyote’", "Quadra Type-66 Avenger", "Quadra Type-66 Reaver", "Yaiba ASM-R250 Muramasa"]) {
    assert.equal(printed(catalog.get(name).system.description.value), 13, name);
  }
});

test("the launcher is the Mini-Swarm Launcher everywhere", () => {
  assert.ok(items.docs.some((d) => d.type === "weapon" && d.name.toLowerCase() === "mini-swarm launcher"));
  for (const d of [...items.docs, ...rides.docs]) assert.doesNotMatch(JSON.stringify(d), /multi-?swarm/i, d.name);
});

test("every item names its sourcebook, each book one way", () => {
  const books = new Set();
  for (const pack of ["items-2070", "fashion-2070", "lifestyle", "lifestyle-2070", "street-goods"]) {
    for (const d of load(pack).filter((x) => x._key?.startsWith("!items!"))) {
      assert.ok(d.system.sources?.length, `${pack}: ${d.name} has a source`);
      for (const s of d.system.sources) {
        assert.ok(s.book?.trim() && s.book === s.book.trim(), `${pack}: ${d.name}`);
        books.add(s.book);
      }
    }
  }
  assert.deepEqual([...books].sort(), ["CCaCH", "Core Rules (2070)", "Cyberpunk RED", "Homebrew", "Item Compendium (2070)"]);
});

test("bows load one arrow at a time, as Cyberpunk RED's do; arrows are the system's", () => {
  const folderOf = (d) => items.folders.find((f) => f._id === d.folder)?.name;
  const bows = items.docs.filter((d) => d.type === "weapon" && d.system.weaponType === "bow");
  const magazineBows = ["Centurian Essentials Rocket-Slinger", "Darra Polytechnic Wasp", "Everest Ventureware WIP Crossbow", "Hush (Nightjar's Crossbow)", "Kang Tao Xiezi",
    "Midnight Arms Twin Fang", "Militech M-44 Orion", "Tsunami Arms Hachi"];
  for (const b of bows) {
    assert.deepEqual(b.system.ammoVariety, ["arrow"], b.name);
    if (magazineBows.includes(b.name)) assert.ok(b.system.magazine.max > 1, `${b.name}: its own magazine`);
    else {
      assert.equal(b.system.magazine.max, 1, `${b.name}: one arrow`);
      assert.match(b.system.description.value, /nocked as part of the Attack action/, b.name);
    }
  }
  const arrows = items.docs.filter((d) => d.type === "ammo" && d.system.variety === "arrow");
  for (const core of ["Basic", "Armor-Piercing", "Biotoxin", "Expansive", "Incendiary", "Poison", "Rubber", "Sleep"]) {
    const a = arrows.find((d) => d.name === `Arrow (${core})`);
    assert.ok(a, `Arrow (${core})`);
    assert.match(a.img, /^systems\/cyberpunk-red-core\/icons\/compendium\/ammo\/bow_.+\.svg$/, `${a.name}: the system's icon`);
  }
  for (const a of arrows) {
    assert.match(a.name, /^Arrow \(.+\)$/);
    // "each" on the card: one at a time
    const singly = ["Arrow (Improved Smart)", "Arrow (Harpoon)", "Arrow (Hypo)"].includes(a.name);
    assert.equal(a.system.amount, singly ? 1 : 10, `${a.name}: how it's sold`);
    assert.equal(folderOf(a), "Arrows", a.name);
    if (a.img.startsWith("modules/")) assert.ok(existsSync(path.join(root, a.img.replace("modules/cpr-neon-hub/", ""))), a.img);
  }
  assert.ok(!items.docs.some((d) => / \/ /.test(d.name) && d.type === "ammo"), "no arrow / bullet hybrids");
  assert.ok(!arrows.some((d) => /Improved Smart Ammunition/.test(d.name)), "arrows use Improved Smart Arrows");
  const dmg = (n) => arrows.find((d) => d.name === `Arrow (${n})`).system.overrides.damage;
  assert.deepEqual([dmg("Poison").mode, dmg("Poison").value], ["set", "2d6"]);
  assert.deepEqual([dmg("Sleep").mode, dmg("Sleep").value], ["set", "0"]);
  assert.equal(dmg("Basic").mode, "none");
});

test("only Basic ammo is typed basic; kinds the system has no type for are special", () => {
  for (const d of items.docs.filter((x) => x.type === "ammo")) {
    // A battery is no kind of ammunition; typed basic, it loads like a magazine of it.
    if (d.system.type === "basic" && d.system.variety !== "battery") assert.match(d.name, /\bBasic\b/i, `${d.name} isn't Basic ammo`);
  }
  const explosive = items.docs.find((d) => d.name === "Arrow (Explosive)");
  assert.equal(explosive.system.type, "special");
  assert.equal(items.docs.find((d) => d.name === "Arrow (Basic)").system.type, "basic");
});

test("grenades throw the way Cyberpunk RED throws them: grenade ammo loaded into a Thrown Weapon", () => {
  const folderOf = (d) => items.folders.find((f) => f._id === d.folder)?.name;
  const thrown = items.docs.find((d) => d.name === "Thrown Weapon");
  assert.equal(thrown.system.weaponType, "thrownWeapon");
  assert.equal(thrown.system.weaponSkill, "Athletics");
  assert.deepEqual(thrown.system.ammoVariety, ["grenade"]);
  assert.equal(thrown.system.magazine.max, 1);
  assert.equal(thrown.system.dvTable, "DV Thrown Weapon");
  assert.equal(folderOf(thrown), "Grenades");
  const nades = items.docs.filter((d) => d.type === "ammo" && d.system.variety === "grenade");
  for (const core of ["Armor-Piercing", "Biotoxin", "EMP", "Flashbang", "Incendiary", "Poison", "Sleep", "Smoke", "Teargas"]) {
    assert.ok(nades.some((d) => d.name === `Grenade (${core})`), `the system's Grenade (${core})`);
  }
  for (const d of nades) {
    assert.match(d.name, /^Grenade \(.+\)$/);
    assert.equal(folderOf(d), "Grenades", d.name);
    assert.match(d.img, /^modules\/cpr-neon-hub\/assets\/items\/grenades\/.+\.svg$/, d.name);
    assert.ok(existsSync(path.join(root, d.img.replace("modules/cpr-neon-hub/", ""))), `${d.img} exists`);
    assert.ok(["none", "set"].includes(d.system.overrides.damage.mode), d.name);
  }
  const dmg = (n) => nades.find((d) => d.name === `Grenade (${n})`).system.overrides.damage;
  assert.deepEqual([dmg("Flashbang").mode, dmg("Flashbang").value], ["set", "0"], "a flashbang does no damage");
  assert.deepEqual([dmg("Poison").mode, dmg("Poison").value], ["set", "2d6"]);
  assert.equal(dmg("Armor-Piercing").mode, "none", "AP throws for the Thrown Weapon's 6d6");
  assert.ok(!nades.some((d) => /Adapter Kit/.test(d.name)), "the adapter kits aren't grenades to load");
});

test("every ride has its own art; vehicles and ACPAs a top-down token, cyberpets a round one", () => {
  const exists = (src) => existsSync(path.join(root, src.replace("modules/cpr-neon-hub/", "")));
  for (const a of rides.docs) {
    assert.match(a.img, /^modules\/cpr-neon-hub\/assets\/art\/rides\/.+\.webp$/, a.name);
    assert.ok(exists(a.img), `${a.img} exists`);
    const t = a.prototypeToken;
    if (a.flags["mmutons-cyberpunk-red-vas"]) {
      assert.match(t.texture.src, /\/assets\/art\/tokens\/.+\.webp$/, `${a.name}: top-down token`);
      assert.ok(exists(t.texture.src), `${t.texture.src} exists`);
      assert.equal(t.ring.enabled, false);
      assert.ok([1, 2, 3, 5].includes(t.width) && t.width === t.height, `${a.name}: ${t.width}x${t.height}`);
    } else {
      assert.equal(t.texture.src, a.img.replace("/art/rides/", "/art/ring/"), `${a.name}: its art cropped into a round token`);
      assert.ok(exists(t.texture.src), `${t.texture.src} exists`);
      assert.equal(t.ring.enabled, false, a.name);
    }
  }
  assert.equal(rides.docs.find((a) => a.name === "Arasaka Kujira Supercarrier")?.prototypeToken.width, 5);
  assert.equal(rides.docs.find((a) => a.name === "Dayton M405 AdZep")?.prototypeToken.width, 5, "airships are 5x5");
});

test("the Martial Arts Forms: a Skill and a weapon each, as Cyberpunk RED's own Martial Arts", () => {
  const skills = items.docs.filter((d) => d.type === "skill");
  assert.equal(skills.length, 34);
  for (const sk of skills) {
    assert.match(sk.name, /^Martial Arts \(.+\)$/);
    assert.deepEqual([sk.system.stat, sk.system.category, sk.system.difficulty, sk.system.skillType], ["dex", "fightingSkills", "difficult", "martialArt"]);
    assert.ok(sk.system.description.value.includes("Special Moves"), sk.name);
    const w = items.docs.find((d) => d.type === "weapon" && d.name === sk.name);
    assert.ok(w, `${sk.name}: weapon`);
    assert.deepEqual([w.system.weaponType, w.system.weaponSkill, w.system.rof, w.system.unarmedAutomaticCalculation, w.system.ignoreArmorPercent],
      ["martialArts", sk.name, 2, true, 50]);
    assert.equal(w.img, sk.img);
    assert.equal(w.effects.length, 0, `${w.name}: no effects read from its text`);
  }
});

test("Range Table Modifications: one upgrade per option, on a table the DV pack has", async () => {
  const { FAMILIES, rangeModOf } = await import("../scripts/items/range-mods.js");
  const names = new Set(tables.map((t) => t.name));
  const mods = items.docs.filter((d) => d.flags["cpr-neon-hub"]?.rangeMod?.table);
  assert.equal(mods.length, 15, "every barrel, choke, limbs and tube in the book");
  const folder = items.folders.find((f) => f.name === "Range Table Modifications");
  for (const m of mods) {
    const f = m.flags["cpr-neon-hub"].rangeMod;
    assert.ok(names.has(f.table), `${m.name}: ${f.table} is a DV table`);
    assert.equal(m.type, "itemUpgrade");
    assert.equal(m.system.type, "weapon");
    assert.equal(m.system.size, 0, `${m.name}: slotless`);
    assert.equal(m.system.price.market, 100);
    assert.equal(m.folder, folder._id);
    assert.equal(m.system.sources[0].book, "Item Compendium (2070)");
    assert.ok(f.tables.includes(f.table), `${m.name}: it fits a weapon already on its own table`);
    assert.ok(f.tables.filter((t) => !t.includes("-") && !t.includes("(") && !t.includes("&")).every((t) => names.has(t)), `${m.name}: fits real tables`);
    assert.ok(m.name.toLowerCase().startsWith(f.option.toLowerCase()), `${m.name} is named for its option`);
    // The runtime's copy (for older copies named "Range Table Modification (…)") says the same.
    const fam = FAMILIES[f.family];
    assert.equal(fam.options[f.option.toLowerCase()], f.table, `${m.name}: FAMILIES agrees`);
    assert.deepEqual([...fam.tables].sort(), [...f.tables].sort(), `${f.family}: same tables`);
    assert.deepEqual([...fam.types].sort(), [...f.weaponTypes].sort(), `${f.family}: same types`);
    assert.deepEqual(rangeModOf(m)?.table, f.table);
  }
  assert.equal(Object.values(FAMILIES).reduce((n, f) => n + Object.keys(f.options).length, 0), 15);
  const legacy = items.docs.find((d) => d._id === "41W3vK7wPWLASt1y");
  assert.equal(legacy.name, "Range Table Modification", "the book's entry keeps its id and name, for worlds that link it");
  assert.deepEqual(legacy.flags["cpr-neon-hub"].rangeMod, { legacy: true });
  assert.deepEqual(rangeModOf(legacy), { legacy: true, name: legacy.name });
  assert.equal(items.docs.find((d) => d.name === "Magnum Opus Howitzer").flags["cpr-neon-hub"].noRangeMod, true, "the book bars it");
});

test("ACPA guns carry their barrel as the option's own upgrade, with the table they came off", () => {
  let n = 0;
  for (const a of rides.docs.filter((d) => d.flags["cpr-neon-hub"]?.acpa2070)) {
    const byId = new Map(a.items.map((i) => [i._id, i]));
    for (const g of a.items.filter((i) => i.type === "weapon")) {
      const mods = g.system.installedItems.list.map((id) => byId.get(id)).filter((u) => u?.flags["cpr-neon-hub"]?.rangeMod);
      assert.ok(mods.length <= 1, `${a.name}: ${g.name} one at a time`);
      assert.ok(!g.system.installedItems.list.map((id) => byId.get(id)).some((u) => /^Range Table Modification/.test(u.name)), `${a.name}: no old generic entry`);
      if (!mods.length) continue;
      n++;
      assert.equal(g.system.dvTable, mods[0].flags["cpr-neon-hub"].rangeMod.table, `${a.name}: ${g.name} on its barrel's table`);
      assert.ok(mods[0].flags["cpr-neon-hub"].rangeMod.tables.includes(g.flags["cpr-neon-hub"].dvTableBase), `${a.name}: ${g.name} saved the table it fits on`);
    }
  }
  assert.ok(n >= 4, `${n} ACPA guns with a barrel`);
});

test("Autofire attachments say what they do, in step with the runtime's copy, and the ACPAs' guns carry it", async () => {
  const { BY_NAME, AF } = await import("../scripts/items/autofire-mods.js");
  const flagged = items.docs.filter((d) => d.flags["cpr-neon-hub"]?.autofireMod);
  assert.deepEqual(flagged.map((d) => d.name).sort(), Object.keys(BY_NAME).sort());
  for (const d of flagged) assert.deepEqual(d.flags["cpr-neon-hub"].autofireMod, BY_NAME[d.name], d.name);
  const names = new Set(tables.map((t) => t.name));
  for (const f of Object.values(BY_NAME)) if (f.table) assert.ok(names.has(f.table), `${f.table} is a DV table`);
  const smg4 = items.docs.find((d) => d._id === "OTDq5FkucYwZSLfT");
  assert.equal(smg4.name, "SMG Cyclic Internals (SMG 4)", "the book's entry keeps its id, as the SMG 4 option");
  assert.ok(items.docs.some((d) => d.name === "SMG Cyclic Internals (Machine Pistol 4)"));
  const gun = (acpa, name) => rides.docs.find((d) => d.name === acpa).items.find((i) => i.name === name);
  const dancer = gun("Sanroo Hello Cutie Pwr-Up BigSuit", "Hello Cutie Pwr-Up Happy Dancer");
  assert.equal(dancer.system.fireModes.autoFire, 4, "the book's cyclic internals (Machine Pistol 4)");
  assert.equal(dancer.flags["cpr-neon-hub"].autofireTable, AF.mp);
  assert.deepEqual(dancer.flags["cpr-neon-hub"].autofireBase, { autoFire: 3, suppressiveFire: true, table: null });
  const homesafe = gun("GunMart Mecha Special", "GunMart HomeSafe");
  assert.equal(homesafe.system.fireModes.autoFire, 3, "a Poor shotgun with the control group: Machine Pistol 3");
  assert.equal(homesafe.flags["cpr-neon-hub"].autofireTable, AF.mp);
});

test("burst attachments and the 20-round guns say what their bursts spend", async () => {
  const { BURST_BY_NAME } = await import("../scripts/items/burst-rounds.js");
  const flagged = items.docs.filter((d) => d.flags["cpr-neon-hub"]?.burstMod);
  assert.deepEqual(flagged.map((d) => d.name).sort(), Object.keys(BURST_BY_NAME).sort());
  for (const d of flagged) assert.deepEqual(d.flags["cpr-neon-hub"].burstMod, BURST_BY_NAME[d.name], d.name);
  const twenty = items.docs.filter((d) => d.flags["cpr-neon-hub"]?.autofireRounds).map((d) => d.name).sort();
  assert.deepEqual(twenty, ["Militech EX-75 IronWind", "Militech Mk. 31 HMG", "Militiatech N32 Huge-Man-Gun"]);
  assert.ok(items.docs.filter((d) => d.flags["cpr-neon-hub"]?.autofireRounds).every((d) => d.flags["cpr-neon-hub"].autofireRounds === 20));
});

test("weapons: an EQ class is Excellent, every gun has a Skill, and a melee weapon's icon is what it is", () => {
  const weapons = items.docs.filter((d) => d.type === "weapon");
  const skills = new Set(["Handgun", "Shoulder Arms", "Heavy Weapons", "Archery", "Autofire", "Melee Weapon", "Brawling", "Athletics", "Pilot Air Vehicle"]);
  for (const w of weapons) {
    assert.ok(skills.has(w.system.weaponSkill) || w.system.weaponSkill.startsWith("Martial Arts ("), `${w.name}: ${w.system.weaponSkill}`);
    const cls = /<strong>Class:<\/strong> ([^<]*)/.exec(w.system.description.value)?.[1] ?? "";
    if (/\bEQ\b|Excellent/.test(cls)) {
      assert.equal(w.system.quality, "excellent", w.name);
      assert.ok(w.system.attackmod >= 1, `${w.name} +1 to attacks`);
    }
  }
  const by = (name) => weapons.find((w) => w.name === name);
  assert.match(by("Fang (Kurt Hansen’s Knife)").img, /CombatKnife_excellent_iconic\.svg$/);
  assert.match(by("Arasaka Murasame Katana").img, /Sword/);
  assert.match(by("Electric Baton").img, /StunBaton/);
  assert.match(by("Repurposed Sledgehammer").img, /Sledgehammer/);
  assert.equal(by("Wild Dog (Kurt’s Lmg)").system.weaponSkill, "Autofire");
  for (const w of weapons) if (w.img.startsWith("modules/")) assert.ok(existsSync(path.join(root, w.img.replace("modules/cpr-neon-hub/", ""))), w.img);
});

test("chrome that is a weapon is one on the sheet: Mantis Blade, Gorilla Arm, Wolvers and the rest", () => {
  const chrome = (name) => items.docs.find((d) => d.type === "cyberware" && d.name === name);
  // (A Corpochrome model is one as its base piece is: corpochrome.test.mjs.)
  const own = items.docs.filter((d) => !d.flags["cpr-neon-hub"]?.corpochrome);
  assert.equal(own.filter((d) => d.type === "cyberware" && d.system.isWeapon).length, 22);
  // Four of them are guns, loaded like any other (CPR installs the ammo in them): a Popup Shotgun, a Popup Net Launcher,
  // a Popup Grenade Launcher and a Projectile Launch System.
  assert.deepEqual(own.filter((d) => d.type === "cyberware" && d.system.isWeapon && d.system.isRanged && !d.system.isFoundational).map((d) => d.name).sort(),
    ["Popup Grenade Launcher", "Popup Net Launcher", "Popup Shotgun", "Projectile Launch System"]);
  // "One-handed launcher, 1 grenade": the Weapons chapter's Grenade Launcher, one in the tube.
  const gl = items.docs.find((d) => d.type === "weapon" && d.name === "Grenade Launcher").system;
  const pgl = chrome("Popup Grenade Launcher").system;
  assert.deepEqual([pgl.weaponType, pgl.weaponSkill, pgl.damage, pgl.dvTable, pgl.ammoVariety, pgl.magazine.max, pgl.handsReq, pgl.rof, pgl.concealable.concealable],
    [gl.weaponType, gl.weaponSkill, gl.damage, gl.dvTable, gl.ammoVariety, 1, 1, 1, true]);
  // "One-shot palm launcher: Rocket Launcher or Grenade Launcher by ammo".
  const rl = items.docs.find((d) => d.type === "weapon" && d.name === "Rocket Launcher").system;
  const pls = chrome("Projectile Launch System");
  assert.deepEqual([pls.system.weaponSkill, pls.system.magazine.max, pls.system.ammoVariety, pls.system.handsReq], ["Heavy Weapons", 1, ["grenade", "rocket"], 1]);
  assert.deepEqual(pls.flags["cpr-neon-hub"].byAmmo, {
    grenade: { weaponType: gl.weaponType, damage: gl.damage, dvTable: gl.dvTable },
    rocket: { weaponType: rl.weaponType, damage: rl.damage, dvTable: rl.dvTable }
  });
  for (const n of ["Popup Grenade Launcher", "Projectile Launch System"]) assert.ok(chrome(n).system.installedItems.allowedTypes.includes("ammo"), n);
  // A Launch Capacity Override makes either hold 5.
  const lco = items.docs.find((d) => d.type === "itemUpgrade" && d.name === "Launch Capacity Override").system.modifiers.magazine;
  assert.deepEqual([lco.type, pgl.magazine.max + lco.value, pls.system.magazine.max + lco.value], ["modifier", 5, 5]);
  assert.deepEqual([chrome("Popup Shotgun").system.weaponType, chrome("Popup Shotgun").system.damage, chrome("Popup Shotgun").system.magazine.max, chrome("Popup Shotgun").system.dvTable,
    chrome("Popup Shotgun").system.ammoVariety], ["shotgun", "5d6", 2, "DV Shotgun", ["shotgunShell", "shotgunSlug"]]);
  assert.deepEqual([chrome("Popup Net Launcher").system.damage, chrome("Popup Net Launcher").system.magazine.max, chrome("Popup Net Launcher").system.dvTable, chrome("Popup Net Launcher").system.weaponSkill],
    ["0", 1, "DV Shotgun (Slug)", "Shoulder Arms"]);
  for (const n of ["Popup Shotgun", "Popup Net Launcher"]) assert.ok(chrome(n).system.installedItems.allowedTypes.includes("ammo"), n);
  assert.deepEqual([chrome("Mantis Blade").system.weaponType, chrome("Mantis Blade").system.damage, chrome("Mantis Blade").system.rof,
    chrome("Mantis Blade").system.quality, chrome("Mantis Blade").system.attackmod], ["heavyMelee", "3d6", 2, "excellent", 1]);
  assert.equal(chrome("Gorilla Arm").system.weaponSkill, "Brawling");
  assert.deepEqual([chrome("Wolvers").system.damage, chrome("Wolvers").system.rof, chrome("Wolvers").system.weaponSkill], ["3d6", 2, "Melee Weapon"]);
  assert.equal(chrome("Subdermal Armor").system.isWeapon, false);
});

test("what the mook blocks carry is in the catalog: Interface RED gear, bodysculpting, the Nobunaga's rounds, the base vehicle classes", () => {
  const by = (type, name) => items.docs.find((d) => d.type === type && d.name === name);
  assert.equal(by("gear", "Ion Cuffs").system.price.market, 500);
  assert.match(by("gear", "Ion Cuffs").img, /handcuffs\.svg$/);
  assert.equal(by("gear", "Smart Ears").system.price.market, 1000);
  assert.equal(by("gear", "Dog Tags").system.price.market, 10);
  const warp = by("drug", "Timewarp");
  assert.deepEqual(warp.effects.flatMap((e) => e.changes.map((c) => [c.key, c.value])), [["bonuses.initiative", "3"]]);
  const rounds = by("ammo", "Nobunaga Rifle Ammunition");
  assert.deepEqual([rounds.system.variety, rounds.system.type, rounds.system.amount, rounds.system.price.market], ["rifle", "armorPiercing", 10, 500]);
  const sculpt = by("cyberware", "Exotic Bodysculpting");
  assert.deepEqual([sculpt.system.type, sculpt.system.humanityLoss.static, sculpt.system.size], ["fashionware", 14, 0]);
  assert.equal(by("cyberware", "Standard Bodysculpting").system.humanityLoss.static, 0);
  const classes = items.docs.filter((d) => d.type === "vehicle" && items.folders.find((f) => f._id === d.folder)?.name === "Base Classes");
  assert.equal(classes.length, 14);
  const bike = by("vehicle", "Roadbike");
  assert.deepEqual([bike.system.sdp, bike.system.seats, bike.system.speedCombat, bike.system.price.market], [35, 2, 20, 20000]);
  assert.ok(!rides.docs.some((a) => a.name === "Roadbike"), "a class has no ride of its own");
});

test("Deep Dive gear: the rigs carry their numbers, the old chair and the Drug Lab are gone", () => {
  const find = (type, name) => items.docs.find((d) => d.type === type && d.name === name);
  const named = (name) => items.docs.filter((d) => d.name === name);
  const RIGS = {
    "Ice Bath": ["iceBath", 0, 60, 0, 1], "Ntech Basic Netrunner Chair": ["ntechBasic", 1, 180, 0, 1], "Chrome Surfer One Seater": ["chromeSurfer", 2, 360, 1, 2],
    "Turbo Magnum Mobility Chair": ["turboMagnum", 2, 240, 1, 1], "Bounty Hunter Lounger": ["bountyHunter", 3, 360, 0, 1], "Safety Seat RED": ["safetySeat", 2, 480, 1, 1],
    "System Admin's Secret": ["sysAdmin", 0, 720, 3, 2], "Digital Ghost": ["digitalGhost", 2, 480, 0, 2], "Soul Eater Seat": ["soulEater", 3, 480, 1, 2],
    "Paladin Defensive Model": ["paladin", 2, 600, 2, 1], "Wayfinder Familiar": ["wayfinder", 3, 600, 1, 1], "Musashi Ronin": ["musashi", 3, 600, 2, 2],
    "World Strider Premium": ["worldStrider", 5, 720, 1, 2], "Messiah Black": ["messiahBlack", 4, 1440, 2, 3], "Immersion Cradle": ["cradle", 5, null, 3, 3]
  };
  const rigs = items.docs.filter((d) => d.flags["cpr-neon-hub"].diveRig);
  assert.deepEqual(rigs.map((d) => d.name).sort(), Object.keys(RIGS).sort());
  for (const d of rigs) {
    const [special, range, safeMinutes, slots, decks] = RIGS[d.name];
    assert.equal(d.type, "gear", d.name);
    assert.deepEqual(d.flags["cpr-neon-hub"].diveRig, { range, safeMinutes, slots, decks, special }, d.name);
  }
  assert.equal(find("gear", "Ice Bath").system.price.market, 10);
  assert.equal(find("gear", "Ntech Basic Netrunner Chair").system.price.market, 500);
  assert.equal(find("gear", "Messiah Black").system.price.market, 18000);

  for (const [name, cost] of [["Long Distance Link", 500], ["Long Distance Link, Professional", 1000], ["Biolock", 500], ["Biomon Support", 1000]]) {
    const hw = find("itemUpgrade", name);
    assert.ok(hw, name);
    assert.equal(hw.system.type, "cyberdeck", `${name} is deck Hardware`);
    assert.equal(hw.system.size, 1, name);
    assert.equal(hw.system.price.market, cost, name);
    assert.equal(named(name).length, 1, `${name}: once, as Hardware`);
  }
  const hydra = find("cyberdeck", "Microtech Hydra");
  assert.equal(hydra.system.installedItems.slots, 5);
  assert.deepEqual(hydra.system.installedItems.allowedTypes, ["itemUpgrade", "program"]);
  const focus = find("program", "Hyperfocus");
  assert.deepEqual([focus.system.class, focus.system.atk, focus.system.def, focus.system.rez, focus.system.price.market], ["booster", 0, 0, 7, 100]);
  assert.equal(named("Hyperfocus").length, 1);
  const uplink = find("itemUpgrade", "Satellite Uplink");
  assert.equal(uplink.system.type, "cyberware");
  assert.equal(uplink.system.price.market, 10000);
  assert.match(uplink.system.description.value, /C-Link Socket/);
  const immuno = find("drug", "Immunosuppressant");
  assert.equal(immuno.system.price.market, 500);
  assert.match(immuno.system.description.value, /Pharmaceutical/);

  for (const gone of ["Netrunning Chair", "Metal Pot", "High School Chemistry Kit", "Standard Chemistry Kit", "Biotechnica Mobile Lab Tower", "Chemical Simplifier",
    "Fabrication Station", "Distillation Station", "Synthesis ingredients", "Drug recipe"]) assert.equal(named(gone).length, 0, `${gone} is gone`);
  assert.ok(!items.folders.some((f) => f.name === "Drug Lab"), "and so is its folder");
});

test("Cyberchairs: gear that sets MOVE to 5 while equipped, as the system's own; the Turbo Magnum is one too", () => {
  const chair = (name) => items.docs.find((d) => d.type === "gear" && d.name === name);
  for (const [name, cost] of [["Mercurius Cyberchair", 100], ["Spider Cyberchair", 1000], ["Turbo Magnum Mobility Chair", 2500]]) {
    const d = chair(name);
    assert.ok(d, name);
    assert.deepEqual([d.system.price.market, d.system.usage, d.system.equipped], [cost, "equipped", "owned"], name);
    assert.equal(d.img, "modules/cpr-neon-hub/assets/items/gear/cyberchair.svg", name);
    assert.equal(d.effects.length, 1, name);
    const fx = d.effects[0];
    assert.deepEqual(fx.changes, [{ key: "system.stats.move.value", mode: 5, value: "5", priority: null }], `${name}: MOVE is set to 5, not added to`);
    assert.deepEqual([fx.transfer, fx.disabled, fx.flags["cyberpunk-red-core"].changes.cats], [true, false, { 0: "stat" }], name);
    assert.equal(fx._key, `!items.effects!${d._id}.${fx._id}`, name);
    assert.deepEqual(d.flags["cpr-neon-hub"].cyberchair, { move: 5 }, name);
  }
  // the Spider's cyberlimb options are text: Cyberpunk RED can't install chrome into gear
  const spider = chair("Spider Cyberchair");
  assert.match(spider.system.description.value, /4 cyberlimb options/);
  assert.ok(!spider.system.installedItems && !spider.flags["cpr-neon-hub"].holder);
  assert.match(chair("Turbo Magnum Mobility Chair").system.description.value, /Mercurius Cyberchair/);
  assert.equal(chair("Turbo Magnum Mobility Chair").flags["cpr-neon-hub"].diveRig.special, "turboMagnum", "and still a Deep Dive rig");
});
