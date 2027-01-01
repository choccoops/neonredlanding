/** The Item Compendium's weapons, armor, cyberware, attachments and ammunition do what their cards say (tools/gen/as_written.py, scripts/items/as-written.js). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const load = (p) => readdirSync(path.join(root, p)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, p, f), "utf8")));
const items = load("packs/_source/items-2070").filter((d) => d.system);
const actors = [...load("packs/_source/rides-2070"), ...load("packs/_source/mooks-2070"), ...load("full-borg/packs/_source/fbc-bodies-2070")].filter((d) => d.items);
const named = (name, type) => {
  const d = items.find((i) => i.name === name && (!type || i.type === type));
  assert.ok(d, `${name} is in the pack`);
  return d;
};
const s = (name, type) => named(name, type).system;
const flag = (name, key) => named(name).flags[MOD][key];
const weapons = items.filter((d) => d.type === "weapon" || d.system.isWeapon);
const ammo = items.filter((d) => d.type === "ammo");
const armor = items.filter((d) => d.type === "armor");

const modules = new Map();
globalThis.foundry ??= { utils: {} };
globalThis.game = { modules };
const { AsWritten, SHELL_BY_NAME, attackPenalty, shellDamage } = await import("../scripts/items/as-written.js");
const { addDice } = await import("../scripts/items/host-mods.js");

/* ---------------- the pack ---------------- */

test("every melee weapon halves armor, unless its card says not", () => {
  const MELEE = ["lightMelee", "medMelee", "heavyMelee", "vHeavyMelee"];
  const not = ["Cynosure Crowbar", "Hello Cutie Pwr-Up Hypurr-Hammer"];
  const melee = weapons.filter((d) => !d.system.isRanged && MELEE.includes(d.system.weaponType));
  assert.ok(melee.length > 70, `${melee.length} melee weapons`);
  for (const d of melee.filter((x) => !not.includes(x.name))) {
    assert.ok(d.system.canIgnoreArmor && d.system.ignoreArmorPercent === 50, d.name);
  }
  for (const name of not) assert.ok(!s(name).canIgnoreArmor || s(name).ignoreArmorPercent === 0, name);
  for (const d of weapons.filter((x) => x.system.isRanged)) assert.ok(!(d.system.canIgnoreArmor && d.system.ignoreArmorPercent), `${d.name}: a gun doesn't`);
  for (const a of actors) {
    for (const i of a.items.filter((x) => (x.type === "weapon" || x.system.isWeapon) && !x.system.isRanged && MELEE.includes(x.system.weaponType) && !not.includes(x.name))) {
      assert.equal(i.system.ignoreArmorPercent, 50, `${a.name}: ${i.name}`);
    }
  }
});

test("armor below a card's SP is ignored altogether", () => {
  for (const [name, sp] of Object.entries({ "Arasaka KSJR-23 Aka-Ashi": 9, "Rhinemetall EMG-70 Railgun": 11, "Hello Cutie Mono-Paw": 11, "Kendachi M-35 Mono-Wakizashi": 7 })) {
    assert.deepEqual([s(name).canIgnoreArmor, s(name).ignoreBelowSP], [true, sp], name);
  }
});

test("a Shotgun Shell deals 3d6 from a standard shotgun; guns with their own dice carry them, on the pack and by name alike", () => {
  const flagged = Object.fromEntries(weapons.filter((d) => d.flags[MOD].shellDamage).map((d) => [d.name, d.flags[MOD].shellDamage]));
  assert.deepEqual(flagged, SHELL_BY_NAME);
  const shells = ammo.filter((d) => d.system.variety === "shotgunShell");
  for (const d of shells) {
    const { mode, value } = d.system.overrides.damage;
    assert.ok(mode === "set" && ["3d6", "0"].includes(value), `${d.name}: ${mode} ${value}`);
  }
  assert.equal(s("Basic Ammunition (Shotgun Shell)").overrides.damage.value, "3d6");
});

test("dice that drop their lowest roll that way", () => {
  assert.equal(s("Arasaka STKM-45 Hanzo").damage, "4d6dl2");
  assert.equal(s("Budget Arms Carnage").damage, "6d6dl1");
});

test("a card's crit and attack rules: 5s as 6s, and a penalty the system's own field can't hold", () => {
  const five = ["Ba Xing Chong (Smasher’s Shotgun)", "Baseball Bat X-MOD2", "Comrade’s Hammer", "Dezerter", "Gold Plated Bat", "Guts (Rebecca’s Shotgun)", "MA70 HB X-MOD2",
    "Malorian Arms 3577 Reaver", "Midnight Arms MA70 HB", "Ogou", "Psalm 11:6", "Rostović DB-10 Sekira", "Urbantech Auto-Slugger"].sort();
  assert.deepEqual(weapons.filter((d) => d.system.damageCrit?.threshold === 5).map((d) => d.name).sort(), five);
  for (const d of weapons) assert.ok(d.system.attackmod >= 0, `${d.name}: Cyberpunk RED makes a negative attackmod 0`);
  const minus = Object.fromEntries(weapons.filter((d) => d.flags[MOD].attackPenalty !== undefined).map((d) => [d.name, d.flags[MOD].attackPenalty]));
  assert.deepEqual(minus, { "Ba Xing Chong (Smasher’s Shotgun)": -2, "Baseball Bat X-MOD2": -2, "Comrade’s Hammer": -2, "Rostović DB-10 Sekira": -2, "Urbantech Auto-Slugger": -2,
    "MA70 HB X-MOD2": 0, "Midnight Arms MA70 HB": 0, "Psalm 11:6": 0 });
  for (const d of ammo.filter((x) => /^Explosive Ammunition \(|^Arrow \(Explosive\)$/.test(x.name))) assert.equal(d.flags[MOD].attackPenalty, -2, d.name);
});

test("Excellent Quality gives +1 to attacks, and variants load what their cards say", () => {
  for (const name of ["Amstaff", "Chesapeake", "Kappa X-MOD2", "Baseball Bat X-MOD2"]) {
    assert.equal(s(name).quality, "excellent", name);
    assert.ok(s(name).attackmod >= 1, name);
  }
  assert.deepEqual(s("The Headsman").ammoVariety, ["shotgunSlug"]);
  assert.deepEqual([s("Centurian Essentials Rocket-Slinger").weaponType, s("Centurian Essentials Rocket-Slinger").ammoVariety], ["bow", ["arrow"]]);
  assert.equal(s("Hansen Armory Chupacabra").dvTable, "DV Battle Rifle");
  assert.deepEqual([s("Amstaff").damage, s("Hansen Armory Mauler").damage], ["4d6", "4d6"], "their slugs: the Rechamber is the shells'");
});

test("ammunition's own damage, ablation and how it's sold", () => {
  const dmg = (n) => [s(n).overrides.damage.mode, s(n).overrides.damage.value];
  assert.deepEqual(dmg("Grenade (Laser)"), ["set", "4d6"]);
  assert.equal(s("Grenade (Laser)").ablationValue, 0);
  assert.deepEqual(dmg("Ouchie ModBall"), ["set", "2d6"]);
  assert.deepEqual(dmg("Mega Ouchie ModBall"), ["set", "3d6"]);
  assert.equal(s("Grenade (Shuriken Tornado)").ablationValue, 2);
  for (const n of ["Poison", "Biotoxin", "Sleep"]) assert.equal(s(`Arrow (${n})`).amount, 10, n);
  for (const n of ["Improved Smart", "Harpoon", "Hypo"]) assert.equal(s(`Arrow (${n})`).amount, 1, n);
  for (const n of ["Improved EMP", "Heavy Scent Ball", "Blind Box Magazine"]) assert.ok(items.some((d) => d.name.includes(n) && d.type === "gear"), `${n} stays gear`);
  assert.equal(named("ModBall Construction Kit").type, "gear");
});

test("every weapon has ammunition in the pack for each kind it loads", () => {
  const have = new Set(ammo.map((d) => d.system.variety));
  for (const d of weapons) for (const v of d.system.ammoVariety ?? []) assert.ok(have.has(v), `${d.name} loads ${v}`);
});

test("the Microwaver and Shrieker load a Battery Pack and nothing else, and come with one wherever they're mounted", () => {
  const pack = named("Battery Pack", "ammo");
  assert.deepEqual([pack.system.variety, pack.system.amount, pack.system.price.market, pack.system.overrides.damage.mode], ["battery", 8, 50, "none"]);
  for (const n of ["Microwaver", "Shrieker"]) assert.deepEqual([s(n).ammoVariety, s(n).magazine.max], [["battery"], 8], n);
  let guns = 0;
  for (const a of actors) {
    for (const g of a.items.filter((i) => i.type === "weapon" && i.system.ammoVariety?.includes("battery"))) {
      guns += 1;
      const loaded = a.items.find((i) => i.type === "ammo" && g.system.installedItems.list.includes(i._id));
      assert.equal(loaded?.system.variety, "battery", `${a.name}: ${g.name}`);
      assert.equal(g.system.magazine.value, g.system.magazine.max, `${a.name}: ${g.name} is charged`);
    }
  }
  assert.equal(guns, 4, "the Neo Gorgon's two, the Rht-1 Moth's and the Octant's");
});

test("armor has its class's upgrade slots, not three for everything", () => {
  const three = armor.filter((d) => d.system.installedItems.slots === 3);
  assert.ok(three.length < armor.length / 2, `${three.length} of ${armor.length} have 3`);
  assert.ok(new Set(armor.map((d) => d.system.installedItems.slots)).size > 3);
  // A piece and its helmet are one class.
  for (const d of armor.filter((x) => x.name.endsWith("(Head)"))) {
    const body = armor.find((x) => x.name === d.name.replace("(Head)", "(Body)"));
    if (body && body.system.bodyLocation.sp === d.system.headLocation.sp) assert.equal(d.system.installedItems.slots, body.system.installedItems.slots, d.name);
  }
  for (const d of armor) assert.ok(d.system.installedItems.usedSlots <= d.system.installedItems.slots, d.name);
});

test("one-piece suits are one item, and no helmet is sold that the cards don't have", () => {
  for (const n of ["Bodyweight Suit", "Gibson Battlegear Tactical Smart Armor", "Fire Brand Bunker Gear", "Lotos Netsuit", "Hydrosubsidium Diving Suit"]) {
    const d = named(n, "armor");
    assert.ok(d.system.isBodyLocation && d.system.isHeadLocation && d.system.bodyLocation.sp > 0 && d.system.headLocation.sp > 0, n);
    assert.ok(!items.some((i) => i.name === `${n} (Head)` || i.name === `${n} (Body)`), n);
  }
  for (const n of ["SkidRow Trench", "Mimic Clothing Kit", "Masetto AirRider", "Gibson Battlegear Max-Vest"]) assert.ok(!items.some((i) => i.type === "armor" && i.name === `${n} (Head)`), n);
  const ids = new Set(items.map((d) => d._id));
  assert.equal(ids.size, items.length);
});

test("an AudioVox helps the instrument it's for, and a Techscanner the Tech Skills", () => {
  assert.ok(named("AudioVox").effects.some((e) => e.changes.some((c) => c.key === "bonuses.playInstrument(Singing)")));
  const arm = named("Techscanner (arm)").effects.flatMap((e) => e.changes);
  assert.equal(arm.length, 7);
  assert.ok(arm.every((c) => c.value === "2"));
});

/* ---------------- the runtime ---------------- */

const shell = (mode = "set", value = "3d6", flags = {}) => ({ id: "ammo", type: "ammo", name: "Basic Ammunition (Shotgun Shell)", flags: { [MOD]: flags }, system: { variety: "shotgunShell", overrides: { damage: { mode, value } } } });
const gun = (name, varieties = ["shotgunShell", "shotgunSlug"], flags = {}) => ({ name, type: "weapon", flags: { [MOD]: flags }, system: { damage: "5d6", ammoVariety: varieties } });
const rechamber = { type: "itemUpgrade", name: "Shotgun Rechamber", flags: {}, system: {} };

test("a shell's dice: 3d6, the gun's own, a Rechamber's die, and a round that says otherwise", () => {
  assert.equal(shellDamage(gun("Shotgun"), shell()), "3d6");
  assert.equal(shellDamage(gun("X", undefined, { shellDamage: "4d6" }), shell()), "4d6");
  assert.equal(shellDamage(gun("Ba Xing Chong (Smasher’s Shotgun)"), shell()), "5d6", "a copy from before the flag");
  assert.equal(shellDamage(gun("Shotgun"), shell("none")), "3d6", "an old copy of the shells");
  assert.equal(shellDamage(gun("Shotgun"), shell(), [rechamber]), "4d6");
  assert.equal(shellDamage(gun("X", undefined, { shellDamage: "5d6" }), shell(), [rechamber]), "5d6", "5d6 at most");
  assert.equal(shellDamage(gun("Shotgun"), shell("set", "0")), null);
  assert.equal(shellDamage(gun("Shotgun"), shell("modify", "-1d6")), null);
  assert.equal(shellDamage(gun("Shotgun"), { ...shell(), system: { variety: "shotgunSlug" } }), null, "slugs are the gun's");
  assert.equal(shellDamage(gun("Shotgun"), null), null, "nothing loaded");
  assert.equal(shellDamage(gun("Homemade", ["shotgunShell"]), shell("none")), null, "a shell-only gun's damage is its shell's");
  assert.equal(shellDamage({ ...gun("Someone else's"), flags: {} }, { ...shell(), flags: {} }), null, "not ours");
});

test("the five shell-only guns keep their cards' damage, whichever copy of the shells is loaded", () => {
  for (const [name, dice] of Object.entries({ "Techronika ST-53 Grom": "4d6", Dezerter: "4d6", "Guts (Rebecca’s Shotgun)": "4d6", "Arasaka JKE-8 Musashi": "3d6", "Darra Polytechnic DAS-16 Blazar": "3d6" })) {
    for (const round of [shell(), shell("none")]) assert.equal(shellDamage(named(name), round) ?? s(name).damage, dice, name);
  }
});

test("a Rechamber adds its die to dice that drop their lowest", () => {
  assert.equal(addDice("4d6dl1", { add: 1, max: 5 }), "5d6dl1");
  assert.equal(addDice("6d6dl1", { add: 1, max: 5 }), "6d6dl1");
});

test("an attack penalty is the weapon's own, else its round's", () => {
  const boom = { name: "Explosive", flags: { [MOD]: { attackPenalty: -2 } } };
  assert.equal(attackPenalty(gun("A"), null), null);
  assert.equal(attackPenalty(gun("A"), boom).value, -2);
  assert.equal(attackPenalty(gun("A", [], { attackPenalty: 0 }), boom), null, "Psalm 11:6 fires them without the −2");
  const hammer = attackPenalty(gun("A", [], { attackPenalty: -2 }), boom);
  assert.deepEqual([hammer.value, hammer.from.name], [-2, "A"], "once, not twice");
});

/** An item whose methods are handed to it afresh on every data preparation, as Cyberpunk RED's are. */
class Item {
  constructor(data, others = []) {
    Object.assign(this, structuredClone(data), { actor: { items: new Map(others.map((o) => [o.id, o])) } });
    this.system.installedItems = { list: others.map((o) => o.id) };
  }
  loadMixins() {
    this.getWeaponDamage = function () {
      const over = [...this.actor.items.values()].find((i) => i.type === "ammo")?.system.overrides?.damage;
      return over?.mode === "set" ? over.value : this.system.damage;
    };
    this._createAttackRoll = () => ({ mods: [], addMod(m) { for (const x of m) if (!this.mods.some((y) => y.id && y.id === x.id)) this.mods.push(x); } });
  }
}

test("the system's own damage and attack rolls take them, once, and go by Neon Combat Manager where it handles them", () => {
  assert.ok(AsWritten.patch(Item.prototype));
  assert.ok(!AsWritten.patch(Item.prototype), "patched once");
  const fire = (data, round) => {
    const i = new Item(data, round ? [round] : []);
    i.loadMixins();
    i.loadMixins();
    return i;
  };
  assert.equal(fire(named("Shotgun"), shell()).getWeaponDamage(), "3d6");
  assert.equal(fire(named("Ba Xing Chong (Smasher’s Shotgun)"), shell()).getWeaponDamage(), "5d6");
  assert.equal(fire(named("Shotgun")).getWeaponDamage(), "5d6");
  const mods = (i) => i._createAttackRoll().mods;
  const hammer = mods(fire(named("Comrade’s Hammer")));
  assert.deepEqual(hammer.map((m) => m.value), [-2]);
  assert.ok(hammer[0].id, "told apart from the weapon's own +1");
  assert.deepEqual(mods(fire(named("Shotgun"))), []);
  assert.deepEqual(mods(fire(named("Shotgun"), { ...structuredClone(named("Explosive Ammunition (Shotgun Slug)", "ammo")), id: "b" })).map((m) => m.value), [-2]);

  const ncm = { active: true, api: { arsenal: {} } };
  modules.set("cpr-neon-combat-manager", ncm);
  assert.equal(fire(named("Ba Xing Chong (Smasher’s Shotgun)"), shell()).getWeaponDamage(), "5d6", "it has no shell dice of its own yet");
  assert.deepEqual(mods(fire(named("Comrade’s Hammer"))).map((m) => m.value), [-2]);
  ncm.api.arsenal.shellDamage = () => true;
  assert.equal(fire(named("Ba Xing Chong (Smasher’s Shotgun)"), shell()).getWeaponDamage(), "3d6", "left to it");
  const text = structuredClone(named("Comrade’s Hammer"));
  text.system.description.value = "<p>−2 to every attack.</p>";
  assert.deepEqual(mods(fire(text)), [], "it reads this one off the card");
  modules.clear();
});

test("no card has both the flag and the words Neon Combat Manager reads a penalty from", () => {
  for (const d of items.filter((i) => i.flags[MOD]?.attackPenalty)) assert.doesNotMatch(d.system.description.value, /[−-]\d+ to every attack/i, d.name);
});
