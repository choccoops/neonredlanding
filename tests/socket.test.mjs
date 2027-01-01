import { test } from "node:test";
import assert from "node:assert/strict";

// A small Foundry with a socket we can speak into as a player.
let listener = null;
const sent = [];
const warnings = [];
const gm = { id: "gm", name: "GM", isGM: true, active: true, isSelf: true };
const player = { id: "p1", name: "Pat", isGM: false, active: true };
globalThis.foundry = { utils: { randomID: () => "r1", getProperty: () => undefined } };
globalThis.ui = { notifications: { warn: (m) => warnings.push(m) } };
globalThis.game = {
  user: gm,
  users: { activeGM: gm, get: (id) => (id === "p1" ? player : id === "gm" ? gm : null), find: () => gm },
  i18n: { localize: (k) => k, format: (k, d) => `${k}:${d?.user ?? ""}` },
  socket: { on: (name, fn) => { listener = fn; }, emit: (name, msg) => sent.push(msg) }
};

const { HubSocket, REQUEST_TIMEOUT } = await import("../scripts/socket.js");
HubSocket.init();
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const ask = (op, payload = {}, timeout) => listener({ kind: "request", requestId: `q${sent.length}${Math.random()}`, op, payload, timeout, gmId: "gm" }, "p1");

test("a request's expiry leaves a margin before the player's own timer", () => {
  assert.equal(HubSocket.expiry(10_000, 1000), 9000);
  assert.equal(HubSocket.expiry(undefined, 0), REQUEST_TIMEOUT - 2000);
  assert.equal(HubSocket.expiry(500, 0), 0, "never negative");
});

test("a GM dialog left open doesn't hold up other requests", async () => {
  let answer;
  const ran = [];
  HubSocket.register("slow", async () => ran.push("slow"), { ask: () => new Promise((resolve) => { answer = resolve; }) });
  HubSocket.register("quick", async () => ran.push("quick"));
  sent.length = 0;
  ask("slow");
  await tick();
  await ask("quick");
  assert.deepEqual(ran, ["quick"], "the quick one ran while the dialog was still open");
  answer();
  await tick();
  assert.deepEqual(ran, ["quick", "slow"]);
  assert.ok(sent.every((m) => m.kind === "response" && m.ok));
});

test("a refused request never runs", async () => {
  const ran = [];
  HubSocket.register("refused", async () => ran.push("ran"), { ask: async () => { throw new Error("NEONHUB.Error.Declined"); } });
  sent.length = 0;
  await ask("refused");
  assert.deepEqual(ran, []);
  assert.equal(sent[0].ok, false);
  assert.equal(sent[0].error, "NEONHUB.Error.Declined");
});

test("a request answered after the player gave up is dropped, with a word to the GM", async () => {
  const ran = [];
  let answer;
  HubSocket.register("late", async () => ran.push("ran"), { ask: () => new Promise((resolve) => { answer = resolve; }) });
  sent.length = 0;
  warnings.length = 0;
  // 2020 ms timeout minus the 2 s margin: stale after 20 ms.
  ask("late", {}, 2020);
  await tick(60);
  answer();
  await tick();
  assert.deepEqual(ran, [], "asking again can't make it happen twice");
  assert.equal(sent[0].ok, false);
  assert.equal(sent[0].error, "NEONHUB.Error.Timeout");
  assert.deepEqual(warnings, ["NEONHUB.Error.Expired:Pat"]);
});

test("a request stuck in the queue past its time is dropped too", async () => {
  const ran = [];
  let release;
  HubSocket.register("hold", () => new Promise((resolve) => { release = resolve; }));
  HubSocket.register("queued", async () => ran.push("ran"));
  sent.length = 0;
  ask("hold");
  await tick();
  ask("queued", {}, 2020);
  await tick(60);
  release();
  await tick();
  assert.deepEqual(ran, []);
  assert.equal(sent.find((m) => m.error)?.error, "NEONHUB.Error.Timeout");
});

test("the GM's own requests run in order and never expire", async () => {
  const ran = [];
  HubSocket.register("mine", async (payload) => ran.push(payload.n));
  await Promise.all([HubSocket.request("mine", { n: 1 }), HubSocket.request("mine", { n: 2 })]);
  assert.deepEqual(ran, [1, 2]);
});

test("who sent a message is the server's word, not the message's", async () => {
  const seen = [];
  HubSocket.register("who", async (payload, user) => seen.push(user.id));
  HubSocket.on("ping", (payload, sender) => seen.push(sender?.id));
  sent.length = 0;
  await listener({ kind: "request", requestId: "x", op: "who", payload: {}, senderId: "gm", gmId: "gm" }, "p1");
  await listener({ kind: "event", event: "ping", payload: {}, userIds: null, senderId: "gm" }, "p1");
  assert.deepEqual(seen, ["p1", "p1"], "a player can't sign as the GM");
  assert.equal(sent[0].targetId, "p1", "and the answer goes back to them");
});
