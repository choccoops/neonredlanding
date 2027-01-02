import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { planBody, oldChrome, coreBoxes, boxUpdate, hlFormula, planMove, capHumanity, FBC_CORE_SLOTS } from "../full-borg/scripts/fbc-plan.js";
import { companionPlan } from "../scripts/items/chrome-armor.js";
import { statWith } from "../scripts/items/conditional-effects.js";
import { builtInsOf } from "../scripts/items/built-ins.js";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FB = "cpr-neon-full-borg";
const load = (dir) => readdirSync(path.join(root, dir)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, dir, f), "utf8")));
const bodies = load("full-borg/packs/_source/fbc-bodies-2070").filter((d) => d.type === "mook");
const parts = load("full-borg/packs/_source/fbc-2070").filter((d) => d.system);
const hubItems = load("packs/_source/items-2070").filter((d) => d.system);
const byName = (list, name) => list.find((d) => d.name === name);
const listOf = (d) => d.system?.installedItems?.list ?? [];

// The bodies the 2070 Item Compendium's Full Body Conversions chapter prints, as of this release.
const BODIES = [
  "Arasaka ZSR-05 Murasaki", "Arasaka ZSR-07 Kawakami", "Arasaka ZSR-09 Fuma", "Arasaka ZSR-11 Benkei", "Arasaka ZSR-13 Seimei", "Biotechnica Demeter",
  "Continental Brands Laureate", "Dynalar Salamander", "Dynalar Thalassa", "Kiroshi Argus", "Militech Arachne", "Militech Hoplite War Platform",
  "Militech Kratos", "Militech Nemesis", "Militech Phoenix Security Unit", "Moore Technologies Avalanche", "Moore Technologies Gehenna", "NovelTech Atlas",
  "Orbital Air Galileo", "Raven Microcybernetics Gemini IV", "Raven Microcybernetics Sage", "Sanroo Hello Cutie Pwr-Up Idol", "Techtronika Burlak",
  "Trauma Team Osler", "Zetatech Newman"
];

const book = process.env.NEON_2070_BOOK ?? "/home/eduardo/Documents/neonencountermanager/cpr-2070-books/source";
const markup = path.join(book, "out", "compendium_markup.txt");

test("the bodies are the 2070 book's Full Body Conversions, with its cost, HL and frame", (t) => {
  assert.deepEqual(bodies.map((b) => b.name).sort(), [...BODIES].sort());
  if (!existsSync(markup)) return t.diagnostic("2070 book source not found; checked the recorded list only");
  const sec = readFileSync(markup, "utf8").match(/^# Full Body Conversions\n([\s\S]*?)(?=^# )/m)[1];
  const printed = [...sec.matchAll(/^### (.+)$/gm)].map((m) => m[1].trim());
  assert.deepEqual(bodies.map((b) => b.name).sort(), printed.sort(), "the pack matches the book's headings");
  for (const entry of sec.split(/^### /m).slice(1)) {
    const name = entry.split("\n")[0].trim();
    const info = byName(bodies, name).flags[FB].fbcBody;
    assert.equal(info.cost, entry.match(/\*\*Cost\*\* (.+?) •/)[1], `${name} cost`);
    assert.equal(info.hl.text, entry.match(/\*\*HL\*\* (.+)$/m)[1].trim(), `${name} HL`);
    assert.equal(info.body, Number(entry.match(/\*\*Frame\*\* [^(]+\((\d+)\)/)[1]), `${name} BODY`);
  }
});

test("every body is a whole FBC: chassis, frame, eyes and core boxes, installed once each", () => {
  for (const b of bodies) {
    const items = new Map(b.items.map((i) => [i._id, i]));
    const where = new Map();
    for (const id of b.system.installedItems.list) where.set(id, [...(where.get(id) ?? []), "actor"]);
    for (const i of b.items) for (const c of listOf(i)) where.set(c, [...(where.get(c) ?? []), i._id]);
    for (const [id, at] of where) {
      assert.ok(items.has(id), `${b.name}: installed id ${id} exists`);
      assert.equal(at.length, 1, `${b.name}: ${items.get(id)?.name} installed once`);
    }
    for (const i of b.items) {
      if (i.type === "cyberware" || i.type === "itemUpgrade") assert.ok(where.has(i._id), `${b.name}: ${i.name} is installed`);
      assert.equal(i.flags[FB].body, b._id, `${b.name}: ${i.name} carries the body's id`);
      assert.equal(i._key, `!actors.items!${b._id}.${i._id}`);
      for (const fx of i.effects) assert.equal(fx._key, `!actors.items.effects!${b._id}.${i._id}.${fx._id}`);
      const ii = i.system.installedItems;
      if (ii?.list.length) assert.ok(ii.usedSlots <= ii.slots, `${b.name}: ${i.name} ${ii.usedSlots}/${ii.slots}`);
    }
    const top = b.system.installedItems.list.map((id) => items.get(id));
    const count = (re) => top.filter((i) => re.test(i.name)).length;
    assert.ok(count(/arm/i) >= 1, `${b.name}: arms`);
    assert.ok(count(/^Cyberleg \(FBC\)$/) === 2 || count(/^Rocklin Augmentics Skydrivers \(FBC\)$/) === 1, `${b.name}: legs (two, or one paired item)`);
    assert.equal(count(/Neuroport/), 1, `${b.name}: Neuroport`);
    assert.equal(count(/Cyberaudio Suite/), 1, `${b.name}: ears`);
    assert.ok(count(/Cybereye|MonoVision|XtremSight/) >= 1, `${b.name}: eyes`);
    const frame = top.find((i) => /^Internal Linear Frame/.test(i.name));
    const body = frame.effects.flatMap((e) => e.changes).find((c) => c.key === "system.stats.body.value");
    assert.equal(Number(body.value), b.flags[FB].fbcBody.body, `${b.name}: frame BODY`);
    assert.deepEqual(top.filter((i) => i.flags[FB].core).map((i) => i.flags[FB].core).sort(), ["cyberwareExternal", "cyberwareInternal", "fashionware"]);
    const skull = b.items.find((i) => i.name === "Cyberskull (FBC)");
    assert.ok(skull, `${b.name}: Cyberskull`);
  }
  const arachne = byName(bodies, "Militech Arachne");
  assert.equal(arachne.items.filter((i) => i.name === "Cyberarm (FBC)").length, 4, "the Arachne has four arms");
  assert.equal(arachne.items.filter((i) => i.name === "Grapple Hand").length, 4);
  const burlak = byName(bodies, "Techtronika Burlak");
  assert.equal(burlak.items.filter((i) => i.name === "Neo-Soviet Cyberarm (FBC)").length, 2, "the Burlak's arms replace the standard ones");
  assert.ok(!burlak.items.some((i) => i.name === "Cyberarm (FBC)"));
  assert.ok(burlak.items.some((i) => i.name === "Discount Cyberaudio Suite (FBC)"));
  const kawakami = byName(bodies, "Arasaka ZSR-07 Kawakami");
  const blades = kawakami.items.filter((i) => i.name === "Mantis Blade");
  assert.equal(blades.length, 2);
  for (const blade of blades) assert.equal(kawakami.items.find((i) => i._id === listOf(blade)[0])?.name, "Spring Loaded");
  const phoenix = byName(bodies, "Militech Phoenix Security Unit");
  const legs = phoenix.items.filter((i) => i.name === "Rocklin Augmentics Skydrivers (FBC)");
  assert.equal(legs.length, 1, "the Phoenix stands on Skydrivers");
  assert.equal(legs[0].system.installedItems.slots, 12, "a pair sold as one: 3 slots each, doubled");
  assert.ok(byName(bodies, "Raven Microcybernetics Sage").items.some((i) => i.name === "Integrated Zetatech CyberConductor"));
  for (const b of bodies) assert.ok(!/Not fitted on the sheet/.test(b.system.information.description), `${b.name}: every part fitted`);
  assert.deepEqual(legs.flatMap((l) => listOf(l)).map((id) => phoenix.items.find((i) => i._id === id).name), ["Reinforced Cyberlimb Upgrade", "Reinforced Cyberlimb Upgrade"]);
  assert.equal(byName(bodies, "Moore Technologies Avalanche").flags[FB].fbcBody.body, 10);
});

test("FBC chassis is free and its option slots are doubled; the rest keeps its catalog HL", () => {
  for (const b of bodies) {
    for (const i of b.items.filter((x) => x.flags[FB].chassis || x.flags[FB].core)) {
      assert.equal(i.system.humanityLoss.static, 0, `${b.name}: ${i.name} has no HL`);
    }
  }
  const pairs = [["Cyberarm (FBC)", "Cyberarm"], ["Cyberleg (FBC)", "Cyberleg"], ["Cybereye (FBC)", "Cybereye"], ["Neuroport (FBC)", "Neuroport"]];
  for (const [fbc, meat] of pairs) {
    assert.equal(byName(parts, fbc).system.installedItems.slots, byName(hubItems, meat).system.installedItems.slots * 2, fbc);
  }
  for (const f of parts.filter((p) => /^Internal Linear Frame/.test(p.name))) {
    assert.equal(f.system.type, "borgware");
    const changes = f.effects.flatMap((e) => e.changes);
    assert.ok(changes.some((c) => c.key === "system.stats.body.value" && c.mode === 5 && c.priority === 10), `${f.name}: sets BODY first`);
    assert.ok(changes.some((c) => c.key === "bonuses.maxHumanity" && c.value === "4"), `${f.name}: cancels Borgware's −4`);
    for (const e of f.effects) assert.ok(e.flags["cyberpunk-red-core"].changes.cats, `${f.name}: CPR's change categories`);
  }
  const murasaki = byName(bodies, "Arasaka ZSR-05 Murasaki");
  for (const n of ["Techhair", "Shift Tacts"]) assert.equal(byName(murasaki.items, n).system.humanityLoss.static, 0, `base chrome ${n} is free`);
  assert.ok(byName(murasaki.items, "AudioVox").system.humanityLoss.static > 0, "listed chrome keeps its HL");
});

test("a body's chrome is Neon Hub's Item Compendium as it is now: every piece, its effects, its flags", () => {
  const HUB = "cpr-neon-hub";
  const catalog = new Map(hubItems.map((d) => [`${d.type}|${d.name}`, d]));
  const byId = new Map(hubItems.map((d) => [d._id, d]));
  const fx = (d) => (d.effects ?? []).map((e) => [e.name, e.changes, e.disabled]);
  let n = 0;
  for (const b of bodies) {
    for (const i of b.items) {
      const own = i.flags[FB];
      if (own.core || /^Internal Linear Frame/.test(i.name)) continue; // the body's own boxes and frame
      // chassis is a catalog piece under an "(FBC)" name; everything else is the catalog's item, so nothing the catalog dropped is left
      const src = own.chassis ? byId.get(own.from) : catalog.get(`${i.type}|${i.name}`);
      assert.ok(src, `${b.name}: ${i.name} is in the Item Compendium`);
      n += 1;
      assert.deepEqual(fx(i), fx(src), `${b.name}: ${i.name} effects`);
      assert.equal(i.system.usage, src.system.usage, `${b.name}: ${i.name} usage`);
      assert.equal(!!i.system.isWeapon, !!src.system.isWeapon, `${b.name}: ${i.name}`);
      // one flag may differ: a body that prints "(+1 SP)" before its armor chrome has it at that SP
      const flags = structuredClone(i.flags[HUB] ?? {});
      if (flags.chromeArmor && src.flags[HUB].chromeArmor) flags.chromeArmor.sp = src.flags[HUB].chromeArmor.sp;
      assert.deepEqual(flags, src.flags[HUB], `${b.name}: ${i.name} flags`);
    }
    assert.doesNotMatch(JSON.stringify(b), /Netrunning Chair|Drug Lab/i, b.name);
  }
  assert.ok(n > 500, `${n} pieces checked`);
  // chassis under its "(FBC)" name still gets its fixed options from Neon Hub when it lands on a sheet, once (built-ins.js)
  const phoenix = byName(bodies, "Militech Phoenix Security Unit");
  assert.deepEqual(builtInsOf(byName(phoenix.items, "Hausstock-W Arms (FBC)")), ["Gorilla Arm", "Reinforced Cyberlimb Upgrade"]);
  assert.deepEqual(builtInsOf(byName(phoenix.items, "Rocklin Augmentics Skydrivers (FBC)")), ["Jump Booster"]);
  assert.deepEqual(builtInsOf(byName(parts, "XtremSight (FBC)")), ["MicroOptics", "Opti-Zoom", "TeleOptics"]);
  for (const b of bodies) {
    for (const i of b.items.filter((x) => builtInsOf(x).length)) {
      const inside = listOf(i).map((id) => b.items.find((x) => x._id === id).name);
      for (const o of builtInsOf(i)) assert.ok(!inside.includes(o), `${b.name}: ${i.name}'s fixed ${o} isn't also packed inside it`);
      assert.ok(!i.flags[HUB].builtInsDone, `${b.name}: ${i.name} still waits for its fixed options`);
    }
  }
});

test("a body's armor and BODY are the book's: SP from its armor chrome, BODY from its frame", () => {
  const plan = (name) => companionPlan(byName(bodies, name).items.map((i) => ({ ...i, id: i._id })), byName(bodies, name).system.installedItems.list);
  const sp = (name) => plan(name).map((p) => [p.name, p.sp]);
  assert.deepEqual(sp("Militech Kratos"), [["Heavy Subdermal Plating", 14]], "with its Para Bellum: the book's SP14 Total");
  assert.deepEqual(sp("Militech Phoenix Security Unit"), [["Heavy Subdermal Plating", 14]], "(+1 SP) Heavy Subdermal Plating");
  assert.equal(plan("Militech Phoenix Security Unit")[0].lessRanged, 1, "and its RangeGuard");
  assert.deepEqual(sp("Moore Technologies Avalanche"), [["Skin Weave", 8]], "the book's SP8 Total");
  assert.deepEqual(sp("Zetatech Newman"), [["Skin Weave", 8]], "(+1 SP) Skinweave");
  assert.deepEqual(sp("Arasaka ZSR-07 Kawakami"), [["Nano-Plating", 12]]);
  assert.deepEqual(sp("Militech Hoplite War Platform"), [["Dragoon Plating", 15]]);
  assert.deepEqual(sp("Kiroshi Argus"), []);
  for (const b of bodies) {
    assert.ok(plan(b.name).length <= 1, `${b.name}: one piece of armor chrome at most`);
    assert.ok(!b.items.some((i) => i.type === "armor"), `${b.name}: no armor item of its own, so its chrome's is the only one`);
    const held = new Set([...b.system.installedItems.list, ...b.items.flatMap(listOf)]);
    const changes = b.items.filter((i) => held.has(i._id)).flatMap((i) => i.effects.filter((e) => !e.disabled).flatMap((e) => e.changes))
      .filter((c) => c.key === "system.stats.body.value");
    assert.equal(statWith(b.system.stats.body.value, changes), b.flags[FB].fbcBody.body, `${b.name}: BODY`);
  }
});

test("a Memory Boost holds no Program: its Booster is carried, for the deck in the Cybersuite", () => {
  for (const b of bodies) {
    for (const i of b.items.filter((x) => x.type === "cyberware")) {
      for (const id of listOf(i)) assert.notEqual(b.items.find((x) => x._id === id).type, "program", `${b.name}: ${i.name}`);
      assert.ok((i.system.installedItems.usedSlots ?? 0) <= (i.system.installedItems.slots ?? 0), `${b.name}: ${i.name} isn't over its slots`);
    }
  }
  const sage = byName(bodies, "Raven Microcybernetics Sage");
  const held = new Set([...sage.system.installedItems.list, ...sage.items.flatMap(listOf)]);
  const speedy = byName(sage.items, "Speedy Gonzalvez");
  assert.ok(speedy && !held.has(speedy._id), "carried");
  assert.match(speedy.system.description.value, /Memory Boost/);
  assert.equal(byName(sage.items, "Memory Boost").system.installedItems.slots, 0);
});

test("Internal Hydraulics and implanted frames set their stats before other chrome's penalties", () => {
  const want = { "Internal Hydraulics Upgrade": 4, "Internal Hydraulics Upgrade, Tuned": 6, "Internal Hydraulics Upgrade, Perfected": 8 };
  for (const [name, n] of Object.entries(want)) {
    const changes = byName(hubItems, name).effects.flatMap((e) => e.changes);
    assert.deepEqual(changes.map((c) => c.key).sort(), ["system.stats.dex.value", "system.stats.move.value", "system.stats.ref.value"], name);
    for (const c of changes) assert.deepEqual([c.mode, c.value, c.priority], [4, String(n), 10], name);
  }
  const dragoon = byName(hubItems, "Dragoon Plating").effects.flatMap((e) => e.changes);
  assert.ok(dragoon.every((c) => c.mode === 2 && c.priority === null), "penalties ADD at the default priority, after the floor");
});

test("every body has a package to sell, and HL rolls in one formula", () => {
  const pkgs = parts.filter((p) => p.flags[FB].fbcPackage);
  assert.equal(pkgs.length, bodies.length);
  for (const p of pkgs) {
    const b = bodies.find((x) => x._id === p.flags[FB].fbcPackage.actor);
    assert.ok(b, `${p.name}: its body exists`);
    assert.equal(b.name, p.name);
    assert.equal(p.type, "gear");
    assert.ok(p.system.price.market > 5000, `${p.name}: ${p.system.price.market}`);
    const hl = p.flags[FB].fbcPackage.hl;
    assert.match(hl.roll, /^\d+d6( \+ (floor|ceil)\(\d+d6\/2\))?$/, `${p.name}: ${hl.roll}`);
  }
  const bio = parts.find((p) => p.flags[FB].biosystem);
  assert.equal(bio.system.type, "borgware");
  assert.equal(bio.system.humanityLoss.roll, "4d6");
  const starved = byName(parts, "Brain Starved").effects[0].changes;
  assert.deepEqual(starved.map((c) => [c.key, c.value]), [["bonuses.allActions", "-2"]]);
});

test("everything cites the 2070 books only", () => {
  const text = JSON.stringify([bodies, parts]);
  for (const bad of ["Corgo", "Going Metal", "Interface RED", "DLC", "CORE p.", "Black Chrome", "SoF 2045", "CEMK"]) assert.ok(!text.includes(bad), bad);
  for (const p of parts) assert.match(p.system.description.value, /Item Compendium \(2070\) • /, p.name);
});

test("the module is its own Foundry module that requires Neon Hub, at Neon Hub's version", () => {
  const hub = JSON.parse(readFileSync(path.join(root, "module.json"), "utf8"));
  const fb = JSON.parse(readFileSync(path.join(root, "full-borg/module.json"), "utf8"));
  assert.equal(fb.id, FB);
  assert.equal(fb.version, hub.version);
  assert.deepEqual(fb.relationships.requires.map((r) => r.id), ["cpr-neon-hub"]);
  for (const p of fb.packs) assert.ok(existsSync(path.join(root, "full-borg/packs/_source", p.name)), p.name);
  for (const f of [...fb.esmodules, ...fb.styles, ...fb.languages.map((l) => l.path)]) assert.ok(existsSync(path.join(root, "full-borg", f)), f);
  assert.ok(hub.relationships.recommends.some((r) => r.id === FB), "Neon Hub recommends it");
});

/* ------------------------------------------ */
/*  Go Metal's planning                       */
/* ------------------------------------------ */

const coreItem = (id, type, slots = 7, list = []) => ({ _id: id, type: "cyberware", name: `${type} (${slots} Option Slots)`, flags: {},
  system: { type, core: true, isFoundational: true, size: 1, installedItems: { list, slots, usedSlots: list.length } } });

test("planBody gives the body's items fresh ids and moves its box contents into the character's core boxes", () => {
  const body = byName(bodies, "Militech Kratos");
  let n = 0;
  const core = coreBoxes([coreItem("in", "cyberwareInternal"), coreItem("ex", "cyberwareExternal"), coreItem("fa", "fashionware")]);
  const plan = planBody(body.items, body.system.installedItems.list, core, () => `new${++n}`, body._id);
  const ids = new Set(plan.create.map((d) => d._id));
  assert.equal(ids.size, plan.create.length, "fresh ids are unique");
  assert.ok(!plan.create.some((d) => d.flags[FB]?.core), "the body's own boxes stay behind");
  assert.equal(plan.create.length, body.items.length - 3);
  for (const d of plan.create) {
    for (const c of listOf(d)) assert.ok(ids.has(c), `${d.name}: child ${c} is a new item`);
    assert.equal(d.flags[FB].body, body._id);
    assert.equal(d._key, undefined);
  }
  for (const id of plan.top) assert.ok(ids.has(id));
  const moved = (box) => plan.intoCore[box].map((id) => plan.create.find((d) => d._id === id).name).sort();
  assert.deepEqual(moved("in"), ["Cyberskull (FBC)", "Titanium Bones"]);
  assert.deepEqual(moved("ex"), ["Hidden Holster"]);
  // Without core boxes (a hand-built actor), the body's own boxes come along instead.
  const bare = planBody(body.items, body.system.installedItems.list, {}, () => `x${++n}`, body._id);
  assert.equal(bare.create.length, body.items.length);
  assert.deepEqual(bare.intoCore, {});
});

test("oldChrome takes out top-level chrome and core-box options, and leaves the Biosystem", () => {
  const items = [
    coreItem("in", "cyberwareInternal", 7, ["bones", "bio2"]),
    { _id: "arm", type: "cyberware", name: "Cyberarm", flags: {}, system: { type: "cyberArm", installedItems: { list: ["blade"] } } },
    { _id: "blade", type: "cyberware", name: "Mantis Blade", flags: {}, system: { type: "cyberArm" } },
    { _id: "bones", type: "cyberware", name: "Titanium Bones", flags: {}, system: { type: "cyberwareInternal" } },
    { _id: "bio", type: "cyberware", name: "Biosystem", flags: { [FB]: { biosystem: true } }, system: { type: "borgware" } },
    { _id: "bio2", type: "cyberware", name: "Biosystem", flags: {}, system: { type: "borgware" } },
    { _id: "gun", type: "weapon", name: "Pistol", flags: {}, system: {} }
  ];
  assert.deepEqual(oldChrome(items, ["in", "arm", "bio", "gun"]), [{ id: "bones", from: "in" }, { id: "arm", from: "actor" }]);
});

test("boxUpdate doubles a core box and hlFormula picks the roll", () => {
  const u = boxUpdate(coreItem("in", "cyberwareInternal", 7, ["a"]), ["b", "c"], { b: 1, c: 2 });
  assert.equal(u.name, "cyberwareInternal (14 Option Slots)");
  assert.equal(u["system.installedItems.slots"], FBC_CORE_SLOTS.cyberwareInternal);
  assert.deepEqual(u["system.installedItems.list"], ["a", "b", "c"]);
  assert.equal(u["system.installedItems.usedSlots"], 4);
  assert.equal(boxUpdate(coreItem("fa", "fashionware", 7), [])["system.installedItems.slots"], 7, "Fashionware isn't doubled");
  assert.equal(boxUpdate(coreItem("big", "cyberwareExternal", 20), [])["system.installedItems.slots"], 20, "never fewer slots");
  const hl = { static: 61, roll: "17d6 + ceil(2d6/2)" };
  assert.equal(hlFormula(hl, "roll"), "17d6 + ceil(2d6/2)");
  assert.equal(hlFormula(hl, "static"), "61");
  assert.equal(hlFormula(hl, "none"), "0");
});

/* ------------------------------------------ */
/*  Switching bodies: the FBC Baselines       */
/* ------------------------------------------ */

test("planMove: a new body costs its Humanity Loss, a used one caps Humanity, the Biosystem is paid for once", () => {
  assert.deepEqual(planMove({}, "a", 80), { first: true, cap: null, biosystemPaid: false, maxima: {} }, "meat going metal");
  const inA = { body: { id: "a" }, worn: ["a"], maxima: { a: 44 }, biosystem: true };
  assert.deepEqual(planMove(inA, "b", 40), { first: true, cap: null, biosystemPaid: true, maxima: { a: 44 } }, "a second body, never worn; A keeps the maximum it gave");
  const inB = { body: { id: "b" }, worn: ["a", "b"], maxima: { a: 44, b: 50 }, biosystem: true };
  assert.deepEqual(planMove(inB, "a", 50), { first: false, cap: 44, biosystemPaid: true, maxima: { a: 44, b: 50 } }, "back to the first");
  assert.equal(planMove({ body: null, worn: ["a"], maxima: { a: 44 } }, "a", 60).first, false, "left it, and back in");
  assert.equal(planMove({ body: { id: "a" }, worn: ["a"], biosystem: false }, "b", 40).biosystemPaid, false, "a Biosystem that never went in isn't paid for");
});

test("planMove: characters converted before maximums were kept", () => {
  const old = { body: { id: "b" }, worn: ["a", "b"] };
  assert.deepEqual(planMove(old, "c", 52), { first: true, cap: null, biosystemPaid: true, maxima: { b: 52 } }, "the body they're in is used, at the maximum they have");
  assert.deepEqual(planMove(old, "a", 52), { first: false, cap: null, biosystemPaid: true, maxima: { b: 52 } }, "an earlier one is used, its maximum unknown");
});

test("capHumanity holds the maximum and what's left of it, and never raises either", () => {
  assert.deepEqual(capHumanity({ value: 48, max: 50 }, 44), { max: 44, value: 44, emp: 4 });
  assert.deepEqual(capHumanity({ value: 31, max: 50 }, 44), { max: 44, value: 31, emp: 3 });
  assert.equal(capHumanity({ value: 31, max: 40 }, 44), null);
  assert.deepEqual(capHumanity({ value: 43, max: 40 }, 44), { max: 40, value: 40, emp: 4 });
  assert.equal(capHumanity({ value: 31, max: 40 }, null), null);
});

/** An actor with just what Go Metal touches: its update merges, and its maximum is EMP × 10 less what each body's chrome takes. */
function patient(takes) {
  const set = (o, key, v) => {
    const at = key.split(".");
    const last = at.pop();
    const to = at.reduce((x, k) => (x[k] ??= {}), o);
    const merge = (a, b) => (b && typeof b === "object" && !Array.isArray(b) && a && typeof a === "object" ? { ...a, ...Object.fromEntries(Object.entries(b).map(([k, x]) => [k, merge(a[k], x)])) } : b);
    to[last] = merge(to[last], v);
  };
  const items = [];
  items.get = (id) => items.find((i) => i.id === id);
  return {
    name: "Pat", items, flags: {}, isOwner: true,
    system: { installedItems: { list: [] }, stats: { emp: { value: 8, max: 8 } }, derivedStats: { humanity: { value: 80, max: 80 } } },
    getFlag(m, k) { return this.flags[m]?.[k]; },
    testUserPermission: () => true,
    async update(data) { for (const [k, v] of Object.entries(data)) set(this, k, v); },
    async updateEmbeddedDocuments() {},
    async uninstallItems() {},
    _calcMaxHumanity() { return 80 - items.reduce((n, i) => n + (takes[i.name] ?? 0), 0); },
    async setMaxHumanity() {
      const h = this.system.derivedStats.humanity;
      const max = this._calcMaxHumanity();
      if (h.max === h.value && max < h.max) h.value = max;
      h.max = max;
    }
  };
}

test("Go Metal, switch, switch back, leave, re-enter: each body is paid for once, and the chat says which it was", async (t) => {
  const { FBCOps } = await import("../full-borg/scripts/fbc-ops.js");
  const keep = Object.fromEntries(["game", "CONFIG", "foundry", "Roll", "ChatMessage", "Handlebars"].map((k) => [k, globalThis[k]]));
  t.after(() => Object.assign(globalThis, keep));
  const lang = JSON.parse(readFileSync(path.join(root, "full-borg/lang/en.json"), "utf8"));
  const text = (k, d = {}) => String(k.split(".").reduce((o, p) => o?.[p], lang) ?? k).replace(/\{(\w+)\}/g, (m, p) => d[p] ?? m);
  const wrap = (data) => ({ ...data, id: data._id, name: data.name, getFlag: (m, k) => data.flags?.[m]?.[k], toObject: () => structuredClone(data),
    system: { ...data.system, isInstalled: true } });
  const packed = (id, name, hl) => ({ id, name, items: [wrap({ _id: `${id}-arm`, name, type: "cyberware", flags: {}, system: { size: 0 } })], system: { installedItems: { list: [`${id}-arm`] } },
    getFlag: () => ({ body: 12, hl: { static: hl, roll: String(hl) } }) });
  const docs = { a: packed("a", "Body A", 20), b: packed("b", "Body B", 10) };
  const bio = wrap({ _id: "bio", name: "Biosystem", type: "cyberware", flags: { [FB]: { biosystem: true } }, system: { type: "borgware", humanityLoss: { static: 14, roll: "14" } } });
  let n = 0;
  const cards = [];
  globalThis.game = { user: { isGM: true }, users: [], time: { worldTime: 0 }, i18n: { format: text, localize: text },
    packs: { get: (id) => (id.endsWith("bodies-2070") ? { getDocument: async (k) => docs[k] } : { getIndex: async () => [{ _id: "bio", flags: { [FB]: { biosystem: true } } }], getDocument: async () => bio }) } };
  globalThis.CONFIG = { Item: { documentClass: {
    createDocuments: async (list, { parent }) => parent.items.push(...list.map(wrap)),
    deleteDocuments: async (ids, { parent }) => { for (const id of ids) parent.items.splice(parent.items.findIndex((i) => i.id === id), 1); } } } };
  globalThis.foundry = { utils: { randomID: () => `id${++n}` } };
  globalThis.Roll = class { constructor(f) { this.f = f; } async evaluate() { this.total = Number(this.f); return this; } async toMessage() {} };
  globalThis.ChatMessage = { getSpeaker: () => ({}), create: async (d) => cards.push(d.content) };
  globalThis.Handlebars = { escapeExpression: String };
  const pat = patient({ "Body A": 6, "Body B": 2, Biosystem: 4 });
  const h = () => [pat.system.derivedStats.humanity.value, pat.system.derivedStats.humanity.max];

  await FBCOps.goMetal(pat, "a");
  assert.deepEqual(h(), [46, 70], "80 less Body A's 20 and the Biosystem's 14");
  assert.match(cards.at(-1), /First time in this body: Humanity Loss 34/);
  await FBCOps.goMetal(pat, "b");
  assert.deepEqual(h(), [36, 74], "a new body costs its own, and no second Biosystem");
  assert.match(cards.at(-1), /First time in this body: Humanity Loss 10/);
  pat.system.derivedStats.humanity.value = 74; // therapy
  await FBCOps.goMetal(pat, "a");
  assert.deepEqual(h(), [70, 70], "back in Body A: nothing lost, held to its maximum");
  assert.match(cards.at(-1), /A body used before: no new loss, Humanity capped at 70/);
  assert.match(cards.at(-1), /DV17 Cybertech or Surgery, 4 hours/);
  await FBCOps.leaveBody(pat);
  assert.equal(FBCOps.isFBC(pat), false);
  assert.ok(FBCOps.hasBiosystem(pat));
  await FBCOps.goMetal(pat, "a");
  assert.deepEqual(h(), [70, 70], "leaving and coming back is no first time");
  assert.deepEqual(FBCOps.state(pat).maxima, { a: 70, b: 74 });
  assert.equal(pat.items.filter((i) => i.name === "Biosystem").length, 1);

  // Converted by an earlier release: no memory. The body they're in is used, at their maximum now.
  const old = patient({ "Body A": 6, "Body B": 2, Biosystem: 4 });
  old.flags[FB] = { fbc: { body: { id: "a", name: "Body A" }, worn: ["a"] } };
  old.items.push(wrap({ ...bio.toObject(), _id: "b1" }));
  Object.assign(old.system.derivedStats.humanity, { value: 40, max: 66 });
  await FBCOps.goMetal(old, "b");
  await FBCOps.goMetal(old, "a");
  assert.deepEqual([old.system.derivedStats.humanity.value, old.system.derivedStats.humanity.max], [30, 66], "B's 10, then A for nothing, at the 66 they had in it");
});
