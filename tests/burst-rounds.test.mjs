import { test } from "node:test";
import assert from "node:assert/strict";

globalThis.foundry = { utils: { getProperty: (o, k) => k.split(".").reduce((x, p) => x?.[p], o) } };
const { BurstRounds, BURST_BY_NAME, burstRounds, burstFireExtra, shellAutofire, cardRounds, shotRounds } = await import("../scripts/items/burst-rounds.js");

const MOD = "cpr-neon-hub";
const up = (name) => ({ id: name, type: "itemUpgrade", name, system: {}, flags: { [MOD]: { burstMod: BURST_BY_NAME[name] } } });
const shotgun = { type: "weapon", system: { weaponType: "shotgun", dvTable: "DV Shotgun", description: { value: "" } }, flags: {} };
const ar = { type: "weapon", system: { weaponType: "assaultRifle", dvTable: "DV Assault Rifle", description: { value: "" } }, flags: {} };
const hmg = { type: "weapon", system: { weaponType: "assaultRifle", dvTable: "DV Machine Gun", description: { value: "" } }, flags: { [MOD]: { autofireRounds: 20 } } };

test("the control group: 4 slugs a burst, and with shells Autofire is the 4-shell attack", () => {
  const acg = [up("Shotgun Automatic Control Group")];
  assert.equal(burstRounds(shotgun, "autofire", acg, "shotgunSlug"), 4);
  assert.equal(burstRounds(shotgun, "autofire", acg, "shotgunShell"), 4);
  assert.deepEqual(shellAutofire(acg, "shotgunShell"), { shells: 4, shellDodge: -3 });
  assert.equal(shellAutofire(acg, "shotgunSlug"), null, "slugs are a real burst");
  assert.equal(shellAutofire([], "shotgunShell"), null);
  assert.equal(burstRounds(shotgun, "autofire", [], "shotgunSlug"), 10, "without it, CPR's 10");
});

test("Gatling doubles both modes; the autosears only touch Autofire", () => {
  assert.equal(burstRounds(ar, "autofire", [up("Gatling Barrel")]), 20);
  assert.equal(burstRounds(ar, "suppressive", [up("Gatling Barrel")]), 20);
  assert.equal(burstRounds(ar, "autofire", [up("Efficient Autosear")]), 6);
  assert.equal(burstRounds(ar, "suppressive", [up("Efficient Autosear")]), 10);
  assert.equal(burstRounds(hmg, "autofire", []), 20, "its card's 20 rounds each");
  assert.equal(burstRounds(hmg, "autofire", [up("Efficient Autosear")]), 20, "not a 10-round gun");
  assert.equal(burstRounds(hmg, "autofire", [up("Superior Autosear")]), 10);
  assert.equal(burstRounds(hmg, "autofire", [up("Superior Autosear"), up("Gatling Barrel")]), 20, "40 halved");
  assert.equal(burstRounds(ar, "autofire", [up("Superior Autosear"), up("Gatling Barrel")]), 10, "Gatling's 20, back to 10");
  const mg = { ...ar, system: { ...ar.system, dvTable: "DV Machine Gun" } };
  assert.equal(burstRounds(mg, "autofire", [up("Efficient Autosear")]), 10, "not on machine guns");
});

test("the Burst Governor: 5 fewer in both modes, to no fewer than 5, after everything else", () => {
  const gov = up("Burst Governor");
  assert.equal(burstRounds(ar, "autofire", [gov]), 5);
  assert.equal(burstRounds(ar, "suppressive", [gov]), 5);
  assert.equal(burstRounds(hmg, "autofire", [gov]), 15);
  assert.equal(burstRounds(ar, "autofire", [gov, up("Gatling Barrel")]), 15, "20, then 5 fewer");
  assert.equal(burstRounds(ar, "autofire", [gov, up("Efficient Autosear")]), 5, "6, then down to the minimum");
  assert.equal(burstRounds(shotgun, "autofire", [gov, up("Shotgun Automatic Control Group")], "shotgunSlug"), 4, "a 4-slug burst doesn't go up to 5");
  assert.equal(burstRounds(shotgun, "autofire", [gov, up("Shotgun Automatic Control Group")], "shotgunShell"), 4, "the shell attack isn't a burst");
});

test("a Heavy Barrel: Autofire spends double while its switch is on", () => {
  const heavy = up("Heavy Barrel");
  assert.equal(burstRounds(ar, "autofire", [heavy]), 10, "off: as the gun");
  assert.equal(burstRounds(ar, "autofire", [heavy], "", ["heavy"]), 20);
  assert.equal(burstRounds(ar, "suppressive", [heavy], "", ["heavy"]), 10, "Autofire only");
  assert.equal(burstRounds(ar, "autofire", [], "", ["heavy"]), 10, "a switch with no barrel");
  assert.equal(burstRounds(ar, "autofire", [heavy, up("Burst Governor")], "", ["heavy"]), 10, "5, doubled");
  assert.equal(burstRounds(hmg, "autofire", [heavy, up("Superior Autosear")], "", ["heavy", "deployed"]), 20, "20 halved, doubled");
  assert.equal(burstRounds(ar, "autofire", [{ type: "itemUpgrade", name: "Heavy Barrel", system: {}, flags: {} }], "", ["heavy"]), 20, "an older copy, by name");
});

test("Burst Mod Internals: Burst Fire spends 2 more, every shot for Fixed, on its switch otherwise", () => {
  const NAME = "Burst Mod Internals (Bimodal / Fixed / Selective)";
  const mod = (variant) => ({ ...up(NAME), flags: { [MOD]: { burstMod: BURST_BY_NAME[NAME], ...(variant ? { variant } : {}) } } });
  assert.deepEqual(BURST_BY_NAME[NAME], { burstFire: 2, switch: "burst" });
  assert.equal(burstFireExtra([mod("fixed")]), 2, "Fixed fires bursts only");
  assert.equal(burstFireExtra([mod("bimodal")]), 0);
  assert.equal(burstFireExtra([mod("bimodal")], ["burst"]), 2);
  assert.equal(burstFireExtra([mod("selective")], ["heavy"]), 0);
  assert.equal(burstFireExtra([mod(null)], ["burst"]), 2, "not picked yet: on its switch");
  assert.equal(burstFireExtra([mod(null)]), 0);
  assert.equal(burstFireExtra([up("Gatling Barrel")], ["burst"]), 0);
  assert.equal(burstFireExtra([{ type: "itemUpgrade", name: "Burst Mod Internals (Fixed)", system: {}, flags: { [MOD]: { burstMod: { burstFire: 2 } } } }]), 2, "a copy renamed for its option");
  const gun = (text) => ({ type: "weapon", system: { description: { value: `<p>${text}</p>` } }, flags: {} });
  assert.equal(shotRounds(gun("Nothing special."), 9, { extra: 2 }), 3);
  assert.equal(shotRounds(gun("Nothing special."), 3, { extra: 2 }), 3);
  assert.equal(shotRounds(gun("Nothing special."), 2, { extra: 2 }), 2, "short: a normal shot that empties the magazine");
  assert.equal(shotRounds(gun("Nothing special."), 1, { extra: 2 }), 1);
  assert.equal(shotRounds(gun("Nothing special."), 0, { extra: 2 }), 1, "empty: Cyberpunk RED's own check refuses it");
  const burst = gun("Single Shot fires a 3-round burst (or empties the magazine).");
  assert.equal(shotRounds(burst, 12, { extra: 2 }), 5, "on a gun that already fires bursts, the 2 add on");
  assert.equal(shotRounds(burst, 4, { extra: 2 }), 4);
  const strict = gun("Every shot is a 2-round burst; it won't fire with fewer than 2 left.");
  assert.equal(shotRounds(strict, 9, { extra: 2 }), 4);
  assert.equal(shotRounds(strict, 1, { extra: 2 }), 2, "its own burst still refuses");
  assert.equal(shotRounds(gun("An Aimed Shot fires 2 rounds for +1d6 (6d6)."), 9, { aimed: true, extra: 2 }), 4);

  // Through the wrap, with Neon Combat Manager's switches on the actor.
  const NCM = "cpr-neon-combat-manager";
  globalThis.game = { modules: { get: (id) => (id === NCM ? { active: true } : null) } };
  const proto = { loadMixins() { this.bulletConsumption = (roll) => (roll.auto ? 10 : 1); } };
  BurstRounds.patch(proto);
  const fitted = { b: { ...mod("bimodal"), id: "b" }, h: { ...up("Heavy Barrel"), id: "h" } };
  const actor = { flags: { "cyberpunk-red-core": { "firetype-g": "autofire" }, [NCM]: { arsenal: { g: { sw: {} } } } }, items: { get: (id) => fitted[id] } };
  const item = Object.assign(Object.create(proto), ar, { id: "g", actor, system: { ...ar.system, magazine: { value: 25 }, installedItems: { list: ["b", "h"] } } });
  item.loadMixins();
  assert.deepEqual([item.bulletConsumption({ auto: false }), item.bulletConsumption({ auto: true })], [1, 10], "both switches off");
  actor.flags[NCM].arsenal.g.sw = { burst: true, heavy: true };
  assert.deepEqual([item.bulletConsumption({ auto: false }), item.bulletConsumption({ auto: true })], [3, 20]);
  actor.flags[NCM].arsenal.other = actor.flags[NCM].arsenal.g;
  delete actor.flags[NCM].arsenal.g;
  assert.deepEqual([item.bulletConsumption({ auto: false }), item.bulletConsumption({ auto: true })], [1, 10], "another weapon's switches");
  fitted.b = { ...mod("fixed"), id: "b" };
  assert.equal(item.bulletConsumption({ auto: false }), 3, "Fixed: every shot");
  item.system.magazine.value = 2;
  assert.equal(item.bulletConsumption({ auto: false }), 2);
  delete globalThis.game;
});

test("the patch: CPR's own count, replaced each time the item's mixins load", () => {
  class Item {
    loadMixins() {
      this.bulletConsumption = (roll) => (roll.auto ? 10 : 1);
    }
  }
  assert.equal(BurstRounds.patch(Item.prototype), true);
  assert.equal(BurstRounds.patch(Item.prototype), false, "once");
  const acg = { id: "acg", type: "itemUpgrade", name: "Shotgun Automatic Control Group", system: {}, flags: {} };
  const shells = { id: "ammo", type: "ammo", system: { variety: "shotgunShell" } };
  const gun = new Item();
  Object.assign(gun, { id: "gun", type: "weapon", system: { weaponType: "shotgun", dvTable: "DV Shotgun", installedItems: { list: ["acg", "ammo"] } }, flags: {} });
  gun.actor = { flags: { "cyberpunk-red-core": { "firetype-gun": "autofire" } }, items: { get: (id) => ({ acg, ammo: shells })[id] } };
  gun.loadMixins();
  assert.equal(gun.bulletConsumption({ auto: true }), 4, "an older copy, known by name");
  assert.equal(gun.bulletConsumption({ auto: false }), 1, "a single shot is CPR's");
  gun.loadMixins();
  assert.equal(gun.bulletConsumption({ auto: true }), 4, "still wrapped after the next prepare");
  gun.actor.flags["cyberpunk-red-core"]["firetype-gun"] = "suppressive";
  assert.equal(gun.bulletConsumption({ auto: true }), 10);
});

test("a weapon's own card: the rounds its Autofire spends, and a Single Shot that's a burst", () => {
  const gun = (text, flags = {}) => ({ type: "weapon", system: { weaponType: "assaultRifle", dvTable: "DV Assault Rifle", description: { value: `<p>${text}</p><p><strong>Class:</strong> Assault Rifle</p>` } }, flags });
  assert.equal(burstRounds(gun("Autofire uses 6 rounds instead of 10."), "autofire", []), 6);
  assert.equal(burstRounds(gun("Autofire uses 3 shells instead of 4."), "autofire", []), 3);
  assert.equal(burstRounds(gun("Autofire uses 6 rounds instead of 10.", { [MOD]: { autofireRounds: 20 } }), "autofire", []), 20, "the flag wins");
  assert.equal(burstRounds(gun("Autofire uses 6 rounds instead of 10."), "autofire", [up("Gatling Barrel")]), 12, "attachments still apply");
  assert.deepEqual(cardRounds(gun("Single Shot fires a 3-round burst. With fewer than 3 left, it empties the magazine for 2d6.")).burst, { rounds: 3, every: false, short: "empty" });
  assert.deepEqual(cardRounds(gun("Every shot is a 3-round burst; it won't fire with fewer than 3 left. Ablates 1 extra SP.")).burst, { rounds: 3, every: true, short: "refuse" });
  assert.deepEqual(cardRounds(gun("Single Shot fires a 3-round burst that counts as Armor-Piercing; it won't fire with fewer than 3 left.")).burst, { rounds: 3, every: false, short: "refuse" });
  const yukimura = gun("Single Shot fires a 3-round burst (or empties the magazine).");
  assert.equal(shotRounds(yukimura, 12), 3);
  assert.equal(shotRounds(yukimura, 2), 2, "fires what's left");
  assert.equal(shotRounds(yukimura, 0), 1, "empty: Cyberpunk RED's own check refuses it");
  assert.equal(shotRounds(gun("Every shot is a 2-round burst; it won't fire with fewer than 2 left."), 1), 2, "so the ammo check refuses the shot");
  assert.equal(shotRounds(gun("Nothing special."), 9), 1);
  const hercules = gun("An Aimed Shot fires 2 rounds for +1d6 (6d6).");
  assert.equal(shotRounds(hercules, 9, { aimed: true }), 2);
  assert.equal(shotRounds(hercules, 9), 1, "a plain shot is one round");
  assert.deepEqual(cardRounds(gun("Aimed Shots deal +1d6 (6d6).")), { autofire: null, burst: null, aimed: null });

  // Through the wrap: a single shot spends the burst; Autofire still goes by the card.
  const proto = { loadMixins() { this.bulletConsumption = (roll) => (roll.auto ? 10 : 1); } };
  BurstRounds.patch(proto);
  const item = Object.assign(Object.create(proto), yukimura, { id: "g", actor: { flags: {}, items: { get: () => null } } });
  item.system.magazine = { value: 12 };
  item.system.installedItems = { list: [] };
  item.loadMixins();
  assert.equal(item.bulletConsumption({ auto: false }), 3);
  assert.equal(item.bulletConsumption({ auto: true }), 10);
});
