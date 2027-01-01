/** What happens when the person at the keyboard is a player. The stand-ins refuse what Foundry's server would refuse. */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const MOD = "cpr-neon-hub";
const MATT = "monks-active-tiles";
const LEVEL = { INHERIT: -1, NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 };
const clone = (o) => structuredClone(o);
const gm = { id: "gm", name: "GM", isGM: true, active: true };
const gm2 = { id: "gm2", name: "Assistant", isGM: true, active: true };
const pat = { id: "pat", name: "Pat", isGM: false, active: true, character: null };
const sam = { id: "sam", name: "Sam", isGM: false, active: true, character: null };
const users = [gm, gm2, pat, sam];
users.get = (id) => users.find((u) => u.id === id) ?? null;
Object.defineProperty(users, "activeGM", { get: () => users.find((u) => u.isGM && u.active) ?? null });

const settings = new Map();
const notes = [];
const dialogs = [];
const hooks = {};
const docs = new Map();
const calls = [];
let answer = true;
let n = 0;

/** A document that knows who may do what, and refuses an update from anyone who doesn't own it. */
class Doc {
  constructor(data) {
    this.ownership = { default: 0 };
    this.flags = {};
    Object.assign(this, data);
    this._source = { ownership: clone(this.ownership) };
    this.uuid ??= `${this.constructor.name}.${this.id}`;
    docs.set(this.uuid, this);
  }
  getUserLevel(user = game.user) {
    if (user.isGM) return LEVEL.OWNER;
    const own = this.ownership[user.id] ?? this.ownership.default ?? 0;
    return own === LEVEL.INHERIT ? this.parent?.getUserLevel(user) ?? 0 : own;
  }
  testUserPermission(user, level) { return this.getUserLevel(user) >= (LEVEL[level] ?? level); }
  get isOwner() { return this.testUserPermission(game.user, "OWNER"); }
  get visible() { return this.testUserPermission(game.user, "LIMITED"); }
  getFlag(mod, key) { return this.flags[mod]?.[key]; }
  async update(data) {
    if (!this.isOwner) throw new Error(`${game.user.name} lacks permission to update ${this.uuid}`);
    for (const [k, v] of Object.entries(data)) k.split(".").reduce((o, p, i, a) => (i === a.length - 1 ? (o[p] = v) : (o[p] ??= {})), this);
    if (Object.keys(data).some((k) => k.startsWith("ownership"))) this._source.ownership = clone(this.ownership);
    return this;
  }
}
class Actor extends Doc {
  type = "character";
  items = [];
  constructor(data) { super(data); Object.assign(this, data); }
}
class Item extends Doc {}
class JournalEntry extends Doc {}
class JournalEntryPage extends Doc {}
class Scene extends Doc {}

Object.assign(globalThis, {
  Actor, Item, JournalEntry, JournalEntryPage, Scene, TokenDocument: class {},
  CONST: { DOCUMENT_OWNERSHIP_LEVELS: LEVEL },
  Handlebars: { escapeExpression: String },
  Hooks: { on: (name, fn) => ((hooks[name] ??= []).push(fn)), once() {}, callAll() {} },
  ChatMessage: { create: async () => null },
  ui: { notifications: { info: (m) => notes.push(m), warn: (m) => notes.push(m), error: (m) => notes.push(m) } },
  fromUuid: async (uuid) => docs.get(uuid) ?? null,
  fromUuidSync: (uuid) => docs.get(uuid) ?? null,
  foundry: {
    utils: {
      randomID: () => `id${++n}`, deepClone: clone,
      getProperty: (o, k) => k.split(".").reduce((x, p) => x?.[p], o),
      hasProperty: (o, k) => k.split(".").reduce((x, p) => x?.[p], o) !== undefined,
      mergeObject: (a, b) => {
        const merge = (x, y) => { for (const [k, v] of Object.entries(y)) x[k] = v && typeof v === "object" && !Array.isArray(v) ? merge(x[k] ?? {}, v) : v; return x; };
        return merge(clone(a), b);
      }
    },
    applications: {
      api: {
        ApplicationV2: class { render() {} close() { this._onClose?.({}); } }, HandlebarsApplicationMixin: (B) => B,
        DialogV2: { confirm: async (o) => { dialogs.push(o.content); return answer; } }
      },
      ux: { TextEditor: { implementation: {} } },
      sheets: { journal: { JournalEntrySheet: class {} } }
    },
    canvas: { placeables: { Token: class {} } }
  }
});
globalThis.game = {
  user: gm, users, actors: [], items: [], modules: new Map(), packs: new Map(), journal: new Map(), time: { worldTime: 0 },
  i18n: { lang: "en", localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}`, has: () => false },
  socket: { on: (name, fn) => { game.socket.hear = fn; }, emit() {} },
  settings: {
    register() {},
    get: (mod, key) => {
      if (!settings.has(`${mod}.${key}`)) { if (mod === MATT) throw new Error("not registered"); return undefined; }
      return clone(settings.get(`${mod}.${key}`));
    },
    // Every setting here is the world's.
    set: async (mod, key, value) => {
      if (!game.user.isGM) throw new Error(`${game.user.name} lacks permission to change ${key}`);
      settings.set(`${mod}.${key}`, clone(value));
    }
  }
};
const as = async (user, fn) => {
  const was = game.user;
  game.user = user;
  try { return await fn(); } finally { game.user = was; }
};
const noGM = async (fn) => {
  gm.active = gm2.active = false;
  try { return await fn(); } finally { gm.active = gm2.active = true; }
};
beforeEach(() => { notes.length = dialogs.length = calls.length = 0; answer = true; game.user = gm; });

const { HubSocket } = await import("../scripts/socket.js");
const { Compat } = await import("../scripts/compat.js");
const { HQStore, normalizeHQ, canView, isCrew } = await import("../scripts/hq/hq-data.js");
const { HQOps } = await import("../scripts/hq/hq-ops.js");
HubSocket.init();
HQOps.init();

const wealth = (value) => ({ wealth: { value, transactions: [] } });
const rook = new Actor({ id: "rook", name: "Rook", ownership: { default: 0, pat: 3 }, system: wealth(50000) });
const vex = new Actor({ id: "vex", name: "Vex", ownership: { default: 0, sam: 3 }, system: wealth(50000) });
game.actors = [rook, vex];
game.actors.get = (id) => game.actors.find((a) => a.id === id);

/** A player's request as it reaches the GM: who sent it is the server's word. */
const ask = (op, payload, from) => new Promise((resolve, reject) => {
  game.socket.emit = (name, msg) => (msg.kind === "response" ? (msg.ok ? resolve(msg.result) : reject(new Error(msg.error))) : null);
  game.socket.hear({ kind: "request", op, payload, gmId: "gm", requestId: `r${++n}` }, from.id);
});

/* ------------------------------------------ */

test("an HQ everyone may see is still only its crew's to spend", async () => {
  await HQStore.save(normalizeHQ({ id: "hq1", name: "Clinic", ip: 200, crew: [vex.uuid], playersSeeAll: true }));
  const hq = HQStore.get("hq1");
  assert.deepEqual([canView(hq, pat), isCrew(hq, pat), isCrew(hq, sam), isCrew(hq, gm2)], [true, false, true, true]);
  await assert.rejects(ask("hq.request", { op: "purchase", id: "hq1", key: "medbay", payment: { mode: "split" } }, pat), /NotOnCrew/);
  assert.equal(dialogs.length, 0, "the GM isn't even asked");
  assert.equal(HQStore.get("hq1").ip, 200);
  await assert.rejects(ask("hq.request", { op: "awardIP", id: "hq1", amount: 500 }, sam), /NotAllowed/, "nobody awards themselves HQ IP");
});

test("the GM is told what a request costs in eurobucks and who pays, and the log names who asked", async () => {
  await HQStore.save(normalizeHQ({ id: "hq1", name: "Clinic", ip: 200, crew: [vex.uuid, rook.uuid] }));
  await ask("hq.request", { op: "purchase", id: "hq1", key: "serverRoom", payment: { mode: "split" } }, pat);
  assert.match(dialogs[0], /PaidSplit.*20,000eb/);
  assert.equal(vex.system.wealth.value, 40000);
  const entry = HQStore.get("hq1").log.find((e) => e.delta === -40);
  assert.equal(entry.user, "Pat");
  await HQStore.save(normalizeHQ({ id: "hq1", name: "Clinic", ip: 200, crew: [vex.uuid, rook.uuid] }));
  await assert.rejects(ask("hq.request", { op: "purchase", id: "hq1", key: "serverRoom", payment: { mode: "one", uuid: vex.uuid } }, pat), /NotAllowed/, "another character's wallet");
  answer = false;
  await assert.rejects(ask("hq.request", { op: "purchase", id: "hq1", key: "serverRoom", payment: { mode: "one", uuid: rook.uuid } }, pat), /Declined/);
  assert.match(dialogs.at(-1), /PaidBy.*Rook/);
});

test("with no GM on, a request says so at once", async () => {
  await noGM(() => as(pat, () => assert.rejects(HQOps.perform("payRent", { id: "hq1" }), /NoGM/)));
});

test("only the GM opens windows on other people's screens", async () => {
  HubSocket.onOpen("openTest", (p) => calls.push(p.x));
  await as(pat, async () => {
    game.socket.hear({ kind: "event", event: "openTest", payload: { x: "sam" }, userIds: ["pat"] }, "sam");
    game.socket.hear({ kind: "event", event: "openTest", payload: { x: "gm" }, userIds: ["pat"] }, "gm");
    await Promise.resolve();
    assert.deepEqual(calls, ["gm"]);
    // No GM on: a hub button runs on the clicking player's client.
    await noGM(async () => game.socket.hear({ kind: "event", event: "openTest", payload: { x: "tile" }, userIds: ["pat"] }, "sam"));
    assert.deepEqual(calls, ["gm", "tile"]);
  });
});

test("whose character: the assigned one, else the only one owned, never a guess between two", async () => {
  await as(pat, () => assert.equal(Compat.ownCharacter(), rook));
  assert.equal(Compat.ownCharacter(), null, "a GM owns everyone");
  const spare = new Actor({ id: "spare", name: "Spare", ownership: { default: 0, pat: 3 }, system: {} });
  game.actors.push(spare);
  await as(pat, () => assert.equal(Compat.ownCharacter(), null));
  pat.character = spare;
  await as(pat, () => assert.equal(Compat.ownCharacter(), spare));
  pat.character = null;
  game.actors.pop();
});

/* ------------------------------------------ */

const { NeonClock } = await import("../scripts/calendar/neon-clock.js");
const { Clock } = await import("../scripts/calendar/clock.js");

test("a player trusted with the clock moves it a day at most", async () => {
  const moved = [];
  Clock.advance = async (s) => moved.push(s);
  const may = NeonClock.userMayControl;
  NeonClock.userMayControl = () => false;
  await assert.rejects(NeonClock.advanceFor(pat, 60), /NoControl/);
  NeonClock.userMayControl = () => true;
  await NeonClock.advanceFor(pat, 3600);
  await assert.rejects(NeonClock.advanceFor(pat, 86400 * 365), /TooFar/);
  await assert.rejects(NeonClock.advanceFor(pat, Infinity), /TooFar/);
  NeonClock.userMayControl = may;
  assert.deepEqual(moved, [3600]);
});

/* ------------------------------------------ */

const { LifestyleOps } = await import("../scripts/lifestyle/ls-ops.js");
LifestyleOps.init();

test("a player asks for lifestyle items on sale, not for one off a character's sheet with terms of their own", async () => {
  const flags = { [MOD]: { lifestyle: { category: "loan", monthly: 0, loan: { principal: 9000000 } } } };
  const mine = new Item({ id: "forged", name: "Free Money", parent: rook, flags, ownership: { default: 3 } });
  const hidden = new Item({ id: "hidden", name: "GM's Loan", flags });
  const open = new Item({ id: "open", name: "Loan", flags, ownership: { default: 2 } });
  for (const item of [mine, hidden]) await assert.rejects(ask("ls.request", { op: "add", actor: rook.uuid, source: item.uuid }, pat), /NotAllowed/, item.name);
  await assert.rejects(ask("ls.request", { op: "add", actor: rook.uuid, source: "Item.gone" }, pat), /NoItem/);
  assert.equal(dialogs.length, 0);
  answer = false;
  await assert.rejects(ask("ls.request", { op: "add", actor: rook.uuid, source: open.uuid, principal: 10 }, pat), /Declined/);
  assert.match(dialogs[0], /9,000,000eb/, "the GM sees the loan's own size, not the one the request claims");
  await assert.rejects(ask("ls.request", { op: "add", actor: vex.uuid, source: open.uuid }, pat), /Not/, "another player's character");
});

/* ------------------------------------------ */

const { WorldOps } = await import("../scripts/journal/world-ops.js");
const { NeonJournal } = await import("../scripts/journal/journal-app.js");

test("a character who changed hands: the new owner is given the journal, and nobody loses it", async () => {
  const entry = new JournalEntry({ id: "jr", name: "Rook", ownership: { default: 0, sam: 3 }, flags: {} });
  const was = WorldOps.journalOf;
  WorldOps.journalOf = (a) => (a === rook ? entry : null);
  await as(pat, () => assert.ok(WorldOps.journalless().includes(rook), "offered, since they can't see the one there is"));
  assert.equal(await WorldOps.characterJournal(rook), entry);
  assert.deepEqual(entry.ownership, { default: 0, sam: 3, pat: 3 });
  await as(pat, () => assert.ok(!WorldOps.journalless().includes(rook)));
  WorldOps.journalOf = was;
});

test("an entry shown to a player keeps its GM pages back, and what was lent is returned on closing", async () => {
  const entry = new JournalEntry({ id: "e1", name: "Afterlife" });
  const page = (id, own) => new JournalEntryPage({ id, parent: entry, ownership: { default: own } });
  const [open, secret] = [page("p1", LEVEL.INHERIT), page("p2", LEVEL.NONE)];
  entry.pages = [open, secret];
  game.journal.set("e1", entry);
  await as(pat, () => {
    const app = new NeonJournal();
    // Foundry's Journal._showEntry, on the player's client.
    entry.ownership.pat = LEVEL.OBSERVER;
    app.temp.set("e1", null);
    assert.deepEqual([app.pageVisible(entry, open), app.pageVisible(entry, secret)], [true, false]);
    app._onClose({});
    assert.equal(entry.getUserLevel(pat), LEVEL.NONE, "the entry is shut again");
    // One page shown: that page alone.
    secret.ownership.pat = LEVEL.OBSERVER;
    app.temp.set("e1", "p2");
    assert.deepEqual([app.pageVisible(entry, open), app.pageVisible(entry, secret)], [false, true]);
    app._onClose({});
    assert.equal(secret.getUserLevel(pat), LEVEL.NONE);
  });
});

/* ------------------------------------------ */

const { RideEffects } = await import("../scripts/items/ride-effects.js");
const { RideMounts } = await import("../scripts/items/ride-mounts.js");
const { HubHover } = await import("../scripts/hub/hover.js");

test("one client sees to a vehicle's numbers: the active GM's, or with none on the owner who made the change", async () => {
  const ride = new Actor({ id: "ride", name: "Vaquero", ownership: { default: 0, pat: 3 } });
  const who = (user) => as(user, () => RideEffects.leads(ride, "pat"));
  assert.deepEqual([await who(gm), await who(gm2), await who(pat), await who(sam)], [true, false, false, false]);
  await noGM(async () => {
    assert.deepEqual([await who(pat), await who(sam)], [true, false]);
    assert.equal(await as(sam, () => RideEffects.leads(ride, "sam")), false, "not their vehicle");
  });
});

test("a free mount weapon is the GM's to give", async () => {
  await as(pat, () => assert.rejects(RideMounts.mount(rook, "gun"), /GMOnly/));
});

test("a hub button that can't run without a GM says so", async () => {
  const doc = { id: "b", x: 0, y: 0, width: 100, height: 50, sort: 0, hidden: false, flags: { [MATT]: { actions: [{}] } }, getFlag: () => "b" };
  let pos = { x: 10, y: 10 };
  globalThis.canvas = { ready: true, tokens: { active: true }, stage: {}, scene: { tiles: [doc] }, tiles: { get: () => ({ id: "b", mesh: {}, document: doc }) }, app: { renderer: { events: { pointer: { getLocalPosition: () => pos } } } } };
  const click = { target: { id: "board" } };
  settings.set(`${MATT}.allow-player`, false);
  await as(pat, async () => {
    assert.equal(HubHover.clicked(click), false, "a GM is on");
    await noGM(() => {
      assert.equal(HubHover.clicked(click), true);
      assert.deepEqual(notes, ["NEONHUB.Error.NoGM"]);
      assert.equal(HubHover.clicked({ target: { id: "chat" } }), false, "a window over it");
      settings.set(`${MATT}.allow-player`, true);
      assert.equal(HubHover.clicked(click), false, "the player's own client runs it");
      settings.set(`${MATT}.allow-player`, false);
      pos = { x: 500, y: 10 };
      assert.equal(HubHover.clicked(click), false, "not on a button");
    });
  });
});
