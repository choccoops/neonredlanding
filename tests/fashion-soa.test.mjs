/** Style Check beside Night City: Style Over All: whose modifier, whose disguise roll, one district, and accessories. */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const SOA = "night-city-style-over-all";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const get = (o, k) => k.split(".").reduce((x, p) => x?.[p], o);
const set = (o, k, v) => {
  const parts = k.split(".");
  const last = parts.pop();
  parts.reduce((x, p) => (x[p] ??= {}), o)[last] = v;
};
const settings = new Map();
const registered = new Map();
const modules = new Map();
const rolls = [];
globalThis.foundry = {
  utils: { randomID: () => "x", deepClone: structuredClone, getProperty: get, hasProperty: (o, k) => get(o, k) !== undefined, setProperty: set, mergeObject: Object.assign },
  applications: { api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (B) => B } }
};
globalThis.Handlebars = { escapeExpression: (s) => String(s) };
globalThis.Hooks = { callAll() {}, on() {}, once() {} };
globalThis.ChatMessage = { getSpeaker: () => ({}) };
globalThis.Roll = class {
  constructor(formula) { this.formula = formula; }
  async evaluate() { return this; }
  async toMessage() { rolls.push(this.formula); }
};
globalThis.canvas = { scene: null };
const gm = { id: "gm", isGM: true, active: true };

/** A piece of clothing. Like Foundry, getFlag refuses the flags of a module that isn't active. */
const piece = (name, type, { slot = null, equipped = "equipped", style = "kitsch", price = 10, faction = null } = {}) => ({
  id: name, name, type: "clothing", uuid: `Item.${name}`,
  system: { type, style: "genericChic", equipped, price: { market: price } },
  flags: { [MOD]: { fashion: { style, faction } }, ...(slot ? { [SOA]: { styleData: { scSlot: slot } } } : {}) },
  getFlag(scope, key) {
    if (scope !== MOD && !modules.get(scope)?.active) throw new Error(`Flag scope "${scope}" is not valid or not currently active`);
    return this.flags[scope]?.[key];
  },
  toObject() { return structuredClone({ name: this.name, type: this.type, system: this.system, flags: this.flags }); }
});
const character = (items = []) => ({
  id: "v", uuid: "Actor.v", name: "V", type: "character", hasPlayerOwner: true, isOwner: true, bonuses: {},
  system: { stats: { cool: { value: 6 }, int: { value: 5 } }, wealth: { value: 9000, transactions: [] } },
  items, changed: [], made: [],
  getFlag: () => null,
  async update(data) { for (const [k, v] of Object.entries(data)) set(this, k, v); },
  async updateEmbeddedDocuments(type, data) { this.changed.push(...data); },
  async createEmbeddedDocuments(type, data) { this.made.push(...data); return data; }
});
globalThis.game = {
  user: gm, users: Object.assign([gm], { activeGM: gm }), actors: [], items: [], journal: [], packs: new Map(), modules,
  i18n: { translations: {}, localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}`, has: () => true },
  settings: {
    register: (m, k, o) => registered.set(k, o),
    get: (m, k) => (settings.has(k) ? settings.get(k) : registered.get(k)?.default ?? {}),
    set: async (m, k, v) => settings.set(k, v)
  }
};
const { FashionOps } = await import("../scripts/fashion/fashion-ops.js");
const { FashionApp } = await import("../scripts/fashion/fashion-app.js");
const { analyze, shoppingList, placeOf, fitIn, district, DISTRICTS } = await import("../scripts/fashion/fashion-data.js");
const { soaDistrict } = await import("../scripts/fashion/soa.js");
FashionOps.register();

/** Style Over All, saying what it's told to about any look. */
function installSoa(fit = { plus: 1, minus: 0, dvUp: 0 }) {
  const asked = [];
  const opened = [];
  modules.set(SOA, { active: true, api: {
    getStyleSummary: (actor, opts) => (asked.push(opts), { fit: typeof fit === "function" ? fit(opts) : fit }),
    openWardrobe: (actor, opts) => (opened.push([actor.id, opts]), "wardrobe")
  } });
  return { asked, opened };
}
const suit = () => [
  piece("Shirt", "top", { style: "neoMilitarism", price: 500 }), piece("Trousers", "bottoms", { style: "neoMilitarism", price: 500 }),
  piece("Loafers", "footwear", { style: "neoMilitarism", price: 500 }), piece("Signet", "jewelry", { style: "neoMilitarism", price: 5000 })
];
beforeEach(() => {
  modules.clear();
  settings.clear();
  rolls.length = 0;
});

/* ---------------------------------------- */
/*  The modifier                            */
/* ---------------------------------------- */

test("without Style Over All, or with it switched off, the district modifier is Neon Hub's own", () => {
  const v = character(suit());
  const own = fitIn(FashionOps.analyze(v), district("corporate-plaza"), FashionOps.credContext(v));
  assert.equal(own.modifier, 2);
  assert.deepEqual(FashionOps.fit(v, "corporate-plaza"), own);
  installSoa();
  modules.get(SOA).active = false;
  assert.deepEqual(FashionOps.fit(v, "corporate-plaza"), own);
  assert.ok(FashionOps.fits(v).every((f) => f.rules === undefined));
});

test("with it, the modifier is Style Over All's alone; the score, reasons and warnings stay", () => {
  const v = character(suit());
  const own = FashionOps.fit(v, "corporate-plaza");
  const { asked } = installSoa();
  assert.deepEqual(FashionOps.fit(v, "corporate-plaza"), { ...own, modifier: 1, dvUp: 0, rules: "soa" });
  assert.deepEqual(asked[0], { district: "CORPORATE_PLAZA", gate: null });
  const fits = FashionOps.fits(v);
  assert.equal(fits.length, DISTRICTS.length);
  assert.ok(fits.every((f) => f.rules === "soa" && f.modifier === 1), "every row of the Districts tab too");
  assert.ok(fits.every((f, i) => !i || fits[i - 1].fit >= f.fit), "still sorted by Neon Hub's score");
  installSoa({ plus: 0, minus: 2, dvUp: 0 });
  assert.equal(FashionOps.fit(v, "corporate-plaza").modifier, -2, "the GM's penalty mode");
  assert.equal(FashionOps.fit(v, "nowhere"), null);
});

test("the setting keeps Neon Hub's rules; by default Style Over All's apply", () => {
  assert.equal(registered.get("fashionRules").default, "auto");
  assert.equal(registered.get("fashionRules").scope, "world");
  const v = character(suit());
  const { asked } = installSoa();
  settings.set("fashionRules", "hub");
  assert.equal(FashionOps.fit(v, "corporate-plaza").modifier, 2);
  assert.equal(asked.length, 0);
});

test("an error in Style Over All doesn't take the window down, or bring the second bonus back", (t) => {
  t.mock.method(console, "warn", () => {});
  installSoa(() => { throw new Error("no config"); });
  assert.equal(FashionOps.fit(character(suit()), "corporate-plaza").modifier, 0);
});

/* ---------------------------------------- */
/*  The window                              */
/* ---------------------------------------- */

const app = (actor, tab) => {
  const a = new FashionApp();
  Object.defineProperty(a, "actor", { value: actor });
  a.tab = tab;
  a.district = "corporate-plaza";
  a.disguiseAs = "arasaka";
  return a;
};

test("Disguise: Neon Hub's roll without Style Over All, its Wardrobe at Pass as with it", async () => {
  const v = character(suit());
  const disguise = FashionApp.DEFAULT_OPTIONS.actions.disguise;
  const window = app(v, "factions");
  let context = await window._prepareContext();
  assert.equal(context.disguise.soa, false);
  assert.equal(context.disguise.base, 6);
  assert.ok(context.disguise.modifier);
  assert.equal(context.fit.soa, false);
  await disguise.call(window);
  assert.equal(rolls.length, 1);
  assert.match(rolls[0], /^1d10 \+ 6 \+ /);

  const { opened } = installSoa();
  context = await window._prepareContext();
  assert.equal(context.disguise.soa, true);
  assert.equal(context.disguise.base, null);
  assert.equal(context.disguise.modifier, null);
  assert.equal(context.disguise.canRoll, true);
  assert.equal(context.fit.soa, true);
  assert.equal(context.fit.modifier, "+1");
  await disguise.call(window);
  assert.deepEqual(opened, [["v", { fold: "pass" }]]);
  assert.equal(rolls.length, 1, "nothing rolled here");

  settings.set("fashionRules", "hub");
  await disguise.call(window);
  assert.equal(rolls.length, 2);
  assert.equal(opened.length, 1);
});

test("where Style Over All raises the DV instead, the window says so", async () => {
  installSoa({ plus: 0, minus: 0, dvUp: 2 });
  const context = await app(character(suit()), "look")._prepareContext();
  assert.equal(context.fit.modifier, 'NEONHUB.Fashion.DvUp {"n":2}');
});

/* ---------------------------------------- */
/*  One district                            */
/* ---------------------------------------- */

/** A scene whose flag updates call the sync again, as updateScene does. */
function makeScene(flags = {}) {
  const scene = {
    flags, writes: 0,
    getFlag: (m, k) => flags[m]?.[k],
    async setFlag(m, k, v) {
      this.writes++;
      (flags[m] ??= {})[k] = v;
      await FashionOps.syncDistrict(this, { flags: { [m]: { [k]: v } } });
    },
    async unsetFlag(m, k) {
      this.writes++;
      delete flags[m]?.[k];
      await FashionOps.syncDistrict(this, { flags: { [m]: { [`-=${k}`]: null } } });
    }
  };
  return scene;
}

test("the scene's district set in one module is set in the other, once", async () => {
  installSoa();
  const scene = makeScene({ [SOA]: { sceneStyle: { district: "KABUKI", gate: "lizzies" } } });
  await FashionOps.setSceneDistrict(scene, "west-wind");
  assert.deepEqual(scene.flags[SOA].sceneStyle, { district: "WEST_WIND", gate: null }, "the old district's venue goes");
  assert.equal(scene.writes, 2);
  await scene.setFlag(SOA, "sceneStyle", { district: "JAPANTOWN", gate: "clouds" });
  assert.equal(FashionOps.sceneDistrict(scene), "japantown");
  assert.equal(scene.flags[SOA].sceneStyle.gate, "clouds", "the venue picked with it stays");
  assert.equal(scene.writes, 4);
  await scene.setFlag(SOA, "sceneStyle", { district: "LAGUNA_BEND", gate: null });
  assert.equal(FashionOps.sceneDistrict(scene), "japantown", "a place Neon Hub doesn't have changes nothing here");
  await FashionOps.setSceneDistrict(scene, "");
  assert.equal(scene.flags[SOA].sceneStyle.district, null, "cleared here, cleared there");
});

test("no Style Over All, or another GM's client: nothing is written", async () => {
  const scene = makeScene();
  await FashionOps.setSceneDistrict(scene, "kabuki");
  assert.deepEqual(Object.keys(scene.flags), [MOD]);
  installSoa();
  game.users.activeGM = { id: "other" };
  await FashionOps.setSceneDistrict(scene, "japantown");
  game.users.activeGM = gm;
  assert.equal(scene.flags[SOA], undefined);
});

/* ---------------------------------------- */
/*  Accessories                             */
/* ---------------------------------------- */

const buy = async (worn, ...bought) => {
  const v = character(worn);
  globalThis.fromUuid = async (u) => bought.find((b) => b.uuid === u) ?? null;
  await FashionOps.buy(v, bought.map((b) => b.uuid));
  assert.equal(v.made.length, bought.length);
  return v.changed.map((c) => c._id);
};

test("buying gloves leaves the hat on, and a hat takes off only the hat", async () => {
  const hat = () => piece("Fedora", "hats", { slot: "hat" });
  const gloves = () => piece("Grip Gloves", "hats", { slot: "gloves" });
  assert.deepEqual(await buy([hat()], gloves()), []);
  assert.deepEqual(await buy([hat(), gloves()], piece("Snapback", "hats", { slot: "hat" })), ["Fedora"]);
  assert.deepEqual(await buy([hat(), gloves()], piece("Lace Gloves", "hats", { slot: "gloves" })), ["Grip Gloves"]);
  assert.deepEqual(await buy([hat()], gloves(), piece("Scarf", "hats", { slot: "scarf" })), []);
  installSoa();
  assert.deepEqual(await buy([hat()], gloves()), [], "with Style Over All active too");
});

test("everything else is replaced by type, as before", async () => {
  assert.deepEqual(await buy([piece("Old Hat", "hats")], piece("New Hat", "hats", { slot: "hat" })), ["Old Hat"], "a hat with no slot is a hat");
  assert.deepEqual(await buy([piece("Kicks", "footwear", { slot: "shoes" })], piece("Boots", "footwear", { slot: "boots" })), ["Kicks"], "boots over shoes");
  assert.deepEqual(await buy([piece("Tee", "top", { slot: "shirt" })], piece("Tank", "top", { slot: "undershirt" })), ["Tee"]);
  assert.equal(placeOf({ type: "hats", slot: "mask" }), "hats", "the Oni Mask fills the hat's place");
});

test("the shopping list and the Look tab tell gloves from a hat", async () => {
  const gloves = { name: "Grip Gloves", type: "hats", slot: "gloves", style: "kitsch", price: 5 };
  const hat = { name: "Beanie", type: "hats", slot: "hat", style: "kitsch", price: 10 };
  const list = shoppingList(analyze({ clothing: [gloves] }), [gloves, hat], { style: "kitsch", budget: 100 });
  assert.deepEqual(list.buy.map((b) => [b.name, b.replaces]), [["Beanie", null]]);
  assert.deepEqual(list.kit.clothing.map((c) => c.name), ["Grip Gloves", "Beanie"]);
  const { slots } = await app(character([piece("Grip Gloves", "hats", { slot: "gloves" })]), "look")._prepareContext();
  assert.equal(slots.find((s) => s.type === "NEONHUB.Fashion.Type.hats").piece, null);
  assert.equal(slots.at(-1).type, "NEONHUB.Fashion.Type.accessory");
  assert.equal(slots.at(-1).piece.name, "Grip Gloves");
});

/* ---------------------------------------- */
/*  The compendium                          */
/* ---------------------------------------- */

test("every piece in the Fashion compendium has its Style Over All slot and colors", () => {
  const dir = path.join(root, "packs/_source/fashion-2070");
  assert.ok(existsSync(dir));
  const clothes = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8"))).filter((d) => d.type === "clothing");
  assert.equal(clothes.length, 92);
  for (const d of clothes) {
    const style = d.flags[SOA]?.styleData;
    assert.ok(style?.scSlot, d.name);
    assert.match(style.colors.primary, /^#[0-9a-f]{6}$/, d.name);
    assert.equal(!!style.faction, !!d.flags[MOD].fashion.faction, `${d.name}: a faction in one is a faction in both`);
    assert.equal(placeOf({ type: d.system.type, slot: style.scSlot }), d.system.type, `${d.name} fills its own type's place`);
  }
  assert.equal(new Set(DISTRICTS.map((d) => soaDistrict(d.id))).size, DISTRICTS.length);
});
