import { test } from "node:test";
import assert from "node:assert/strict";

// A small Foundry: the world setting the Headquarters live in.
let n = 0;
const settings = new Map();
globalThis.foundry = {
  utils: {
    randomID: () => `id${++n}`,
    deepClone: (o) => structuredClone(o),
    mergeObject: (a, b) => {
      const merge = (x, y) => {
        for (const [k, v] of Object.entries(y)) {
          if (v && typeof v === "object" && !Array.isArray(v) && x[k] && typeof x[k] === "object" && !Array.isArray(x[k])) merge(x[k], v);
          else x[k] = v;
        }
        return x;
      };
      return merge(structuredClone(a), b);
    }
  }
};
globalThis.Hooks = { callAll() {}, on() {} };
globalThis.game = {
  user: { isGM: true, name: "GM" },
  i18n: { localize: (k) => k, format: (k) => k },
  settings: { register() {}, get: (mod, key) => settings.get(key) ?? {}, set: async (mod, key, value) => settings.set(key, structuredClone(value)) }
};

const {
  IMPROVEMENTS, HQ_COST, DIVE_SUITE, HQStore, normalizeHQ, maxUpgrades, purchaseBlocker, upgradeBlocker, diveSuiteTier, diveSuite, chairInSuite,
  makerRooms, hqsOf, diveSuiteFor, makerRoomsFor
} = await import("../scripts/hq/hq-data.js");
const { ROLES, roleNamed } = await import("../scripts/constants.js");

const hqWith = (improvements = {}, extra = {}) => normalizeHQ({ id: "hq1", name: "The Clinic", ip: 200, improvements, ...extra });
const own = (upgrades = 0) => ({ owned: true, upgrades });

test("the Rocker: the system's Rockerboy role item is the same Role", () => {
  assert.ok(ROLES.includes("Rocker") && !ROLES.includes("Rockerboy"));
  assert.equal(roleNamed("Rockerboy"), "Rocker");
  assert.equal(roleNamed("rocker"), "Rocker");
  assert.equal(roleNamed(" Netrunner "), "Netrunner");
  assert.equal(roleNamed("Ganger"), null);
  assert.deepEqual(IMPROVEMENTS.studio.roles, ["Rocker"]);
  assert.deepEqual(IMPROVEMENTS.studio.upgradeRoles, ["Rocker"]);
  // Ganger and Exec aren't Role items: the rooms that serve them go by the names Street Cred's record gives (CredStore.roles).
  assert.ok(IMPROVEMENTS.evidenceWall.roles.includes("Ganger") && IMPROVEMENTS.lockup.upgradeRoles.includes("Ganger"));
  assert.deepEqual(IMPROVEMENTS.workstation.roles, ["Exec"]);
});

test("an HQ saved before the Deep Dive Suite gets it, unbought", () => {
  const old = normalizeHQ({ id: "old", name: "Old", improvements: { serverRoom: own(1), medbay: own(0) } });
  assert.deepEqual(old.improvements.deepDiveSuite, { owned: false, upgrades: 0, notes: "", link: "" });
  assert.equal(old.improvements.serverRoom.upgrades, 1);
  assert.equal(diveSuite(old), null);
});

test("the Deep Dive Suite needs the Server Room and has three tiers at 40 HQ IP each", () => {
  assert.equal(HQ_COST, 40);
  assert.equal(maxUpgrades("deepDiveSuite", hqWith()), 2);
  assert.equal(purchaseBlocker(hqWith(), "deepDiveSuite"), "NEONHUB.HQ.Block.Needs.serverRoom");
  assert.equal(purchaseBlocker(hqWith({ serverRoom: own() }), "deepDiveSuite"), null);
  assert.equal(purchaseBlocker(hqWith({ serverRoom: own() }, { ip: 10 }), "deepDiveSuite"), "NEONHUB.HQ.Block.NoIP");
  assert.equal(upgradeBlocker(hqWith({ serverRoom: own(), deepDiveSuite: own(0) }), "deepDiveSuite"), null);
  assert.equal(upgradeBlocker(hqWith({ serverRoom: own(), deepDiveSuite: own(1) }), "deepDiveSuite"), null);
  assert.equal(upgradeBlocker(hqWith({ serverRoom: own(), deepDiveSuite: own(2) }), "deepDiveSuite"), "NEONHUB.HQ.Block.MaxUpgrades");
  assert.equal(upgradeBlocker(hqWith({ deepDiveSuite: own(0) }), "deepDiveSuite"), "NEONHUB.HQ.Block.Needs.serverRoom");
  assert.equal(hqWith({ serverRoom: own(), deepDiveSuite: own(7) }).improvements.deepDiveSuite.upgrades, 2, "never past tier 3");
});

test("what each tier gives a dive", () => {
  assert.equal(diveSuiteTier(hqWith({ deepDiveSuite: own(2) })), 0, "no Server Room, no suite");
  const one = diveSuite(hqWith({ serverRoom: own(), deepDiveSuite: own(0) }));
  assert.deepEqual(one, {
    hq: { id: "hq1", name: "The Clinic" }, tier: 1,
    bath: { range: 1, safeMinutes: 120, slots: 0, decks: 1, special: "iceBath", setupMinutes: 1, freeIce: true },
    chairs: null, cradle: null
  });
  const two = diveSuite(hqWith({ serverRoom: own(), deepDiveSuite: own(1) }));
  assert.equal(two.tier, 2);
  assert.deepEqual(two.chairs, { bays: 2, rangeBonus: 1, safeMultiplier: 1.5, stacksWithLink: false });
  assert.equal(two.cradle, null);
  assert.ok(two.bath, "the bath stays");
  const three = diveSuite(hqWith({ serverRoom: own(), deepDiveSuite: own(2) }));
  assert.deepEqual(three.cradle, { range: 5, safeMinutes: null, slots: 3, decks: 3, special: "cradle", interface: 1 });
  assert.ok(three.chairs && three.bath);
  three.bath.range = 9;
  assert.equal(DIVE_SUITE.bath.range, 1, "a copy, not the table");
  assert.equal(diveSuite(hqWith({ serverRoom: own(), deepDiveSuite: own(2) }, { status: "lost" })), null, "no access, no suite");
});

test("a chair in a tier 2 bay: +1 Range (not on top of a Long Distance Link) and half again its safe time", () => {
  const suite = diveSuite(hqWith({ serverRoom: own(), deepDiveSuite: own(1) }));
  const chair = { range: 2, safeMinutes: 360, slots: 1, decks: 2, special: "chromeSurfer" };
  assert.deepEqual(chairInSuite(chair, suite), { range: 3, safeMinutes: 540, slots: 1, decks: 2, special: "chromeSurfer" });
  assert.equal(chairInSuite(chair, suite, { link: true }).range, 2);
  assert.equal(chairInSuite({ ...chair, safeMinutes: null }, suite).safeMinutes, null);
  const one = diveSuite(hqWith({ serverRoom: own(), deepDiveSuite: own(0) }));
  assert.deepEqual(chairInSuite(chair, one), chair, "tier 1 has no bays");
  assert.deepEqual(chairInSuite(chair, null), chair);
  assert.equal(chair.range, 2, "the item's numbers aren't touched");
});

test("Maker work: the upgraded Medbay for a Medtech, the upgraded Server Room for a Netrunner", () => {
  assert.deepEqual(makerRooms(hqWith({ medbay: own(0), serverRoom: own(0) })), { medtech: false, netrunner: false });
  assert.deepEqual(makerRooms(hqWith({ medbay: own(1), serverRoom: own(0) })), { medtech: true, netrunner: false });
  assert.deepEqual(makerRooms(hqWith({ medbay: own(1), serverRoom: own(1) })), { medtech: true, netrunner: true });
  assert.deepEqual(makerRooms(hqWith({ medbay: own(1), serverRoom: own(1) }, { status: "lost" })), { medtech: false, netrunner: false });
});

test("a character's HQs: the best suite among the ones they're crew of", async () => {
  await HQStore.save(hqWith({ serverRoom: own(1), deepDiveSuite: own(0) }, { id: "a", name: "A", crew: ["Actor.v", "Actor.j"] }));
  await HQStore.save(hqWith({ serverRoom: own(), deepDiveSuite: own(2), medbay: own(1) }, { id: "b", name: "B", crew: ["Actor.v"] }));
  await HQStore.save(hqWith({ serverRoom: own(), deepDiveSuite: own(2) }, { id: "c", name: "C", crew: ["Actor.j"], status: "lost" }));
  assert.deepEqual(hqsOf({ uuid: "Actor.v" }).map((h) => h.id), ["a", "b"]);
  assert.deepEqual(hqsOf("Actor.j").map((h) => h.id), ["a", "c"], "the one with access first");
  assert.equal(diveSuiteFor("Actor.v").hq.id, "b");
  assert.equal(diveSuiteFor("Actor.v").tier, 3);
  assert.equal(diveSuiteFor({ uuid: "Actor.j" }).tier, 1);
  assert.equal(diveSuiteFor("Actor.nobody"), null);
  assert.equal(diveSuiteFor(null), null);
  assert.deepEqual(makerRoomsFor("Actor.v"), { medtech: true, netrunner: true });
  assert.deepEqual(makerRoomsFor("Actor.j"), { medtech: false, netrunner: true });
});

test("rent already paid this month can't be paid again", async () => {
  const { rentSettled, newHQ } = await import("../scripts/hq/hq-data.js");
  const hq = newHQ("Rent test");
  hq.housing.rent = 1000;
  hq.housing.rentPaid = false;
  assert.equal(rentSettled(hq), false, "due: can be paid");
  hq.housing.rentPaid = true;
  assert.equal(rentSettled(hq), true, "paid: a second payment would charge the crew twice");
  hq.status = "lost";
  assert.equal(rentSettled(hq), false, "a lost HQ can still pay its way back");
  hq.status = "active";
  hq.housing.rentFree = true;
  assert.equal(rentSettled(hq), false, "no rent, nothing to guard");
});
