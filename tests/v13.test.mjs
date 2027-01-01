/** Foundry V13 / Cyberpunk RED 0.93: the world's item fixes, the pack data, and the Foundry names the module uses now. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const SYS = "cyberpunk-red-core";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (f) => readFileSync(path.join(root, f), "utf8");
const settings = new Map([[`${SYS}.dataModelVersion`, "50"]]);
const notes = [];
const modules = new Map();
let sidebar = [];
class Token {}
class Actor {}
class TokenDocument {}
class JournalEntry {}
class CoreJournalSheet {
  constructor(document) { this.document = document; }
  async render(...args) { return ["core", ...args]; }
}
Object.assign(globalThis, {
  Actor, TokenDocument, JournalEntry,
  Hooks: { on() {}, once() {}, callAll() {} },
  ui: { notifications: { info: (m) => notes.push(m), warn() {}, error() {} } },
  foundry: {
    utils: { deepClone: structuredClone, getProperty: (o, k) => k.split(".").reduce((x, p) => x?.[p], o), hasProperty: () => false, randomID: () => "id", mergeObject: Object.assign, expandObject: (o) => o },
    applications: {
      api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (B) => B },
      sheets: { journal: { JournalEntrySheet: CoreJournalSheet } },
      apps: { DocumentSheetConfig: { registerSheet: (doc, scope, cls, o) => { globalThis.__journal = { doc, scope, cls, o }; } } }
    },
    canvas: { placeables: { Token } }
  },
  CONST: { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 } },
  CONFIG: { Item: { documentClass: { updateDocuments: async (u) => sidebar.push(...u) } } }
});
globalThis.game = {
  user: { id: "gm", isGM: true },
  users: { activeGM: { id: "gm" } },
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}` },
  settings: { register: (m, k, o) => settings.has(`${m}.${k}`) || settings.set(`${m}.${k}`, o.default), get: (m, k) => settings.get(`${m}.${k}`), set: async (m, k, v) => settings.set(`${m}.${k}`, v) },
  modules, items: [], actors: [], scenes: [], packs: new Map(), journal: new Map()
};

const { ICONS, NEVER_CRIT, neverCrit, toSources } = await import("../scripts/items/v13-data.js");
const { V13Migration, v13Fix, V13_SETTING, V13_VERSION } = await import("../scripts/items/v13-migration.js");
const { BurstRounds } = await import("../scripts/items/burst-rounds.js");

const load = (base) => readdirSync(path.join(root, base), { recursive: true }).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(read(path.join(base, f))));
const docs = [...load("packs/_source"), ...load("full-borg/packs/_source")];
const TYPES = new Set(["ammo", "armor", "clothing", "cyberdeck", "cyberware", "drug", "gear", "itemUpgrade", "program", "skill", "vehicle", "weapon"]);
const items = docs.flatMap((d) => [d, ...(d.items ?? [])]).filter((d) => TYPES.has(d.type) && d.system);

const DEFAULT = { threshold: 0, count: 2, bonus: 5 };
const own = { [MOD]: { source2070: {} } };

test("sources: the book in 0.93's list, and no empty entry for no book", () => {
  assert.deepEqual(toSources({ book: "Core Rules (2070)", page: 3 }), [{ book: "Core Rules (2070)", page: 3 }]);
  assert.deepEqual([toSources({ book: " ", page: 0 }), toSources(undefined)], [[], []]);
});

test("the packs are in 0.93's shape: sources, no null ammoData, results with a description, no icon that's gone", () => {
  assert.ok(items.length > 17000, `${items.length} items`);
  for (const i of items) {
    assert.ok(!("source" in i.system), i.name);
    if (i.system.sources) assert.ok(i.system.sources.every((s) => s.book && typeof s.page === "number"), i.name);
    assert.notEqual(i.system.magazine?.ammoData, null, i.name);
    assert.ok(!ICONS[i.img], `${i.name}: ${i.img}`);
  }
  const results = docs.flatMap((d) => d.results ?? []);
  assert.equal(results.length, 332);
  for (const r of results) assert.ok(typeof r.description === "string" && !("text" in r) && !("documentCollection" in r), r._id);
});

test("every replacement icon exists: ours in assets, the system's in its source", (t) => {
  const core = process.env.CPR_SYSTEM ?? path.resolve(root, "../../reference/cyberpunk-red-core-v0.93.2/src");
  if (!existsSync(core)) t.diagnostic("CPR source not found; only ours are checked");
  for (const to of new Set(Object.values(ICONS))) {
    if (to.startsWith(`modules/${MOD}/`)) assert.ok(existsSync(path.join(root, to.replace(`modules/${MOD}/`, ""))), to);
    else if (existsSync(core)) assert.ok(existsSync(path.join(core, to.replace(`systems/${SYS}/`, ""))), to);
    assert.ok(!ICONS[to] && !to.includes("cyberpunk-red-dlc"), to);
  }
});

test("what can't cause Critical Injuries is set so, wherever it sits, and nothing else is", () => {
  for (const [type, names] of Object.entries(NEVER_CRIT)) {
    // Stun Gun is for the system's own, on a mook of ours; no pack carries one.
    for (const name of names.filter((n) => n !== "Stun Gun")) {
      const found = items.filter((i) => i.type === type && i.name === name);
      assert.ok(found.length, `${type} ${name} is in a pack`);
      for (const i of found) assert.deepEqual(i.system.damageCrit, { threshold: 0, count: 0, bonus: 5 }, name);
    }
  }
  for (const i of items.filter((d) => d.type === "ammo")) {
    const none = !!neverCrit(i);
    assert.equal(i.system.overrides?.crit?.override === true && i.system.overrides.crit.count === 0, none, i.name);
    if (/Can't cause Critical Injuries|no damage(?! to cover)/i.test(i.system.description?.value) && !/If any part deals no damage/.test(i.system.description.value)) assert.ok(none, i.name);
  }
  for (const i of items.filter((d) => ["weapon", "cyberware", "itemUpgrade"].includes(d.type) && !neverCrit(d))) {
    // "5s count as 6s for Critical Injuries" is a card's own rule (items-as-written.test.mjs lists them).
    if (i.system.damageCrit?.threshold === 5) assert.deepEqual(i.system.damageCrit, { threshold: 5, count: 2, bonus: 5 }, i.name);
    else assert.equal(i.system.damageCrit, undefined, i.name);
  }
  const crits = (type, name) => neverCrit(items.find((i) => i.type === type && i.name === name));
  assert.equal(crits("ammo", "Grenade (Laser)"), null, "its card says it causes them");
  assert.equal(crits("ammo", "Basic Ammunition (Rifle)"), null);
});

test("a world's copy: the icon and the crit rule, unless the GM set their own", () => {
  const baton = { name: "Stun Baton", type: "weapon", img: "x.svg", system: { damageCrit: DEFAULT }, flags: {} };
  assert.equal(v13Fix(baton), null, "not one of ours");
  assert.deepEqual(v13Fix(baton, { flags: own }), { "system.damageCrit": { threshold: 0, count: 0, bonus: 5 } }, "on one of our mooks");
  assert.equal(v13Fix({ ...baton, flags: own, system: { damageCrit: { threshold: 5, count: 2, bonus: 5 } } }), null, "a GM's own rule stays");
  const rubber = { name: "Arrow (Rubber)", type: "ammo", img: `systems/${SYS}/icons/compendium/ammo/bow_rubber.png`, flags: own, system: { type: "rubber", overrides: { crit: { override: false, ...DEFAULT } } } };
  assert.deepEqual(v13Fix(rubber), { img: `systems/${SYS}/icons/compendium/ammo/bow_rubber.svg`, "system.overrides.crit": { override: true, threshold: 0, count: 0, bonus: 0 } });
  // The system's migration sends copies to its DLC module's art.
  const chair = { name: "Spider Cyberchair", type: "gear", img: "modules/cyberpunk-red-dlc/icons/dlc/gear/cyberchair.svg", system: {}, flags: {} };
  assert.equal(v13Fix(chair), null, "someone else's item may use the DLC");
  assert.equal(v13Fix({ ...chair, flags: own }).img, `modules/${MOD}/assets/items/gear/cyberchair.svg`);
  const booze = { name: "Booze", type: "drug", img: `systems/${SYS}/icons/compendium/gear/generic_street_drugs.svg`, system: {}, flags: {} };
  assert.equal(v13Fix(booze).img, `systems/${SYS}/icons/compendium/drugs/generic_street_drugs.svg`, "a path the system lost is broken for anyone");
});

test("the world is fixed once, after the system's own migration, on actors and unlinked tokens too", async () => {
  V13Migration.init();
  const updates = [];
  const mook = (id) => ({ name: id, flags: own, items: [{ id: `${id}-b`, name: "Stun Baton", type: "weapon", img: "x", flags: {}, system: { damageCrit: DEFAULT } }, { id: `${id}-k`, name: "Knife", type: "weapon", img: "x", flags: {}, system: {} }],
    updateEmbeddedDocuments: async (type, u) => updates.push([id, type, u.map((x) => x._id)]) });
  const icons = [];
  game.items = [{ id: "z", name: "Booze", type: "drug", img: `systems/${SYS}/icons/compendium/gear/generic_street_drugs.svg`, flags: {}, system: {},
    effects: [{ id: "e", img: `systems/${SYS}/icons/compendium/gear/generic_street_drugs.svg` }], updateEmbeddedDocuments: async (type, u) => icons.push([type, u]) }];
  game.actors = [mook("a")];
  game.scenes = [{ tokens: [{ actorLink: false, actor: mook("t") }, { actorLink: true, actor: mook("linked") }] }];
  settings.set(`${SYS}.dataModelVersion`, "38");
  await V13Migration.ready();
  assert.deepEqual([updates, settings.get(`${MOD}.${V13_SETTING}`)], [[], 0], "the system hasn't migrated yet: wait");
  settings.set(`${SYS}.dataModelVersion`, "50");
  await V13Migration.ready();
  assert.deepEqual(updates, [["a", "Item", ["a-b"]], ["t", "Item", ["t-b"]]]);
  assert.deepEqual(sidebar, [{ _id: "z", img: `systems/${SYS}/icons/compendium/drugs/generic_street_drugs.svg` }]);
  assert.deepEqual(icons, [["ActiveEffect", [{ _id: "e", img: `systems/${SYS}/icons/compendium/drugs/generic_street_drugs.svg` }]]]);
  assert.equal(settings.get(`${MOD}.${V13_SETTING}`), V13_VERSION);
  assert.match(notes.at(-1), /V13\.Fixed.*3/);
  await V13Migration.ready();
  assert.equal(updates.length, 2, "once");
});

test("chrome guns and underbarrels spend their rounds: 0.93's own discharge only acts on weapons", () => {
  // Cyberpunk RED 0.93.2's dischargeItem and setWeaponAmmo.
  class Item {
    loadMixins() {
      this.bulletConsumption = (roll) => (roll.auto ? 10 : 1);
      this.setWeaponAmmo = (value) => { if (this.type === "weapon") this.update({ "system.magazine.value": this.system.magazine.value + parseInt(value, 10) }); };
      this.dischargeItem = (roll) => this.setWeaponAmmo(`${-this.bulletConsumption(roll)}`);
    }
    update(u) { this.system.magazine.value = u["system.magazine.value"]; }
  }
  BurstRounds.patch(Item.prototype);
  const gun = (type, value) => {
    const i = Object.assign(new Item(), { id: "g", name: "Gun", type, flags: {}, system: { magazine: { value }, installedItems: { list: [] } }, actor: { flags: {}, items: { get: () => null } } });
    i.loadMixins();
    i.loadMixins();
    return i;
  };
  for (const type of ["weapon", "cyberware", "itemUpgrade"]) {
    const i = gun(type, 4);
    i.dischargeItem({ auto: false });
    assert.equal(i.system.magazine.value, 3, type);
  }
  const low = gun("cyberware", 4);
  low.dischargeItem({ auto: true });
  assert.equal(low.system.magazine.value, 0, "never below empty");
});

test("MATT's Open Shop takes a V13 Token placeable", async () => {
  const { MATT } = await import("../scripts/matt.js");
  const actions = {};
  const app = { registerTileGroup() {}, registerTileAction: (m, k, a) => (actions[k] = a), triggerActions: {}, getForPlayers: () => [], getEntities: async () => [Object.assign(new Token(), { document: Object.assign(new TokenDocument(), { actor: shop }) })] };
  const shop = new Actor();
  MATT.registerActions(app);
  assert.equal(actions.openshop.ctrls[0].restrict(new Token()), true);
  assert.equal(actions.openshop.ctrls[0].restrict({}), false);
  assert.deepEqual(await actions.openshop.fn({ action: { data: {} } }), { entities: [shop] });
});

test("the month's name comes from either Simple Calendar", async () => {
  const { LifestyleStore } = await import("../scripts/lifestyle/ls-store.js");
  globalThis.SimpleCalendar = { api: { getCurrentMonth: () => ({ name: "June" }), getCurrentYear: () => ({ numericRepresentation: 2070 }) } };
  assert.match(LifestyleStore.monthLabel(LifestyleStore.month), /MonthN/, "neither is on");
  for (const id of ["foundryvtt-simple-calendar-reborn", "foundryvtt-simple-calendar"]) {
    modules.set(id, { active: true });
    assert.equal(LifestyleStore.monthLabel(LifestyleStore.month), "June 2070", id);
    modules.delete(id);
  }
});

test("opening a journal lands in the Neon Journal; compendium entries and the setting off get Foundry's own sheet", async () => {
  const { JournalTakeover } = await import("../scripts/journal/journal-sheet.js");
  const { NeonJournal } = await import("../scripts/journal/journal-app.js");
  JournalTakeover.register();
  const { doc, scope, cls, o } = globalThis.__journal;
  assert.deepEqual([doc, scope, o.makeDefault, Object.getPrototypeOf(cls)], [JournalEntry, MOD, true, CoreJournalSheet]);
  const opened = [];
  NeonJournal.open = async (entry, options) => opened.push([entry.id, options.pageId]);
  const entry = { id: "j1" };
  game.journal.set("j1", entry);
  const sheet = new cls(entry);
  assert.equal(await sheet.render({ force: true, pageId: "p" }), sheet, "V13 awaits it");
  await sheet.render(true, { pageId: "q" });
  await sheet.render({});
  assert.deepEqual(opened, [["j1", "p"], ["j1", "q"]], "refreshes draw nothing");
  assert.deepEqual(await new cls({ id: "c", pack: "x" }).render({ force: true }), ["core", { force: true }]);
  settings.set(`${MOD}.journalTakeover`, false);
  assert.deepEqual(await sheet.render({ force: true }), ["core", { force: true }]);
});

test("the names Foundry V12 used are gone, and V13's are there", () => {
  const main = read("scripts/main.js");
  for (const hook of ["getHeaderControlsActorSheetV2", "getHeaderControlsItemSheetV2", "getSceneContextOptions", "getSceneControlButtons"]) assert.ok(main.includes(`Hooks.on("${hook}"`), hook);
  for (const f of ["chrome-slots", "mook-rides", "modular", "ride-mounts"]) assert.match(read(`scripts/items/${f}.js`), /Hooks\.on\("renderActorSheetV2"/, f);
  assert.match(read("full-borg/scripts/main.js"), /getHeaderControlsActorSheetV2/);
  for (const m of ["module.json", "full-borg/module.json"]) {
    const j = JSON.parse(read(m));
    assert.deepEqual([j.compatibility.minimum, j.relationships.systems[0].compatibility], ["13", { minimum: "0.93.0", verified: "0.93.3" }], m);
    assert.ok(![...(j.relationships.requires ?? []), ...(j.relationships.recommends ?? [])].some((r) => /dlc|mmutons/.test(r.id)), m);
  }
});
