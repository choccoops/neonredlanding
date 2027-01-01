import { test } from "node:test";
import assert from "node:assert/strict";

// A small Foundry: world settings, two player characters, a GM, chat.
let n = 0;
const settings = new Map();
const chat = [];
const gm = { id: "gm", isGM: true, name: "GM", active: true };
const player = { id: "p1", isGM: false, name: "Pat", active: true };
const world = []; // actors made in play (Team Members)
const makeActor = (id, name, items = []) => ({
  id, uuid: `Actor.${id}`, name, img: `${id}.webp`, type: "character", hasPlayerOwner: true, isOwner: true, flags: {},
  system: { reputation: { value: 2, transactions: [] }, stats: { cool: { value: 6 } }, wealth: { value: 1000, transactions: [] } },
  items,
  testUserPermission: (u) => u.isGM || (u.id === "p1" && id === "v"),
  async update(data) {
    for (const [k, v] of Object.entries(data)) k.split(".").reduce((o, p, i, a) => (i === a.length - 1 ? (o[p] = v) : (o[p] ??= {})), this);
  },
  async createEmbeddedDocuments(type, list) {
    const made = list.map((d) => ({ ...structuredClone(d), id: `item${++n}` }));
    this.items.push(...made);
    return made;
  },
  async deleteEmbeddedDocuments(type, ids) {
    for (const id of ids) this.items.splice(this.items.findIndex((i) => i.id === id), 1);
  }
});
const ganger = { id: "oldrole", type: "role", name: "Ganger", system: { rank: 0 }, async update(d) { this.system.rank = d["system.rank"]; } };
const v = makeActor("v", "V", [ganger]);
const jackie = makeActor("j", "Jackie");
const actors = [v, jackie];
actors.get = (id) => actors.find((a) => a.id === id);

globalThis.foundry = {
  utils: {
    randomID: () => `id${++n}`,
    deepClone: (o) => structuredClone(o),
    getProperty: (o, k) => k.split(".").reduce((x, p) => x?.[p], o),
    mergeObject: (a, b) => {
      const merge = (x, y) => { for (const [k, v] of Object.entries(y)) x[k] = v && typeof v === "object" && !Array.isArray(v) ? merge(x[k] ?? {}, v) : v; return x; };
      return merge(a, b);
    },
    hasProperty: (o, k) => k.split(".").reduce((x, p) => x?.[p], o) !== undefined
  }
};
globalThis.Handlebars = { escapeExpression: (s) => String(s) };
const hooks = [];
globalThis.Hooks = { callAll: (...args) => hooks.push(args), on() {} };
// Dice: each roll takes the next number queued.
const dice = [];
globalThis.Roll = class {
  constructor(formula) { this.formula = formula; }
  async evaluate() { this.total = dice.shift() + (/\+ 1$/.test(this.formula) ? 1 : 0); return this; }
  async toMessage(m) { chat.push({ ...m, roll: this.formula, total: this.total }); }
};
globalThis.ui = { notifications: { info() {}, warn() {} } };
globalThis.fromUuid = async (uuid) => world.find((a) => a.uuid === uuid) ?? null;
globalThis.Actor = {
  createDocuments: async (list) => list.map((d) => {
    const a = { ...structuredClone(d), id: `npc${++n}`, async update(data) { for (const [k, v] of Object.entries(data)) k.split(".").reduce((o, p, i, arr) => (i === arr.length - 1 ? (o[p] = v) : (o[p] ??= {})), this); } };
    a.uuid = `Actor.${a.id}`;
    world.push(a);
    return a;
  })
};
// The two compendia the perks draw on, as the real packs' documents.
const fs = await import("node:fs");
const path = await import("node:path");
const packRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../packs/_source");
const packOf = (dir) => {
  const docs = fs.readdirSync(path.join(packRoot, dir)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(packRoot, dir, f), "utf8"))).filter((d) => d.type);
  return { getIndex: async () => docs, getDocument: async (id) => { const d = docs.find((x) => x._id === id); return d && { ...d, toObject: () => structuredClone(d) }; } };
};
const packs = { "cpr-neon-hub.lifestyle-2070": packOf("lifestyle-2070"), "cpr-neon-hub.mooks-2070": packOf("mooks-2070"), "cpr-neon-hub.fashion-2070": packOf("fashion-2070") };
globalThis.ChatMessage = { create: async (m) => chat.push(m), getSpeaker: () => ({}) };
const users = [gm, player];
globalThis.game = {
  user: gm,
  users: Object.assign(users, { activeGM: gm }),
  actors,
  journal: [],
  packs: { get: (id) => packs[id] ?? null },
  socket: { on() {}, emit() {} },
  i18n: { localize: (k) => k, format: (k, d) => `${k} ${JSON.stringify(d)}`, has: () => false },
  settings: {
    register() {},
    get: (mod, key) => settings.get(key) ?? ({ credAnnounce: true, credShowCrew: false, credPlayersBonds: false, calendars: [], lifestyleEra: "2070" }[key]),
    set: async (mod, key, value) => settings.set(key, structuredClone(value))
  }
};

const { CredStore } = await import("../scripts/cred/cred-store.js");
const { TeamStore } = await import("../scripts/cred/team-store.js");

test("a GM deed moves Standing, drops the rivals ticked, and tells the player on a new band", async () => {
  chat.length = 0;
  const out = await CredStore.adjust(v, "tyger-claws", 3, { reason: "Saved a lieutenant", rivals: ["mox"] });
  assert.deepEqual(out, [{ faction: "tyger-claws", from: 0, to: 3 }, { faction: "mox", from: 0, to: -1 }]);
  assert.equal(CredStore.standing(v, "tyger-claws"), 3);
  assert.equal(CredStore.standing(v, "mox"), -1);
  assert.equal(chat.length, 2, "both moved into a new band");
  assert.deepEqual(chat[0].whisper.sort(), ["gm", "p1"]);
  assert.equal(CredStore.person(v).log[0].key, "mox");
});

test("joining at +1: the Ganger's Rank is the Standing, kept here and never on a Role item; 0 patches them out", async () => {
  CredStore.watchRoles();
  hooks.length = 0;
  await CredStore.adjust(v, "tyger-claws", 2);
  assert.equal(CredStore.earnedRole(v), null, "Standing alone is no Role: they have to be taken on");
  chat.length = 0;
  await CredStore.join(v, "tyger-claws");
  assert.equal(CredStore.person(v).member, "tyger-claws");
  assert.deepEqual(CredStore.earnedRole(v), { role: "ganger", faction: { id: "tyger-claws", name: "Tyger Claws", kind: "gang" }, rank: 5 });
  assert.ok(chat.at(-1).content.includes("Role.Card.BackupRank") && chat.at(-1).content.includes("Role.Backup.enforcers"), "a card names who answers at Rank 5");
  assert.deepEqual(chat.at(-1).whisper.sort(), ["gm", "p1"]);
  // every client hears it once the record lands (here: by hand, the mock has no settings onChange)
  CredStore._rolesChanged();
  const heard = hooks.filter((h) => h[0] === "cpr-neon-hub.earnedRoleChanged");
  assert.equal(heard.length, 1);
  assert.deepEqual([heard[0][1], heard[0][2].rank, heard[0][3]], [v, 5, null]);
  await assert.rejects(() => CredStore.join(v, "arasaka"), /OneOnly|NotJoinable|TooLow/);
  await CredStore.adjust(v, "tyger-claws", 2);
  assert.equal(CredStore.earnedRole(v).rank, 7);
  assert.ok(chat.some((m) => m.content.includes("Role.Backup.heavies")));
  await CredStore.adjust(v, "tyger-claws", 0, { set: 3 });
  assert.equal(CredStore.person(v).member, "tyger-claws", "+3 is a member under the Standing rule");
  assert.equal(CredStore.earnedRole(v).rank, 3);
  chat.length = 0;
  await CredStore.adjust(v, "tyger-claws", 0, { set: 1 });
  assert.equal(CredStore.earnedRole(v).rank, 1);
  assert.ok(chat.some((m) => m.content.includes("Role.Card.BackupSame")), "Rank 3 to 1: the same kids answer");
  // the Roles the rest of Neon Hub reads: the sheet's own, and the earned one from here
  assert.deepEqual(CredStore.roles(v), ["Ganger"]);
  await CredStore.adjust(v, "tyger-claws", -1);
  assert.equal(CredStore.person(v).member, null);
  assert.equal(CredStore.earnedRole(v), null);
  assert.deepEqual(CredStore.roles(v), [], "the old Role item on the sheet counts for nothing");
  assert.ok(chat.some((m) => m.content.includes("Role.Card.BackupOut")));
  assert.ok(chat.at(-1).content.includes("Card.Out.gang"));
  // the Role item an earlier version wrote the Rank on: never written, never deleted, only offered for removal
  assert.equal(ganger.system.rank, 0);
  assert.deepEqual(TeamStore.oldRoleItems(v).map((i) => i.name), ["Ganger"]);
  assert.equal(await TeamStore.removeOldRoles(v), 1);
  assert.equal(v.items.length, 0);
});

test("calling Backup: 1d10 at or under the Rank, 1d6 Rounds, a 6 brings the next tier", async () => {
  await CredStore.adjust(jackie, "valentinos", 4);
  await CredStore.join(jackie, "valentinos");
  const role = CredStore.earnedRole(jackie);
  chat.length = 0;
  dice.push(5);
  assert.equal((await TeamStore.callBackup(jackie, role)).success, false);
  assert.ok(chat[0].flavor.includes("Backup.Nobody") && chat[0].roll === "1d10");
  dice.push(4, 3);
  const came = await TeamStore.callBackup(jackie, role);
  assert.deepEqual([came.success, came.rounds, came.tier.key, came.stepped], [true, 3, "soldiers", false]);
  assert.deepEqual(chat.slice(-2).map((m) => m.roll), ["1d10", "1d6"], "both dice are shown");
  dice.push(1, 6);
  assert.deepEqual((({ tier, stepped }) => [tier.key, stepped])(await TeamStore.callBackup(jackie, role)), ["enforcers", true]);
  await assert.rejects(() => TeamStore.callBackup(v, CredStore.earnedRole(v)), /NotGanger/);
  await CredStore.leave(jackie);
  await CredStore.adjust(jackie, "valentinos", 0, { set: 0 });
});

test("an Exec's perks follow their Standing: corporate housing and cover handed out and taken back, their own left alone", async () => {
  const exec = makeActor("e", "Evelyn", [{ id: "own-home", name: "Studio Apartment", type: "gear", system: { equipped: "equipped" }, flags: { "cpr-neon-hub": { lifestyle: { category: "housing", monthly: 1500 } } } }]);
  actors.push(exec);
  // their own clothes, bought before the job: never the corp's to touch (a Neo-Militarism cap, a Kitsch jacket)
  exec.items.push({ id: "own-cap", name: "Peaked Cap", type: "clothing", system: { type: "hats", style: "businesswear", equipped: "equipped", price: { market: 500 } }, flags: { "cpr-neon-hub": { fashion: { style: "neoMilitarism" } } } });
  exec.items.push({ id: "own-jacket", name: "Chrome-Trim Bomber", type: "clothing", system: { type: "jacket", style: "genericChic", equipped: "owned", price: { market: 50 } }, flags: {} });
  const corp = (name) => exec.items.filter((i) => i.flags["cpr-neon-hub"]?.corpPerk && i.type !== "clothing").map((i) => i.name).sort().join(", ") === name;
  const suit = () => exec.items.filter((i) => i.flags["cpr-neon-hub"]?.corpPerk?.key === "clothes");
  await CredStore.adjust(exec, "militech", 1);
  await CredStore.join(exec, "militech");
  assert.deepEqual(CredStore.earnedRole(exec), { role: "exec", faction: { id: "militech", name: "Militech", kind: "corp" }, rank: 1 });
  assert.deepEqual(CredStore.roles(exec), ["Exec"]);
  // Rank 1: the signing bonus, the Fashion (2070s) pack's four Neo-Militarism pieces, worn, free and marked as the corp's
  assert.ok(chat.at(-1).content.includes("Role.Perk.clothes.Name") && chat.at(-1).content.includes("Role.Card.ClothesHanded"));
  assert.deepEqual(suit().map((i) => i.system.type), ["jacket", "top", "bottoms", "footwear"]);
  assert.ok(suit().every((i) => !i.flags["cpr-neon-hub"].fashion.faction), "the style's own pieces, not a corp's uniform of that style");
  for (const i of suit()) {
    assert.deepEqual([i.type, i.system.equipped, i.system.price.market, i.system.style, i.flags["cpr-neon-hub"].fashion.style], ["clothing", "equipped", 0, "businesswear", "neoMilitarism"], i.name);
    assert.deepEqual(i.flags["cpr-neon-hub"].corpPerk, { key: "clothes", faction: "militech", piece: i.system.type });
    assert.ok(!("_id" in i) && !("folder" in i), "a copy, not the compendium's own");
  }
  assert.deepEqual(TeamStore.signingBonus(exec), { faction: "militech", pieces: ["jacket", "top", "bottoms", "footwear"], own: [] });
  assert.deepEqual((({ on, gone, due, own }) => [on.length, gone, due, own])(TeamStore.clothes(exec, 1)), [4, [], [], []]);
  assert.deepEqual((({ equipped, price }) => [equipped, price.market])(exec.items.find((i) => i.id === "own-jacket").system), ["owned", 50], "their own jacket is as it was");
  assert.ok(corp(""));
  await CredStore.adjust(exec, "militech", 1);
  assert.ok(corp("Corporate Conapt"), "Rank 2");
  const conapt = exec.items.find((i) => i.name === "Corporate Conapt");
  assert.deepEqual([conapt.system.equipped, conapt.flags["cpr-neon-hub"].lifestyle.perk, conapt.flags["cpr-neon-hub"].corpPerk], ["equipped", true, { key: "conapt", faction: "militech" }]);
  assert.ok(chat.at(-1).content.includes("Role.Card.Handed"));
  await CredStore.adjust(exec, "militech", 0, { set: 8 });
  assert.ok(corp("North Oak Estate House, Trauma Team Executive"), "Rank 8: the house replaced the conapt, Executive replaced Silver");
  const plan = exec.items.find((i) => i.name === "Trauma Team Executive").flags["cpr-neon-hub"].lifestyle;
  assert.deepEqual([plan.perk, plan.minTier], [true, 0], "paid by the corp, whatever their own Lifestyle");
  const house = exec.items.find((i) => i.name === "North Oak Estate House").flags["cpr-neon-hub"].lifestyle;
  assert.deepEqual([house.perk, house.owned, house.upfront, house.buyPrice], [true, false, 0, 0], "the corp's, not theirs to own or sell");
  await CredStore.adjust(exec, "militech", 0, { set: 10 });
  assert.ok(corp("North Oak Estate McMansion, Trauma Team Executive"));
  await TeamStore.swapHousing(exec, CredStore.earnedRole(exec));
  assert.ok(corp("Luxury Penthouse, Trauma Team Executive"), "Rank 10: one or the other");
  chat.length = 0;
  await CredStore.adjust(exec, "militech", 0, { set: 6 });
  assert.ok(corp("Corporate Conapt, Trauma Team Silver"), "down to Rank 6: back to the conapt and Silver");
  assert.ok(chat.some((m) => m.content.includes("Role.Card.Lost") && m.content.includes("Role.Card.BackTo")));
  assert.equal(suit().length, 4, "the clothes stay through every Rank");
  // a perk item deleted by hand is put back on request; nothing else is touched. A piece of the signing bonus
  // that was sold isn't: it's let go, and the tracker says so
  await exec.deleteEmbeddedDocuments("Item", [exec.items.find((i) => i.name === "Trauma Team Silver").id, suit().find((i) => i.system.type === "footwear").id]);
  assert.deepEqual((({ on, gone, due }) => [on.length, gone, due])(TeamStore.clothes(exec, 6)), [3, ["footwear"], []]);
  const fixed = await TeamStore.sync(exec, CredStore.earnedRole(exec));
  assert.deepEqual(fixed.added.map((a) => a.name), ["Trauma Team Silver"]);
  assert.deepEqual([fixed.gone, fixed.byHand, suit().length], [["footwear"], [], 3]);
  // fired: everything the corp gave goes, and their own home stays
  chat.length = 0;
  await CredStore.adjust(exec, "militech", 0, { set: 0 });
  assert.equal(CredStore.earnedRole(exec), null);
  assert.deepEqual(exec.items.map((i) => i.id), ["own-home", "own-cap", "own-jacket"], "the three pieces left went back; what they bought didn't");
  assert.ok(chat.some((m) => m.content.includes("Role.Card.Fired")) && chat.some((m) => m.content.includes("Role.Card.ClothesTaken")));
  assert.equal(TeamStore.signingBonus(exec), null, "and the record with them");
});

test("the signing bonus for an Exec from before it, in a world without the pack, and after selling all of it", async () => {
  // an Exec made before the clothes were handed out: nothing on the sheet, no record
  const old = makeActor("o", "Old Hand");
  actors.push(old);
  old.flags["cpr-neon-hub"] = { cred: { member: "militech", standing: { militech: { value: 4 } } } };
  const role = { role: "exec", faction: { id: "militech", name: "Militech", kind: "corp" }, rank: 4 };
  assert.deepEqual(TeamStore.clothes(old, 4).due, ["jacket", "top", "bottoms", "footwear"]);
  const out = await TeamStore.sync(old, role);
  assert.deepEqual(out.added.filter((a) => a.key === "clothes").map((a) => a.piece), ["jacket", "top", "bottoms", "footwear"], "\"Apply what the Rank gives\" hands them out");
  assert.equal((await TeamStore.sync(old, role)).added.length, 0, "once");
  // sold, all four: nothing is put back, and there's nothing to take when the job ends
  await old.deleteEmbeddedDocuments("Item", old.items.filter((i) => i.type === "clothing").map((i) => i.id));
  assert.deepEqual((await TeamStore.sync(old, role)).gone, ["jacket", "top", "bottoms", "footwear"]);
  assert.equal(old.items.filter((i) => i.type === "clothing").length, 0);
  chat.length = 0;
  await TeamStore.rankChanged(old, role.faction, 4, 0);
  assert.ok(chat.at(-1).content.includes("Role.Card.ClothesNone"));
  assert.equal(TeamStore.signingBonus(old), null);
  // hired again: a new set
  await TeamStore.rankChanged(old, role.faction, 0, 1);
  assert.equal(old.items.filter((i) => i.flags["cpr-neon-hub"]?.corpPerk?.key === "clothes").length, 4);
  await TeamStore.rankChanged(old, role.faction, 1, 0);
  // a world whose Fashion pack isn't there: the card says to do it by hand, and the button will try again
  const items = packs["cpr-neon-hub.fashion-2070"];
  delete packs["cpr-neon-hub.fashion-2070"];
  chat.length = 0;
  const none = await TeamStore.rankChanged(old, role.faction, 0, 1);
  assert.deepEqual([none.items.added.length, none.items.byHand.map((p) => p.key), TeamStore.signingBonus(old)], [0, ["clothes"], null]);
  assert.ok(chat.at(-1).content.includes("Role.Perk.clothes.Gain"));
  packs["cpr-neon-hub.fashion-2070"] = items;
  assert.equal((await TeamStore.sync(old, { ...role, rank: 1 })).added.length, 4);
  await TeamStore.rankChanged(old, role.faction, 1, 0);
  assert.equal(old.items.length, 0);
  // a piece renamed in the pack still resolves: it's found by its style and kind, not its name
  const coat = (await items.getIndex()).find((d) => d.type === "clothing" && d.system.type === "jacket" && d.flags["cpr-neon-hub"].fashion.style === "neoMilitarism" && !d.flags["cpr-neon-hub"].fashion.faction);
  const was = coat.name;
  coat.name = "Boardroom Greatcoat";
  assert.equal((await TeamStore._fashionItem("neoMilitarism", "jacket")).name, "Boardroom Greatcoat");
  coat.name = was;
  actors.splice(actors.indexOf(old), 1);
});

test("the signing bonus leaves out what an Exec already has of their own, and never takes that back", async () => {
  // an Exec who added a jacket and boots by hand, as the Rank 1 card used to say: one by its 2070 flag, one a classic Businesswear piece
  const own = makeActor("h", "By Hand", [
    { id: "my-coat", name: "Structured Command Coat", type: "clothing", system: { type: "jacket", style: "businesswear", equipped: "equipped", price: { market: 500 } }, flags: { "cpr-neon-hub": { fashion: { style: "neoMilitarism" } } } },
    { id: "my-boots", name: "Businesswear Footwear", type: "clothing", system: { type: "footwear", style: "businesswear", equipped: "owned", price: { market: 500 } }, flags: {} },
    { id: "my-tee", name: "Holo-Print Tee", type: "clothing", system: { type: "top", style: "genericChic", equipped: "equipped", price: { market: 20 } }, flags: {} }
  ]);
  actors.push(own);
  const role = { role: "exec", faction: { id: "militech", name: "Militech", kind: "corp" }, rank: 3 };
  assert.deepEqual(TeamStore.ownClothes(own), ["jacket", "footwear"], "worn or just owned; a Kitsch top isn't a Neo-Militarism one");
  assert.deepEqual((({ due, own: o }) => [due, o])(TeamStore.clothes(own, 3)), [["top", "bottoms"], ["jacket", "footwear"]]);
  const out = await TeamStore.sync(own, role);
  assert.deepEqual([out.added.filter((a) => a.key === "clothes").map((a) => a.piece), out.own], [["top", "bottoms"], ["jacket", "footwear"]], "only the two they lack");
  assert.deepEqual(TeamStore.signingBonus(own), { faction: "militech", pieces: ["top", "bottoms"], own: ["jacket", "footwear"] });
  assert.deepEqual((({ on, gone, due, own: o }) => [on.length, gone, due, o])(TeamStore.clothes(own, 3)), [2, [], [], ["jacket", "footwear"]]);
  // they sell their own boots: still theirs to have sold, and the corp doesn't step in
  await own.deleteEmbeddedDocuments("Item", ["my-boots"]);
  const again = await TeamStore.sync(own, role);
  assert.deepEqual([again.added, again.gone, again.own], [[], [], ["jacket", "footwear"]]);
  // fired: the corp's two go back, their own coat and tee stay exactly as they were
  chat.length = 0;
  await TeamStore.rankChanged(own, role.faction, 3, 0);
  assert.deepEqual(own.items.map((i) => [i.id, i.system.equipped, i.system.price.market]), [["my-coat", "equipped", 500], ["my-tee", "equipped", 20]]);
  assert.equal(TeamStore.signingBonus(own), null);
  // all four their own on the day they sign: nothing handed out, and the card says why
  own.items.push(...["top", "bottoms", "footwear"].map((type) => ({ id: `my-${type}`, name: type, type: "clothing", system: { type, style: "businesswear", equipped: "owned", price: { market: 50 } }, flags: {} })));
  chat.length = 0;
  const hired = await TeamStore.rankChanged(own, role.faction, 0, 1);
  assert.deepEqual([hired.items.added, hired.items.byHand, hired.items.own], [[], [], ["jacket", "top", "bottoms", "footwear"]]);
  assert.ok(chat.at(-1).content.includes("Role.Card.ClothesOwn") && !chat.at(-1).content.includes("Role.Perk.clothes.Gain"));
  assert.deepEqual(TeamStore.signingBonus(own), { faction: "militech", pieces: [], own: ["jacket", "top", "bottoms", "footwear"] });
  await TeamStore.rankChanged(own, role.faction, 1, 0);
  assert.equal(own.items.length, 5, "nothing of theirs was taken");
  actors.splice(actors.indexOf(own), 1);
});

test("Team Members: slots by Rank, hired with shown dice from the job's sheet, Loyalty, HR's replacement, back to HR", async () => {
  const exec = actors.get("e");
  await CredStore.adjust(exec, "militech", 0, { set: 2 });
  await CredStore.join(exec, "militech");
  let role = CredStore.earnedRole(exec);
  await assert.rejects(() => TeamStore.hire(exec, role, { job: "bodyguard" }), /NoSlot/, "no slot before Teamwork 3");
  await CredStore.adjust(exec, "militech", 0, { set: 5 });
  role = CredStore.earnedRole(exec);
  chat.length = 0;
  dice.push(3, 4); // STAT row 3, Loyalty 1d6+1 = 5
  const guard = await TeamStore.hire(exec, role, { job: "bodyguard", cover: "trainer", name: "Mr. Hands" });
  assert.deepEqual(chat.filter((m) => m.roll).map((m) => [m.roll, m.total]), [["1d6", 3], ["1d6 + 1", 5]], "both rolls are in chat");
  assert.deepEqual([guard.kind, guard.job, guard.cover, guard.row, guard.loyalty, guard.name], ["person", "bodyguard", "trainer", 3, 5, "Mr. Hands"]);
  const sheet = world.find((a) => a.uuid === guard.actor);
  assert.equal(sheet.type, "mook");
  assert.deepEqual(["int", "ref", "dex", "tech", "cool", "will", "move", "body", "emp"].map((k) => sheet.system.stats[k].value), [4, 8, 5, 3, 7, 8, 6, 6, 3], "the book's third Bodyguard row");
  assert.deepEqual(sheet.system.derivedStats.hp, { value: 45, max: 45 });
  assert.ok(sheet.items.some((i) => i.name === "Subdermal Armor") && sheet.items.some((i) => i.name === "Light Armorjack (Body)"), "the job's package came with the sheet");
  assert.deepEqual(sheet.ownership, { default: 0 }, "the GM's to run");
  assert.equal(sheet.flags["cpr-neon-hub"].teamMember.exec, exec.uuid);
  // Loyalty: the table's deeds, no cap during a session, 10 between them, -1 for a session it never rose
  assert.deepEqual(await TeamStore.loyalty(exec, guard.id, { deed: "riskHarm" }), { from: 5, to: 13 });
  dice.push(6);
  assert.equal((await TeamStore.save(exec, guard.id)).result, "done", "1d6 under Loyalty");
  assert.equal(chat.at(-1).roll, "1d6");
  await TeamStore.endSession(exec);
  assert.deepEqual((({ loyalty, gained }) => [loyalty, gained])(TeamStore.roster(exec).members[0]), [10, false]);
  await TeamStore.endSession(exec);
  assert.equal(TeamStore.roster(exec).members[0].loyalty, 9, "a whole session without gaining any");
  // a company Drone in the second slot (Teamwork 4 and up): the pack's sheet, no Loyalty
  const drone = await TeamStore.hireDrone(exec, role, { drone: "combat" });
  assert.equal(world.find((a) => a.uuid === drone.actor).flags["cpr-neon-hub"].companyDrone.id, "combat");
  assert.equal(drone.loyalty, undefined);
  await assert.rejects(() => TeamStore.hire(exec, role, { job: "driver" }), /NoSlot/, "two slots at Teamwork 5");
  await assert.rejects(() => TeamStore.save(exec, drone.id), /NoMember/, "a Drone makes no Loyalty Save");
  // the Workstation picks from the people, never the Drone
  assert.deepEqual(TeamStore.people([exec]).map((x) => x.name), ["Mr. Hands"]);
  // betrayal and loss: at 0 or below they turn; below 0 at the session's end they're gone and HR owes a replacement
  await TeamStore.loyalty(exec, guard.id, { delta: -10 });
  dice.push(1);
  assert.equal((await TeamStore.save(exec, guard.id)).result, "betrays");
  await TeamStore.endSession(exec);
  assert.equal(TeamStore.roster(exec).members[0].lost, true);
  assert.equal(sheet.flags["cpr-neon-hub"].returnedToHR, true, "their sheet stays in the world, marked");
  assert.equal(world.includes(sheet), true);
  dice.push(1); // the replacement's STAT row; Loyalty isn't rolled
  const before = exec.system.wealth.value;
  const next = await TeamStore.replace(exec, role, guard.id);
  assert.deepEqual([next.job, next.cover, next.row, next.loyalty, next.lost], ["bodyguard", "trainer", 1, 1, false]);
  assert.equal(exec.system.wealth.value, before - 200, "the hiring fee");
  assert.notEqual(next.actor, guard.actor, "a new person, a new sheet");
  // Rank drops below 4: the Drone goes back; below 3: so does the last slot. Nobody's sheet is deleted.
  chat.length = 0;
  await CredStore.adjust(exec, "militech", 0, { set: 3 });
  assert.deepEqual(TeamStore.roster(exec).members.map((m) => m.kind), ["person"]);
  assert.ok(chat.some((m) => m.content.includes("Role.Card.BackToHR")));
  assert.equal(world.find((a) => a.uuid === drone.actor).flags["cpr-neon-hub"].returnedToHR, true);
  await CredStore.adjust(exec, "militech", 0, { set: 2 });
  assert.deepEqual(TeamStore.roster(exec).members, []);
  assert.equal(world.length, 3, "three sheets were made, and all three are still there");
  // a player can't run the team
  game.user = player;
  await assert.rejects(() => TeamStore.hire(exec, role, { job: "driver" }), /GMOnly/);
  game.user = gm;
});

test("Heat and Reputation", async () => {
  assert.deepEqual(await CredStore.adjustHeat(v, 5, { reason: "Shootout on camera" }), { from: 0, to: 5 });
  assert.equal(CredStore.heat(v), 5);
  assert.equal(await CredStore.adjustReputation(v, 3, "Took down a cyberpsycho"), 5);
  assert.equal(v.system.reputation.value, 5);
  assert.equal(v.system.reputation.transactions.length, 1);
  assert.equal(await CredStore.adjustReputation(v, 20), 10, "Reputation tops out at 10");
});

test("mutual relationships are mirrored, hidden ones stay the GM's", async () => {
  const b = await CredStore.saveBond(v, { target: jackie.uuid, name: "Jackie", value: 8, mutual: true, hidden: true });
  assert.equal(CredStore.person(v).bonds[0].value, 8);
  const mirror = CredStore.person(jackie).bonds.find((x) => x.target === v.uuid);
  assert.equal(mirror.value, 8);
  assert.equal(mirror.mutual, true);
  assert.equal(mirror.hidden, true, "the other side of a hidden relationship is hidden too");
  await CredStore.saveBond(v, { ...b, value: 9 });
  assert.equal(CredStore.person(jackie).bonds.length, 1, "updated, not duplicated");
  assert.equal(CredStore.person(jackie).bonds[0].value, 9);
  // A player can't touch relationships unless the GM allows it.
  await assert.rejects(() => CredStore._bond({ actor: v.uuid, bond: { name: "Rogue" } }, player), /NotAllowed/);
  settings.set("credPlayersBonds", true);
  await assert.rejects(
    () => CredStore._bond({ actor: v.uuid, bond: { id: b.id, target: jackie.uuid, name: "Jackie", value: 2, hidden: false } }, player),
    /NotAllowed/, "players can't rewrite or unhide the GM's secret");
  assert.equal(CredStore.person(v).bonds[0].value, 9);
  // A player's own mutual bond to the same person leaves the GM's hidden mirror as it was.
  const own = await CredStore._bond({ actor: v.uuid, bond: { target: jackie.uuid, name: "Jackie", value: -3, mutual: true, hidden: true } }, player);
  assert.equal(own.hidden, false, "players can't hide a relationship");
  assert.equal(CredStore.person(jackie).bonds.find((x) => x.target === v.uuid).value, 9);
  await CredStore._unbond({ actor: v.uuid, id: own.id }, player);
  await assert.rejects(() => CredStore._unbond({ actor: v.uuid, id: b.id }, player), /NotAllowed/);
  await assert.rejects(() => CredStore._bond({ actor: jackie.uuid, bond: { name: "Rogue" } }, player), /NotAllowed/, "not their character");
});

test("one player can't rewrite how another player's character feels about theirs", async () => {
  settings.set("credPlayersBonds", true);
  const theirs = await CredStore.saveBond(jackie, { target: v.uuid, name: "V", value: 5, mutual: false });
  for (const b of CredStore.person(jackie).bonds) if (b.id !== theirs.id) await CredStore.removeBond(jackie, b.id);
  const mine = await CredStore._bond({ actor: v.uuid, bond: { target: jackie.uuid, name: "Jackie", value: -9, mutual: true } }, player);
  const after = CredStore.person(jackie).bonds.find((b) => b.id === theirs.id);
  assert.deepEqual([after.value, after.mutual], [5, false]);
  // The GM's own save still sets both sides.
  await CredStore.saveBond(v, { ...mine, value: -4 });
  assert.equal(CredStore.person(jackie).bonds.find((b) => b.id === theirs.id).value, -4);
  await CredStore.removeBond(v, mine.id);
  await CredStore.removeBond(jackie, theirs.id);
});

test("a rival's log doesn't name the hidden faction that was helped", async () => {
  const s = settings.get("streetCred");
  const key = s ? "streetCred" : [...settings.keys()].find((k) => settings.get(k)?.factions);
  const state = structuredClone(settings.get(key));
  const shown = structuredClone(state);
  state.factions.find((f) => f.id === "tyger-claws").hidden = true;
  settings.set(key, state);
  const before = CredStore.person(v).log.length;
  await CredStore.adjust(v, "tyger-claws", -1, { rivals: ["mox"] });
  const { log } = CredStore.person(v);
  const mox = log.slice(0, log.length - before).find((e) => e.key === "mox");
  assert.ok(mox, "the change is logged");
  assert.equal(mox.reason, "");
  settings.set(key, shown);
});

test("players see their own characters unless the crew is shared", () => {
  assert.deepEqual(CredStore.characters(player).map((a) => a.name), ["V"]);
  settings.set("credShowCrew", true);
  assert.deepEqual(CredStore.characters(player).map((a) => a.name), ["Evelyn", "Jackie", "V"]);
});

test("factions: a lower cap brings Standing down; removing one clears it everywhere", async () => {
  await CredStore.adjust(jackie, "arasaka", 6);
  await CredStore.saveFaction({ ...CredStore.faction("arasaka"), originalId: "arasaka", cap: 2 });
  assert.equal(CredStore.standing(jackie, "arasaka"), 2);
  await CredStore.removeFaction("mox");
  assert.equal(CredStore.faction("mox"), null);
  assert.ok(!CredStore.faction("tyger-claws").rivals.includes("mox"));
  assert.equal(CredStore.person(v).standing.mox, undefined);
});

test("standingChanged and heatChanged: one call per change, the band either side, nothing for what was already there", async () => {
  CredStore.watchRoles();
  hooks.length = 0;
  CredStore._credEvents();
  assert.equal(hooks.length, 0, "what the log already held isn't news");
  const mox = CredStore.state().factions[0].id;
  await CredStore.adjust(jackie, mox, 0, { set: 3, reason: "ran a job for them" });
  await CredStore.adjust(jackie, mox, 1);
  await CredStore.adjustHeat(jackie, 0, { set: 5, reason: "shot a cop" });
  CredStore._credEvents();
  const standing = hooks.filter((h) => h[0] === "cpr-neon-hub.standingChanged");
  const heat = hooks.filter((h) => h[0] === "cpr-neon-hub.heatChanged");
  assert.deepEqual(standing.map((h) => [h[1], h[2].faction.id, h[2].from, h[2].to, h[2].band.from, h[2].band.to]), [
    [jackie, mox, standing[0][2].from, 3, standing[0][2].band.from, "friendly"],
    [jackie, mox, 3, 4, "friendly", "trusted"]
  ], "oldest first, even when two land in the same millisecond");
  assert.equal(standing[0][2].reason, "ran a job for them");
  assert.equal(heat.length, 1);
  assert.deepEqual([heat[0][1], heat[0][2].to, heat[0][2].band.to, heat[0][2].reason], [jackie, 5, "wanted", "shot a cop"]);
  assert.equal(heat[0][2].faction, undefined);
  hooks.length = 0;
  CredStore._credEvents();
  assert.equal(hooks.length, 0, "each change is told once");
});
