import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { companionChanges } from "../scripts/items/chrome-armor.js";
import { emptyGuns } from "../tools/loaded-guns.mjs";
import { statWith, unlessMet, unlessOf } from "../scripts/items/conditional-effects.js";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const dir = path.join(root, "packs/_source/mooks-2070");
const docs = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")));
const all = docs.filter((d) => d.type === "mook");
const mooks = all.filter((d) => d.flags["cpr-neon-hub"]?.mook2070);
const drones = all.filter((d) => d.flags["cpr-neon-hub"]?.drone2070);
const company = all.filter((d) => d.flags["cpr-neon-hub"]?.companyDrone); // an Exec's Drone Team Members (Core Rules ch.04)
const team = all.filter((d) => d.flags["cpr-neon-hub"]?.teamMember); // an Exec's Team Members, one per job (Core Rules ch.04)
const folders = docs.filter((d) => d._key?.startsWith("!folders!"));
const file = (src) => path.join(root, src.replace("modules/cpr-neon-hub/", ""));
const own = (m) => !!m.flags["cpr-neon-hub"].mook2070.own; // Neon Hub's own stat blocks (data/mooks_own.json)
const blocks = [...JSON.parse(readFileSync(path.join(root, "tools/gen/data/mooks.json"), "utf8")),
  ...JSON.parse(readFileSync(path.join(root, "tools/gen/data/mooks_own.json"), "utf8")).mooks];
const STATS = ["int", "ref", "dex", "tech", "cool", "will", "move", "body", "emp"];

/**
 * A mook's STATs as it plays: its own numbers with its items' effects, the way Cyberpunk RED and Neon Hub apply them
 * (an effect counts while it's on, its item is in use, and a penalty that waits on a threshold isn't met).
 */
function played(m) {
  const held = new Set([...(m.system.installedItems?.list ?? []), ...m.items.flatMap((i) => i.system.installedItems?.list ?? [])]);
  const off = (i) => (i.system.usage === "installed" ? !held.has(i._id) : i.system.usage === "equipped" ? i.system.equipped !== "equipped"
    : i.system.usage === "carried" ? i.system.equipped === "owned" : false);
  const changes = (key, skip = () => false) => m.items.filter((i) => !off(i) && !skip(i)).flatMap((i) => (i.effects ?? []).filter((e) => !e.disabled)
    .flatMap((e) => e.changes.filter((c, n) => c.key === key && !e.flags?.["cyberpunk-red-core"]?.changes?.situational?.[n]?.isSituational)));
  const stat = (k, skip) => statWith(m.system.stats[k]?.value ?? 0, changes(`system.stats.${k}.value`, skip));
  const skillBase = (name) => {
    const s = m.items.find((i) => i.type === "skill" && i.name.toLowerCase() === name.toLowerCase());
    return s ? stat(s.system.stat, (i) => !!unlessOf(i) && (!!unlessOf(i).skill || met(i))) + s.system.level : 0;
  };
  const met = (i) => !!unlessOf(i) && unlessMet(unlessOf(i), { fbc: false, body: stat("body", (x) => !!unlessOf(x)), skillBase });
  return Object.fromEntries(STATS.map((k) => [k, stat(k, met)]));
}

test("the Mook Pack has Corgo's 128 mooks in 20 factions, Neon Hub's own 8 in 2 more, the 29 drones and the 4 company Drones", () => {
  assert.equal(mooks.length, 136);
  assert.equal(mooks.filter(own).length, 8);
  assert.deepEqual([...new Set(mooks.filter(own).map((m) => m.flags["cpr-neon-hub"].mook2070.faction))].sort(), ["Combat Cab", "REO Meatwagon"]);
  assert.equal(drones.length, 29);
  assert.equal(company.length, 4);
  assert.equal(team.length, 5);
  assert.equal(all.length, mooks.length + drones.length + company.length + team.length);
  assert.equal(folders.length, 25);
  for (const m of all) assert.ok(folders.some((f) => f._id === m.folder), `${m.name} is in a folder`);
  assert.equal(new Set(all.map((m) => m.name)).size, all.length, "names are unique");
});

/** What tools/gen/data/mook_art.json gives a mook, by its _id or its name; Foundry's default image for the rest. */
const DEFAULT_ART = "icons/svg/mystery-man.svg";
const art = Object.fromEntries(Object.entries(JSON.parse(readFileSync(path.join(root, "tools/gen/data/mook_art.json"), "utf8"))).filter(([k]) => !k.startsWith("_")));

test("every mook, drone and Team Member has Foundry's default portrait and token, unless mook_art.json gives it its own", () => {
  assert.equal(all.length, 174);
  for (const m of all) {
    const own = art[m._id] ?? art[m.name] ?? {};
    const src = (p) => (p ? `modules/cpr-neon-hub/${p}` : DEFAULT_ART);
    assert.equal(m.img, src(own.img), `${m.name}: portrait`);
    assert.deepEqual(m.prototypeToken.texture, { src: src(own.token) }, `${m.name}: token, with no scale or offset of its own`);
    assert.deepEqual(m.prototypeToken.ring, { enabled: false }, `${m.name}: no dynamic ring`);
    assert.doesNotMatch(m.system.information.description, /fan art/, `${m.name}: no credit for art it doesn't have`);
  }
  for (const m of mooks) assert.equal(m.prototypeToken.actorLink, false, "spawned mooks are unlinked");
});

test("mook_art.json names mooks in the pack and files in assets/art/mooks-own", () => {
  for (const [who, own] of Object.entries(art)) {
    assert.ok(all.some((m) => m._id === who || m.name === who), `${who} is in the pack`);
    for (const p of [own.img, own.token].filter(Boolean)) {
      assert.match(p, /^assets\/art\/mooks-own\/[^/]+$/, who);
      assert.ok(existsSync(path.join(root, p)), `${p} exists`);
    }
  }
});

test("mook_art.py: a mook in the table gets its art, a missing file stays the default, and taking it out undoes it", (t) => {
  if (spawnSync("python3", ["--version"]).status !== 0) return t.skip("no python3");
  const tmp = mkdtempSync(path.join(tmpdir(), "mook-art-"));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const pack = path.join(tmp, "packs/_source/mooks-2070");
  for (const d of [pack, path.join(tmp, "tools/gen/data"), path.join(tmp, "assets/art/mooks-own")]) mkdirSync(d, { recursive: true });
  const names = ["Kurt Hansen", "Melissa Rory"];
  for (const n of names) writeFileSync(path.join(pack, `mook_${n}.json`), JSON.stringify(all.find((m) => m.name === n)));
  const run = (table) => {
    writeFileSync(path.join(tmp, "tools/gen/data/mook_art.json"), JSON.stringify(table));
    const r = spawnSync("python3", ["-I", "-B", path.join(root, "tools/gen/mook_art.py"), tmp], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    return [r.stdout, ...names.map((n) => JSON.parse(readFileSync(path.join(pack, `mook_${n}.json`), "utf8")))];
  };
  writeFileSync(path.join(tmp, "assets/art/mooks-own/kurt.webp"), "");
  const melissa = all.find((m) => m.name === "Melissa Rory");
  const [out, kurt, other] = run({ "Kurt Hansen": { img: "assets/art/mooks-own/kurt.webp", token: "assets/art/mooks-own/gone.webp" },
    [melissa._id]: { token: "assets/art/mooks-own/kurt.webp" } });
  assert.equal(kurt.img, "modules/cpr-neon-hub/assets/art/mooks-own/kurt.webp");
  assert.equal(kurt.prototypeToken.texture.src, DEFAULT_ART);
  assert.match(out, /no file assets\/art\/mooks-own\/gone\.webp/);
  assert.equal(other.img, DEFAULT_ART);
  assert.equal(other.prototypeToken.texture.src, "modules/cpr-neon-hub/assets/art/mooks-own/kurt.webp", "by its _id");
  const [, back] = run({});
  assert.equal(back.img, DEFAULT_ART);
});

test("Sasquatch: Combat Cab's boss, Moto 10 and a Drive Land Vehicle base of 20", () => {
  const s = mooks.find((m) => m.name === "Sasquatch");
  assert.equal(s.flags["cpr-neon-hub"].mook2070.faction, "Combat Cab");
  assert.match(s.system.information.notes, /Nomad: Moto 10/);
  const drive = s.items.find((i) => i.type === "skill" && i.name === "Drive Land Vehicle");
  assert.equal(s.system.stats.ref.value + drive.system.level, 20);
});

test("mooks carry the core Skills, the core cyberware containers and their attacks", () => {
  for (const m of all) {
    const skills = m.items.filter((i) => i.type === "skill");
    assert.ok(skills.length >= 63, `${m.name}: ${skills.length} skills`);
    for (const c of ["Internal (7 Option Slots)", "External (7 Option Slots)", "Fashionware (7 Option Slots)"]) {
      assert.ok(m.items.some((i) => i.name === c), `${m.name} has ${c}`);
    }
    if (!m.flags["cpr-neon-hub"].drone2070 && !m.flags["cpr-neon-hub"].companyDrone) assert.ok(m.items.some((i) => i.type === "weapon" || i.system.isWeapon), `${m.name} has an attack`);
    assert.ok(m.system.derivedStats.hp.max > 0);
    const ids = new Set(m.items.map((i) => i._id));
    assert.equal(ids.size, m.items.length, `${m.name}: embedded ids are unique`);
    for (const id of m.system.installedItems.list) assert.ok(ids.has(id), `${m.name}: installed ${id} is embedded`);
    for (const i of m.items) for (const id of i.system.installedItems?.list ?? []) assert.ok(ids.has(id), `${m.name}: ${i.name} holds ${id}`);
  }
});

test("a mook with grenades has a Thrown Weapon, loaded with one", () => {
  let n = 0;
  for (const m of mooks) {
    const nades = m.items.filter((i) => i.type === "ammo" && i.system.variety === "grenade");
    if (!nades.length) continue;
    n++;
    const thrown = m.items.find((i) => i.name === "Thrown Weapon");
    assert.ok(thrown, `${m.name} can throw its grenades`);
    assert.equal(thrown.system.magazine.value, 1, m.name);
    assert.ok(nades.some((g) => thrown.system.installedItems.list.includes(g._id)), `${m.name}: a grenade is loaded`);
  }
  assert.ok(n > 40, `${n} mooks carry grenades`);
});

test("a mook's Skill totals match its stat block", () => {
  const goon = mooks.find((m) => m.name === "Maelstrom Goon");
  const stat = (k) => goon.system.stats[k].value;
  const total = (n) => {
    const s = goon.items.find((i) => i.type === "skill" && i.name === n);
    return s.system.level + stat(s.system.stat);
  };
  assert.equal(total("Athletics"), 9);
  assert.equal(total("Resist Torture/Drugs"), 10);
  assert.equal(total("Shoulder Arms"), 10, "COM# is the base of unlisted attack Skills");
  assert.equal(stat("body"), 5, "BODY is the Death Save");
});

test("descriptions are Neon Hub's own and credit Corgo", () => {
  for (const m of mooks.filter((x) => !own(x))) {
    assert.match(m.system.information.description, /Corgopolis/);
    assert.match(m.system.information.description, /Homebrew Content Policy/);
  }
  for (const m of mooks.filter(own)) {
    assert.match(m.system.information.description, /Stat block by Neon Hub/);
    assert.doesNotMatch(m.system.information.description, /Corgopolis/);
  }
});

test("drones: their compendium stats, CN as the base of their attacks, a token of their size", () => {
  const find = (n) => drones.find((d) => d.name === n);
  const griffin = find("Militech Griffin");
  const level = (d, n) => d.items.find((i) => i.type === "skill" && i.name === n).system.level;
  assert.equal(griffin.system.derivedStats.hp.max, 20);
  assert.equal(griffin.system.stats.move.value, 6);
  assert.equal(level(griffin, "Handgun"), 14, "CN 14");
  assert.equal(level(griffin, "Evasion"), 14);
  assert.ok(griffin.items.some((i) => i.type === "armor" && i.system.bodyLocation.sp === 7), "SP 7 plate");
  assert.ok(griffin.items.some((i) => i.type === "weapon" && i.name === "Heavy SMG"));
  assert.equal(find("KTech Doberman 500").system.derivedStats.hp.max, 25, "stats from the entry's prose");
  assert.equal(find("Militech Chimera").prototypeToken.width, 5);
});

test("company Drones: an Exec's Team Members from Teamwork 4, with the book's Combat Number, MOVE, SP and HP", () => {
  const by = Object.fromEntries(company.map((d) => [d.flags["cpr-neon-hub"].companyDrone.id, d]));
  assert.deepEqual(Object.keys(by).sort(), ["auditor", "combat", "stealth", "support"]);
  const level = (d, n) => d.items.find((i) => i.type === "skill" && i.name === n).system.level;
  const sp = (d) => d.items.find((i) => i.type === "armor")?.system.bodyLocation.sp ?? 0;
  const numbers = (d) => [d.system.stats.move.value, sp(d), d.system.derivedStats.hp.max, d.flags["cpr-neon-hub"].companyDrone.cn];
  assert.deepEqual(numbers(by.stealth), [6, 7, 20, 14]);
  assert.deepEqual(numbers(by.auditor), [6, 4, 15, 14]);
  assert.deepEqual(numbers(by.combat), [4, 11, 30, 14]);
  assert.deepEqual(numbers(by.support), [8, 0, 20, 14]);
  const guns = (d) => d.items.filter((i) => i.type === "weapon").map((i) => i.name);
  assert.deepEqual(guns(by.stealth), ["Very Heavy Pistol"]);
  assert.deepEqual(guns(by.auditor), ["Very Heavy Melee Weapon"]);
  assert.deepEqual(guns(by.combat), ["Stun Baton", "Machine Gun", "Heavy Pistol (Excellent)"]);
  assert.equal(by.combat.items.find((i) => i.name === "Machine Gun").system.damage, "4d6");
  assert.deepEqual(guns(by.support), [], "unarmed");
  for (const d of company) {
    for (const n of ["Evasion", "Perception", "Handgun", "Melee Weapon"]) assert.equal(level(d, n), 14, `${d.name}: ${n} at the Combat Number`);
    assert.equal(d.prototypeToken.actorLink, false);
    assert.equal(d.folder, folders.find((f) => f.name === "Company Drones")._id);
    assert.match(d.system.information.notes, /Teamwork 4/);
    assert.ok(!d.flags["cpr-neon-hub"].drone2070 && !d.flags["cpr-neon-hub"].mook2070);
  }
});

const catalog = new Map(readdirSync(path.join(root, "packs/_source/items-2070")).filter((f) => f.endsWith(".json"))
  .map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source/items-2070", f), "utf8"))).filter((d) => d.system).map((d) => [`${d.type}|${d.name}`, d]));
const attacks = (m) => m.items.filter((i) => i.type === "weapon" || i.system.isWeapon);
const attackBase = (m, w) => {
  const skill = m.items.find((i) => i.type === "skill" && i.name === w.system.weaponSkill);
  return played(m)[skill.system.stat] + skill.system.level + (w.system.attackmod || 0) + (w.flags["cpr-neon-hub"]?.attackPenalty ?? 0);
};

test("a mook plays with its stat block's numbers: STATs with its chrome's effects on, HP, SP and Skill Bases", () => {
  const bySlug = new Map(blocks.map((b) => [b.slug, b]));
  let moved = 0;
  for (const m of mooks) {
    const b = bySlug.get(m.flags["cpr-neon-hub"].mook2070.slug);
    assert.ok(b, `${m.name} has a stat block`);
    const s = played(m);
    const printed = b.layout === "full" ? Object.fromEntries(STATS.map((k) => [k, b.stats[k] ?? 0]))
      : { int: 0, ref: b.stats.init ?? 0, dex: 0, tech: 0, cool: b.stats.cool ?? 0, will: 0, move: b.stats.move ?? 0, body: b.ds, emp: 0 };
    assert.deepEqual(s, printed, m.name);
    if (STATS.some((k) => m.system.stats[k].value !== s[k])) moved += 1;
    assert.equal(m.system.derivedStats.hp.max, b.hp, `${m.name}: HP`);
    for (const loc of ["head", "body"]) {
      const worn = b.armor[loc]?.type && b.armor[loc].type !== "None" ? b.armor[loc].sp || 0 : 0;
      const sp = Math.max(0, ...m.items.filter((i) => i.type === "armor" && i.system.equipped === "equipped" && i.system[`is${loc === "head" ? "Head" : "Body"}Location`])
        .map((i) => i.system[`${loc}Location`].sp));
      assert.equal(sp, worn, `${m.name}: ${loc} SP`);
    }
    for (const sk of b.skills.filter((x) => !/GM's Choice/.test(x.name))) {
      const item = m.items.find((i) => i.type === "skill" && i.name === sk.name);
      if (item) assert.equal(s[item.system.stat] + item.system.level, sk.base, `${m.name}: ${sk.name}`);
    }
  }
  assert.ok(moved >= 15, `${moved} mooks store a STAT their chrome's effects bring back to the printed number`);
  // Kurt Hansen's Heavy Subdermal Plating: below BODY 14 its -2 REF, DEX and MOVE is on, and his block's 8s are what's left.
  const kurt = mooks.find((m) => m.name === "Kurt Hansen");
  assert.deepEqual([kurt.system.stats.ref.value, kurt.system.stats.body.value, played(kurt).ref, played(kurt).body], [10, 8, 8, 10]);
  // A Linear Frame sets BODY and Grafted Muscle would add to it: the frame's number is the block's, so the +2 is off.
  const heavy = mooks.find((m) => m.name === "MAX-TAC Heavy");
  assert.equal(heavy.items.find((i) => i.name === "Grafted Muscle and Bone Lace").effects[0].disabled, true);
  assert.match(heavy.system.information.notes, /BODY effect is off/);
});

test("armor that is chrome is worn once: the mook's own armor item has the chrome's name, so Neon Hub adds no second one", () => {
  let n = 0;
  // (a Team Member is built as a character is, not from a stat block: a Bodyguard's Subdermal Armor gets its armor item on import)
  for (const m of all.filter((x) => !x.flags["cpr-neon-hub"].teamMember)) {
    const res = companionChanges(m.items.map((i) => ({ ...i, id: i._id })), m.system.installedItems.list);
    assert.deepEqual(res.create.map((p) => p.name), [], m.name);
    n += m.items.some((i) => i.type === "cyberware" && i.flags["cpr-neon-hub"]?.chromeArmor) ? 1 : 0;
  }
  assert.ok(n >= 30, `${n} mooks have armor chrome`);
});

test("every weapon attacks with a Skill its mook has", () => {
  for (const m of all) {
    const skills = new Set(m.items.filter((i) => i.type === "skill").map((i) => i.name));
    for (const w of attacks(m)) assert.ok(skills.has(w.system.weaponSkill), `${m.name}: ${w.name} attacks with ${w.system.weaponSkill}`);
  }
});

test("an item a mook shares with the Item Compendium is that item: its name, its icon, its flags", () => {
  let shared = 0;
  for (const m of mooks) {
    for (const i of m.items) {
      const src = catalog.get(`${i.type}|${i.name}`);
      if (!src) continue;
      shared += 1;
      if ((i.system.quality ?? "") === (src.system.quality ?? "")) assert.equal(i.img, src.img, `${m.name}: ${i.name}`);
      // two may be the mook's own: the shell its stat block prints, and an attack base below what its Skill gives
      const { shellDamage, attackPenalty, ...flags } = i.flags["cpr-neon-hub"];
      const { shellDamage: card, attackPenalty: minus, ...own } = src.flags["cpr-neon-hub"];
      assert.deepEqual(flags, own, `${m.name}: ${i.name}`);
      assert.ok(!card || shellDamage === card, `${m.name}: ${i.name} shells`);
      if (minus !== undefined) assert.equal(attackPenalty, minus, `${m.name}: ${i.name} penalty`);
      // its effects are the catalog's (the pack as it is now), on or off as the catalog has them unless the notes say why not
      const fx = (d) => (d.effects ?? []).map((e) => [e.name, e.changes]);
      assert.deepEqual(fx(i), fx(src), `${m.name}: ${i.name} effects`);
      assert.equal(i.system.usage, src.system.usage, `${m.name}: ${i.name} usage`);
      if ((i.effects ?? []).some((e, n) => e.disabled !== src.effects[n].disabled)) assert.match(m.system.information.notes, /effect is off/, `${m.name}: ${i.name}`);
    }
    for (const i of m.items.filter((x) => x.type === "weapon")) assert.ok(existsSync(file(i.img)) || i.img.startsWith("systems/"), `${m.name}: ${i.img}`);
  }
  assert.ok(shared > 1500, `${shared} catalog items on the mooks`);
});

test("armor is the catalog's head and body pieces, and nothing is worn twice", () => {
  for (const m of mooks) {
    const names = m.items.filter((i) => i.type === "armor").map((i) => i.name);
    assert.equal(new Set(names).size, names.length, `${m.name}: ${names}`);
  }
  const ganger = mooks.find((m) => m.items.some((i) => i.name === "Kevlar® (Body)"));
  assert.ok(ganger, "Kevlar comes as the catalog's Kevlar® (Body)");
  assert.ok(!mooks.some((m) => m.items.some((i) => i.type === "armor" && ["Kevlar", "Max-Helm", "Light Armorjack"].includes(i.name))));
});

test("Kurt Hansen: Fang, Bald Eagle and Wild Dog are the Iconics, at his printed attack bases", () => {
  const kurt = mooks.find((m) => m.name === "Kurt Hansen");
  const w = (name) => kurt.items.find((i) => i.type === "weapon" && i.name.startsWith(name));
  const fang = w("Fang");
  assert.equal(fang.name, "Fang (Kurt Hansen’s Knife)");
  assert.match(fang.img, /CombatKnife_excellent_iconic\.svg$/);
  assert.equal(fang.system.quality, "excellent");
  assert.match(fang.system.description.value, /deal \+1d6/, "its special rules come with it");
  assert.equal(fang.system.weaponSkill, "Melee Weapon");
  assert.deepEqual([attackBase(kurt, fang), attackBase(kurt, w("Bald Eagle")), attackBase(kurt, w("Wild Dog (")), attackBase(kurt, w("Martial Arts"))], [15, 17, 18, 14]);
  assert.equal(w("Wild Dog (").system.weaponSkill, "Autofire");
});

test("chrome that is a weapon attacks from the body: Mantis Blades are the installed piece, not a second item", () => {
  const mantis = mooks.filter((m) => m.items.some((i) => i.type === "cyberware" && i.name === "Mantis Blade"));
  assert.ok(mantis.length > 0);
  for (const m of mantis) {
    assert.ok(m.items.filter((i) => i.name === "Mantis Blade").every((i) => i.type === "cyberware" && i.system.isWeapon), m.name);
    assert.ok(!m.items.some((i) => i.type === "weapon" && /Mantis Blades?$/.test(i.name)), m.name);
  }
});

test("nothing a mook carries is left without an item, bar the GM's own picks and its ride", () => {
  const notes = (m) => m.system.information.notes;
  for (const m of mooks) assert.doesNotMatch(notes(m), /no catalog item/, m.name);
  const has = (name, type, item) => mooks.find((m) => m.name === name).items.find((i) => i.type === type && i.name === item);
  assert.ok(has("Kurt Hansen", "gear", "Dog Tags"));
  assert.ok(has("Melissa Rory", "gear", "Ion Cuffs"));
  assert.ok(has("Trauma Team Medic", "gear", "Cryopump"), "a Cryobag is the Cryopump");
  assert.match(has("Trauma Team Medic", "gear", "Smart Ears").system.description.value, /includes Level Damper, Scrambler\/Descrambler/);
  assert.equal(has("Hardened Triggerman", "drug", "Timewarp").system.amount, 1);
  assert.equal(has("Arasaka Sniper", "ammo", "Nobunaga Rifle Ammunition").system.amount, 16);
  assert.ok(has("Sasquatch", "cyberware", "Exotic Bodysculpting"));
  // a maker's model the catalog doesn't list is the standard piece under its name, with its options fitted
  const arm = has("Arasaka Agent/Executioner", "cyberware", "Arasaka Corpochrome Cyberarm");
  assert.equal(arm.system.type, "cyberArm");
  assert.ok(arm.system.installedItems.list.length > 0);
  // the CEMK port is the 2070 book's Cybersuite, and the deck in it is on the sheet
  const runners = mooks.filter((m) => m.items.some((i) => i.name === "Cybersuite"));
  assert.equal(runners.length, 7);
  const generic = ["Cyberdeck", "Cyberdeck (Excellent)", "Cyberdeck (Poor)"];
  for (const m of runners) {
    const decks = m.items.filter((i) => i.type === "cyberdeck");
    assert.equal(decks.length, 1, m.name);
    // a named deck from the Item Compendium, its slots filled with quickhacks and no more
    const ii = decks[0].system.installedItems;
    assert.ok(!generic.includes(decks[0].name), `${m.name}: ${decks[0].name}`);
    const loaded = ii.list.map((id) => m.items.find((i) => i._id === id));
    assert.ok(loaded.length >= 5 && loaded.every((i) => i?.type === "program"), m.name);
    assert.equal(ii.usedSlots, loaded.reduce((n, i) => n + i.system.size, 0), m.name);
    assert.ok(ii.usedSlots <= ii.slots, `${m.name}: ${ii.usedSlots} of ${ii.slots} slots`);
    assert.match(notes(m), /Programs for a NET Architecture run \(not loaded/, m.name);
  }
  const deckOf = (name) => mooks.find((m) => m.name === name).items.find((i) => i.type === "cyberdeck").name;
  assert.deepEqual([deckOf("Arasaka Netrunner"), deckOf("NetWatch Special Agent"), deckOf("Voodoo Boys Manbo")],
    ["Arasaka Shadow Mk.5", "NetWatch Netdriver Mk.1", "Raven Mk.3 Viral"]);
  assert.ok(!mooks.some((m) => /cryobag/i.test(JSON.stringify(m))), "the Cryobag is the Cryopump everywhere");
  // a block's ride is the vehicle item, a model from Neon Hub's vehicles, and the notes say which
  const ride = (name) => mooks.find((m) => m.name === name).items.filter((i) => i.type === "vehicle").map((i) => i.name);
  assert.deepEqual(ride("Trauma Team Pilot"), ["Trauma Team Atlus"]);
  for (const n of ["Aldecaldos Nomad", "Aldecaldos Gunslinger", "Wraiths Bane"]) assert.deepEqual(ride(n), ['Brennan Apollo "Harriet"'], n);
  assert.equal(mooks.filter((m) => m.items.some((i) => i.type === "vehicle")).length, 4);
  assert.match(notes(mooks.find((m) => m.name === "Aldecaldos Gunslinger")), /Ride \(.+\): Brennan Apollo "Harriet" \(add NOS\)/);
});

test("Team Members: one actor per job, the book's first STAT row, package Skills as levels, company issue", async () => {
  const { TEAM_JOBS, JOBS, STATS: ORDER, statRow, hpOf, skillLevel } = await import("../scripts/cred/team-data.js");
  const data = JSON.parse(readFileSync(path.join(root, "tools/gen/data/team.json"), "utf8"));
  assert.deepEqual(team.map((m) => m.flags["cpr-neon-hub"].teamMember.job).sort(), [...JOBS].sort());
  for (const m of team) {
    const job = m.flags["cpr-neon-hub"].teamMember.job;
    // the generator's table and the module's are the same table
    assert.deepEqual(data.jobs[job].rows, TEAM_JOBS[job].rows, job);
    assert.deepEqual(data.jobs[job].skills, TEAM_JOBS[job].skills, job);
    assert.equal(data.jobs[job].interface, TEAM_JOBS[job].interface, job);
    const row = statRow(job, 1);
    for (const k of ORDER) assert.equal(m.system.stats[k].value, row[k], `${m.name}: ${k}`);
    assert.deepEqual(played(m), row, `${m.name}: no chrome here changes a STAT`);
    assert.equal(m.system.derivedStats.hp.max, hpOf(row), m.name);
    for (const s of m.items.filter((i) => i.type === "skill")) assert.equal(s.system.level, skillLevel(job, s.name, s.system.basic), `${m.name}: ${s.name}`);
    for (const n of Object.keys(TEAM_JOBS[job].skills)) assert.ok(m.items.some((i) => i.type === "skill" && i.name === n), `${m.name} has ${n}`);
    assert.deepEqual(m.items.filter((i) => i.type === "armor").map((i) => [i.name, i.system.equipped]).sort(),
      [["Light Armorjack (Body)", "equipped"], ["Light Armorjack (Head)", "equipped"]], m.name);
    assert.ok(m.items.some((i) => i.type === "weapon" && i.name === "Very Heavy Pistol" && i.system.weaponSkill === "Handgun"), m.name);
    assert.ok(m.items.some((i) => i.name === "Neuroport"), m.name);
    assert.equal(m.prototypeToken.actorLink, true, "a hired person is one person");
    for (const i of m.items.filter((x) => x.type !== "skill" && !x.system.core && x.name !== "Brawling")) {
      assert.ok(catalog.has(`${i.type}|${i.name}`), `${m.name}: ${i.name} is the Item Compendium's`);
    }
  }
  const has = (job, ...names) => {
    const m = team.find((x) => x.flags["cpr-neon-hub"].teamMember.job === job);
    for (const n of names) assert.ok(m.items.some((i) => i.name === n), `${job}: ${n}`);
    return m;
  };
  has("bodyguard", "Enhanced Antibodies", "Subdermal Armor", "Homing Tracer (implant)", "Basic Ammunition (Very Heavy Pistol)");
  has("covertOp", "Cybereye", "Low Light / Infrared / UV", "Color Shift", "Cyberarm", "Grapple Hand", "Popup Ranged Weapon", "Realskinn™ Covering");
  has("driver", "Radar/Sonar Implant", "Homing Tracer (implant)", "Radar Detector (implant)", "Compact Groundcar");
  const runner = has("netrunner", "Cybersuite", "Pain Editor", "Cyberdeck");
  const deck = runner.items.find((i) => i.type === "cyberdeck");
  assert.deepEqual(deck.system.installedItems.list.map((id) => runner.items.find((i) => i._id === id).name), ["Scannerz", "Short Circuit", "Overheat", "Sword", "Armor"]);
  assert.match(runner.system.information.notes, /Interface 2/);
  has("technician", "Tool Hand", "Bug Detector (implant)", "Audio Recorder (implant)");
});

test("every ranged weapon comes loaded: rounds in it, and the ammo they're from installed", () => {
  assert.deepEqual(all.flatMap(emptyGuns), []);
  const guns = all.flatMap((m) => m.items.filter((i) => i.system.isRanged && i.system.magazine?.max > 0));
  assert.ok(guns.length >= 228, `${guns.length} ranged weapons`);
  // and the check says so when one isn't
  const sniper = structuredClone(all.find((m) => m.name === "Wraiths Sniper"));
  const gun = sniper.items.find((i) => i.system.isRanged);
  gun.system.magazine.value = 0;
  assert.deepEqual(emptyGuns(sniper), [`Wraiths Sniper: ${gun.name} is empty`]);
  gun.system.magazine.value = 1;
  gun.system.installedItems.list = [];
  assert.equal(emptyGuns(sniper).length, 1);
});

test("what's loaded: the mook's own special ammo, what the card asks for, a drone's printed rounds, else Basic", () => {
  const gun = (who, name) => {
    const m = all.find((x) => x.name === who);
    const g = m.items.find((i) => i.type === "weapon" && i.name.startsWith(name));
    const a = g.system.installedItems.list.map((id) => m.items.find((i) => i._id === id)).find((i) => i.type === "ammo");
    return [g.system.magazine.value, a.name, a.system.amount];
  };
  assert.deepEqual(gun("Wraiths Sniper", "MilitiaTech N-280 Legend"), [9, "Basic Ammunition (Rifle)", 18]);
  assert.deepEqual(gun("Kang Tao Heavy", "Kang Tao A-22B Chao"), [21, "Improved Smart Ammunition (Heavy Pistol)", 42], "its block's two spare magazines stay whole");
  assert.deepEqual(gun("Kurt Hansen", "Wild Dog"), [150, "High Velocity Ammunition (Rifle)", 300]);
  assert.deepEqual(gun("Arasaka Sniper", "Arasaka JSH-X12 Nobunaga"), [8, "Nobunaga Rifle Ammunition", 16]);
  assert.deepEqual(gun("Barghest Sniper", "Midnight Arms SOR-22"), [10, "Armor-Piercing Ammunition (Rifle)", 20], "Non-Basic Ammunition only");
  assert.deepEqual(gun("Afterlife Merc", "Thrown Weapon"), [1, "Grenade (Armor-Piercing)", 0], "one grenade, until the GM picks");
  assert.deepEqual(gun("Arasaka Shinsengumi", "Flamethrower"), [4, "Incendiary Ammunition (Shotgun Shell)", 0]);
  assert.deepEqual(gun("Militech Rht-1 Moth", "Air Pistol"), [8, "Paintball (Acid)", 0]);
  assert.deepEqual(gun("Militech Rht-1 Moth", "Microwaver"), [8, "Battery Pack", 8]);
  assert.deepEqual(gun("Militech Griffin", "Heavy SMG"), [40, "Armor-Piercing Ammunition (Heavy Pistol)", 20], "60 rounds, as printed");
  assert.deepEqual(gun("Team Member: Bodyguard", "Very Heavy Pistol"), [8, "Basic Ammunition (Very Heavy Pistol)", 42], "50 in the package");
  // Improved Smart is in Smart guns only, and a gun that refuses a grade doesn't have it
  for (const m of all) {
    for (const g of m.items.filter((i) => i.type === "weapon" && i.system.isRanged && i.system.magazine.max > 0)) {
      const a = m.items.find((i) => i.type === "ammo" && g.system.installedItems.list.includes(i._id));
      const card = g.system.description.value.replace(/<[^>]+>/g, " ");
      if (/Improved Smart Ammunition only|its own Improved Smart rounds/.test(card)) assert.equal(a.system.type, "smart", `${m.name}: ${g.name}`);
      else if (/Non-Basic Ammunition/.test(card)) assert.notEqual(a.system.type, "basic", `${m.name}: ${g.name}`);
      else if (/Basic Ammunition only/.test(card)) assert.equal(a.system.type, "basic", `${m.name}: ${g.name}`);
      if (a.system.type === "smart" && !m.flags["cpr-neon-hub"].drone2070) assert.equal(g.flags["cpr-neon-hub"].weaponType2070, "smart", `${m.name}: ${g.name}`);
    }
    for (const i of m.items.filter((x) => x.type === "ammo")) assert.ok(i.system.amount >= 0, `${m.name}: ${i.name}`);
  }
});

test("mook_ammo.py leaves a loaded pack as it is", (t) => {
  if (spawnSync("python3", ["--version"]).status !== 0) return t.skip("no python3");
  const r = spawnSync("python3", ["-I", "-B", path.join(root, "tools/gen/mook_ammo.py"), root, "--dry"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /174 mooks, 0 to load/);
});
