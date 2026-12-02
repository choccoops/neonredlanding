/** Armor that is chrome mends itself as days pass: each piece by its own rule, once a day, and the GM is told. */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const items = readdirSync(path.join(root, "packs/_source/items-2070")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source/items-2070", f), "utf8"))).filter((d) => d.system);
const lang = JSON.parse(readFileSync(path.join(root, "lang/en.json"), "utf8"));
const named = (n, type = "cyberware") => items.find((d) => d.name === n && d.type === type);
const hooks = {};
const chat = [];
const settings = new Map();
const text = (k) => k.split(".").reduce((o, p) => o?.[p], lang);
globalThis.Hooks = { on: (name, fn) => (hooks[name] = [...(hooks[name] ?? []), fn]) };
globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
globalThis.ChatMessage = { create: async (d) => chat.push(d) };
globalThis.game = {
  user: { id: "gm", isGM: true }, users: Object.assign([{ id: "gm", isGM: true }, { id: "pl", isGM: false }], { activeGM: { id: "gm" } }), items: [], actors: [], scenes: [], time: { worldTime: 0 },
  i18n: { localize: (k) => text(k) ?? k, format: (k, d) => String(text(k) ?? k).replace(/{(\w+)}/g, (m, p) => (p in d ? d[p] : m)) },
  settings: { register: (m, k, o) => settings.set(k, o.default), get: (m, k) => settings.get(k), set: async (m, k, v) => settings.set(k, v) }
};
const A = await import("../scripts/items/chrome-armor.js");
const R = await import("../scripts/items/chrome-repair.js");
const calendars = [];
A.ChromeArmor.init();
R.ChromeRepair.init({ calendars: { all: () => calendars, forActor: () => calendars[0] ?? null } });

const piece = (id, name, type = "cyberware", list = []) => { const d = structuredClone(named(name, type)); return { ...d, id, system: { ...d.system, installedItems: { ...(d.system.installedItems ?? {}), list } } }; };
const setPath = (o, p, v) => { const parts = p.split("."); let at = o; for (const k of parts.slice(0, -1)) at = at[k] ??= {}; at[parts.at(-1)] = v; };
function actorWith(name, body, ...list) {
  let n = 0;
  const actor = {
    id: name, name, isOwner: true, list,
    system: { installedItems: { list: body }, derivedStats: { hp: { value: 30, max: 40 } }, externalData: { currentArmorBody: { id: "", value: 0, max: 0 }, currentArmorHead: { id: "", value: 0, max: 0 } } },
    items: { get: (id) => actor.list.find((i) => i.id === id), [Symbol.iterator]: () => actor.list[Symbol.iterator]() },
    async createEmbeddedDocuments(type, data) {
      const docs = data.map((d) => ({ ...structuredClone(d), id: `${name}-armor${++n}`, parent: actor }));
      actor.list.push(...docs);
      return docs;
    },
    async updateEmbeddedDocuments(type, data) {
      for (const { _id, ...u } of data) for (const [k, v] of Object.entries(u)) setPath(actor.items.get(_id), k, v);
    },
    async deleteEmbeddedDocuments(type, ids) {
      actor.list = actor.list.filter((i) => !ids.includes(i.id));
    },
    async update(u) {
      for (const [k, v] of Object.entries(u)) setPath(actor, k, v);
    }
  };
  for (const i of list) i.parent = actor;
  return actor;
}
const armorOf = (actor, source) => A.ChromeArmor.companions(actor).find((a) => a.flags[MOD].chromeArmorOf === source);
const hurt = (actor, source, body, head = body) => Object.assign(armorOf(actor, source).system, { bodyLocation: { sp: armorOf(actor, source).system.bodyLocation.sp, ablation: body }, headLocation: { sp: armorOf(actor, source).system.headLocation.sp, ablation: head } });
const lost = (actor, source) => [armorOf(actor, source).system.bodyLocation.ablation, armorOf(actor, source).system.headLocation.ablation];
const date = (id, day) => ({ id, year: 2070, month: 3, day });
/** The calendars change (as their world setting's onChange says it), and the work it starts is waited for. */
async function calendar(...list) {
  calendars.splice(0, calendars.length, ...list);
  for (const fn of hooks[`${MOD}.calendarChanged`]) fn(list);
  await R.ChromeRepair.queue;
}

beforeEach(() => {
  chat.length = 0;
  game.actors = [];
  game.user = { id: "gm", isGM: true };
  settings.set(R.REPAIR_SETTING, "day");
});

test("in the pack: how each piece of armor chrome mends, and the chrome that adds to it; the tables by name say the same", () => {
  const own = items.filter((d) => !d.flags?.[MOD]?.corpochrome);  // a Corpochrome model mends as its base piece: corpochrome.test.mjs
  const rules = Object.fromEntries(own.filter((d) => d.flags?.[MOD]?.chromeArmor).map((d) => [d.name, d.flags[MOD].chromeArmor.repair ?? null]));
  assert.deepEqual(rules, { "Dragoon Plating": "day", "Dragoon Plating, Metalgear": "day", "Heavy Subdermal Plating": "healing", "Nano-Plating": "quiet", "Skin Weave": "healing", "Subdermal Armor": "healing", "Sycust Fleshweave": null });
  for (const d of own.filter((x) => x.flags?.[MOD]?.chromeArmor)) {
    assert.equal(R.repairRuleOf(d), rules[d.name], d.name);
    // A copy made before the rule was written on it: its flag has no `repair`, its name does.
    const old = { type: "cyberware", name: d.name, flags: { [MOD]: { chromeArmor: { sp: d.flags[MOD].chromeArmor.sp, kind: d.flags[MOD].chromeArmor.kind } } } };
    assert.equal(R.repairRuleOf(old), rules[d.name], `${d.name}: an older copy`);
  }
  // Each rule is what the piece's own entry says.
  const said = (n) => named(n).system.description.value.replace(/<[^>]+>/g, " ");
  assert.match(said("Skin Weave"), /1 SP per location each day of natural healing/);
  assert.match(said("Subdermal Armor"), /self-repair rules as Skin Weave/);
  assert.match(said("Heavy Subdermal Plating"), /1 SP per day of natural healing/);
  assert.match(said("Dragoon Plating"), /1 SP a day/);
  assert.match(said("Dragoon Plating, Metalgear"), /As Dragoon Plating/);
  assert.match(said("Nano-Plating"), /1 SP at the end of each day it loses none/);
  assert.match(said("Sycust Fleshweave"), /10 minutes of rest/);
  assert.deepEqual(named("Chitin").flags[MOD].chromeArmorRepair, { add: 1 });
  assert.deepEqual(named("Universal Booster").flags[MOD].chromeArmorRepair, { add: 1, on: ["healing"], kinds: ["skinweave", "subdermal"] });
  assert.equal(items.filter((d) => d.flags?.[MOD]?.chromeArmorRepair).length, 2);
  for (const n of ["Chitin", "Universal Booster"]) assert.deepEqual(R.repairModOf({ type: "cyberware", name: n, flags: {} }), named(n).flags[MOD].chromeArmorRepair, `${n}: an older copy`);
  assert.equal(R.repairModOf(named("Skin Weave")), null);
  assert.equal(R.repairRuleOf({ type: "cyberware", name: "Chitin", flags: {} }), null);
});

test("what a character's armor chrome mends a day: Chitin adds 1 to any of it, a Universal Booster 1 to Skinweave and Subdermal Armor on a day of healing", () => {
  const plan = (body, ...list) => R.repairPlan(list, body).map((p) => [p.name, p.rule, p.amount, p.with]);
  assert.deepEqual(plan(["s"], piece("s", "Skin Weave")), [["Skin Weave", "healing", 1, []]]);
  assert.deepEqual(plan([], piece("s", "Skin Weave")), [], "not installed");
  assert.deepEqual(plan(["s", "c"], piece("s", "Subdermal Armor"), piece("c", "Chitin")), [["Subdermal Armor", "healing", 2, ["Chitin"]]]);
  assert.deepEqual(plan(["s", "c", "u"], piece("s", "Skin Weave"), piece("c", "Chitin"), piece("u", "Universal Booster")), [["Skin Weave", "healing", 3, ["Chitin", "Universal Booster"]]]);
  assert.deepEqual(plan(["n", "u"], piece("n", "Nano-Plating"), piece("u", "Universal Booster")), [["Nano-Plating", "quiet", 1, []]], "its mending isn't natural healing");
  assert.deepEqual(plan(["h", "u"], piece("h", "Heavy Subdermal Plating"), piece("u", "Universal Booster")), [["Heavy Subdermal Plating", "healing", 1, []]], "plating is neither Skinweave nor Subdermal Armor");
  assert.deepEqual(plan(["d", "c"], piece("d", "Dragoon Plating"), piece("c", "Chitin")), [["Dragoon Plating", "day", 2, ["Chitin"]]]);
  assert.deepEqual(plan(["f", "c"], piece("f", "Sycust Fleshweave"), piece("c", "Chitin")), [], "ten minutes' rest, not a day");
});

test("the days that count: each once, and for Nano-Plating not the day it lost SP", () => {
  const span = { cal: "c1", from: 100, to: 103 };
  assert.equal(R.daysMending("day", span), 3);
  assert.equal(R.daysMending("day", span, { mended: { cal: "c1", day: 102 } }), 1, "two of them were counted already");
  assert.equal(R.daysMending("day", span, { mended: { cal: "c1", day: 110 } }), 0, "a date set back and forward again");
  assert.equal(R.daysMending("day", span, { mended: { cal: "other", day: 110 } }), 3, "another calendar's days are its own");
  assert.equal(R.daysMending("day", { cal: "c1", from: 103, to: 100 }), 0, "going back");
  assert.equal(R.daysMending("quiet", span, { hurt: { cal: "c1", day: 100 } }), 2);
  assert.equal(R.daysMending("quiet", span, { hurt: { cal: "c1", day: 99 } }), 3, "hurt the day before: that day is over");
  assert.equal(R.daysMending("quiet", { cal: "c1", from: 100, to: 101 }, { hurt: { cal: "c1", day: 100 } }), 0);
  assert.equal(R.daysMending("healing", span, { hurt: { cal: "c1", day: 100 } }), 3, "only Nano-Plating minds");
});

test("a day passes on the calendar: each piece mends by its rule through chrome armor's repair, once, and the GM gets a whispered card", async () => {
  const v = actorWith("V", ["skin", "chitin"], piece("skin", "Skin Weave"), piece("chitin", "Chitin"));
  const borg = actorWith("Adam", ["plate"], piece("plate", "Dragoon Plating"));
  const whole = actorWith("Whole", ["sub"], piece("sub", "Subdermal Armor"));
  const meat = actorWith("Meat", []);
  for (const a of [v, borg, whole]) await A.ChromeArmor.sync(a);
  game.actors = [v, borg, whole, meat];
  hurt(v, "skin", 5, 1);
  hurt(borg, "plate", 4);
  await calendar(date("c1", 10));
  assert.equal(chat.length, 0, "the first sight of a calendar is no day gone by");
  const repaired = [];
  const real = A.ChromeArmor.repair;
  A.ChromeArmor.repair = function (actor, options) {
    repaired.push([actor.name, options]);
    return real.call(this, actor, options);
  };
  await calendar(date("c1", 11));
  assert.deepEqual(repaired, [["V", { source: "skin", amount: 2 }], ["Adam", { source: "plate", amount: 1 }]]);
  assert.deepEqual([lost(v, "skin"), lost(borg, "plate"), lost(whole, "sub")], [[3, 0], [3, 3], [0, 0]]);
  assert.equal(chat.length, 2, "one card each for those who mended; none for the whole or the unarmored");
  assert.deepEqual(chat[0].whisper, ["gm"]);
  assert.match(chat[0].content, /Skin armor/);
  assert.match(chat[0].content, /<b>Skin Weave<\/b>: 2 SP back on the body, 1 on the head\. <em>\(with Chitin\)<\/em>/);
  assert.match(chat[1].content, /Dragoon Plating<\/b>: 1 SP back on the body, 1 on the head/);
  assert.deepEqual(armorOf(v, "skin").flags[MOD][R.MENDED_FLAG], { cal: "c1", day: armorOf(borg, "plate").flags[MOD][R.MENDED_FLAG].day });
  assert.deepEqual(meat.list, [], "no skin armor: untouched");
  // The same date said again, and the date set back a day and forward again: nothing twice.
  await calendar(date("c1", 11));
  await calendar(date("c1", 10));
  await calendar(date("c1", 11));
  assert.equal(repaired.length, 2);
  // Three days at once: three days' worth, never past whole.
  await calendar(date("c1", 14));
  assert.deepEqual(repaired.slice(2), [["V", { source: "skin", amount: 6 }], ["Adam", { source: "plate", amount: 3 }]]);
  assert.deepEqual([lost(v, "skin"), lost(borg, "plate")], [[0, 0], [0, 0]]);
  assert.match(chat.at(-1).content, /3 days went by/);
  // Someone else's client, or a player's: the lead GM does it.
  hurt(borg, "plate", 2);
  game.user = { id: "pl", isGM: false };
  await calendar(date("c1", 15));
  assert.deepEqual(lost(borg, "plate"), [2, 2]);
  game.user = { id: "gm", isGM: true };
  await calendar(date("c1", 16));
  assert.deepEqual(lost(borg, "plate"), [1, 1], "the day the lead GM saw go by");
  A.ChromeArmor.repair = real;
});

test("Nano-Plating mends at the end of a day it lost no SP; natural healing isn't for the Mortally Wounded, or waits for a day of rest", async () => {
  const v = actorWith("V", ["nano", "sub"], piece("nano", "Nano-Plating"), piece("sub", "Subdermal Armor"));
  await A.ChromeArmor.sync(v);
  game.actors = [v];
  await calendar(date("c1", 20));
  const plate = armorOf(v, "nano");
  // Hit today: CPR writes the ablation, and the day is written with it.
  plate._source = { system: { bodyLocation: { ablation: 0 }, headLocation: { ablation: 0 } } };
  const changes = { system: { bodyLocation: { sp: 12, ablation: 3 }, headLocation: { sp: 12, ablation: 0 } } };
  for (const fn of hooks.preUpdateItem) assert.equal(fn(plate, changes), true);
  assert.equal(changes.system.bodyLocation.ablation, 2, "its own rule first: 1 less");
  const day = R.ChromeRepair.today(v);
  assert.deepEqual(changes[`flags.${MOD}.${R.HURT_FLAG}`], day);
  hurt(v, "nano", 2, 0);
  plate.flags[MOD][R.HURT_FLAG] = day;
  // A repair is no loss, and other armor isn't marked.
  const mended = { "system.bodyLocation.ablation": 1 };
  plate._source = { system: { bodyLocation: { ablation: 2 } } };
  for (const fn of hooks.preUpdateItem) fn(plate, mended);
  assert.deepEqual(Object.keys(mended), ["system.bodyLocation.ablation"]);
  const other = { system: { bodyLocation: { sp: 11, ablation: 2 } } };
  armorOf(v, "sub")._source = { system: { bodyLocation: { ablation: 0 } } };
  for (const fn of hooks.preUpdateItem) fn(armorOf(v, "sub"), other);
  assert.equal(other[`flags.${MOD}.${R.HURT_FLAG}`], undefined);
  hurt(v, "sub", 2);
  // That day ends: nothing for the plating, 1 for the Subdermal Armor (a day of natural healing).
  await calendar(date("c1", 21));
  assert.deepEqual([lost(v, "nano"), lost(v, "sub")], [[2, 0], [1, 1]]);
  // A quiet day: 1.
  await calendar(date("c1", 22));
  assert.deepEqual([lost(v, "nano"), lost(v, "sub")], [[1, 0], [0, 0]]);
  // Mortally Wounded: no natural healing; the plating doesn't mind.
  hurt(v, "sub", 3);
  v.system.derivedStats.hp.value = 0;
  await calendar(date("c1", 23));
  assert.deepEqual([lost(v, "nano"), lost(v, "sub")], [[0, 0], [3, 3]]);
  v.system.derivedStats.hp.value = 20;
  // Only days of rest count: the calendar leaves natural healing alone, and a Rest reported by another module mends.
  settings.set(R.REPAIR_SETTING, "rest");
  await calendar(date("c1", 24));
  assert.deepEqual(lost(v, "sub"), [3, 3]);
  const lines = await R.ChromeRepair.healed(v, 2);
  assert.deepEqual(lines.map((l) => [l.name, l.days, l.body, l.head]), [["Subdermal Armor", 2, 2, 2]]);
  assert.deepEqual(lost(v, "sub"), [1, 1]);
  assert.deepEqual(chat.at(-1).whisper, ["gm"]);
  settings.set(R.REPAIR_SETTING, "day");
  assert.deepEqual(await R.ChromeRepair.healed(v, 2), [], "every day counts already: a Rest adds nothing on top");
  assert.deepEqual(lost(v, "sub"), [1, 1]);
});

test("with no calendars, a midnight of world time is the day", async () => {
  calendars.length = 0;
  R.ChromeRepair.snapshot();
  const borg = actorWith("Adam", ["plate"], piece("plate", "Dragoon Plating"));
  await A.ChromeArmor.sync(borg);
  game.actors = [borg];
  hurt(borg, "plate", 3);
  const tick = async (to, delta) => {
    game.time.worldTime = to;
    for (const fn of hooks.updateWorldTime) fn(to, delta);
    await R.ChromeRepair.queue;
  };
  await tick(3600, 3600);
  assert.deepEqual(lost(borg, "plate"), [3, 3], "an hour, same day");
  await tick(86400 + 60, 86400 - 3540);
  assert.deepEqual(lost(borg, "plate"), [2, 2]);
  assert.deepEqual(armorOf(borg, "plate").flags[MOD][R.MENDED_FLAG], { cal: "world", day: 1 });
  // With a calendar, the calendar is the day: the clock alone mends nothing more.
  calendars.push(date("c1", 1));
  await tick(2 * 86400 + 60, 86400);
  assert.deepEqual(lost(borg, "plate"), [2, 2]);
  calendars.length = 0;
});
