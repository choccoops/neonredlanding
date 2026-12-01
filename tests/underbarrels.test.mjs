/** An underbarrel "fired with the gun's own Skill" takes that Skill once it's in a gun. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const MOD = "cpr-neon-hub";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const items = readdirSync(path.join(root, "packs/_source/items-2070")).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(root, "packs/_source/items-2070", f), "utf8")));
const U = await import("../scripts/items/underbarrels.js");

test("in the pack: the ones whose entry says so carry the flag, and the table by name says the same", () => {
  const said = items.filter((d) => d.type === "itemUpgrade" && /fired with the gun's own Skill/.test(d.system.description.value));
  assert.deepEqual(said.map((d) => d.name.toLowerCase()).sort(), [...U.HOST_SKILL].sort());
  for (const d of said) assert.deepEqual(d.flags[MOD].underbarrel, { hostSkill: true }, d.name);
  assert.deepEqual(items.filter((d) => d.flags?.[MOD]?.underbarrel).length, said.length);
  assert.equal(U.hostSkillOf(items.find((d) => d.name === "Micromissile Underbarrel")), false, "Heavy Weapons, by its own entry");
  assert.equal(U.hostSkillOf({ type: "itemUpgrade", name: "Shrieker Underbarrel", flags: {} }), true, "an older copy, by name");
  assert.equal(U.hostSkillOf({ type: "weapon", name: "Shrieker Underbarrel" }), false);
});

test("in a gun it fires with that gun's Skill; loose, it keeps what it has", async () => {
  const under = (id, name, skill = "Handgun") => ({ id, type: "itemUpgrade", name, flags: {}, system: { weaponSkill: skill } });
  const gun = (id, skill, list) => ({ id, type: "weapon", name: id, flags: {}, system: { weaponSkill: skill, installedItems: { list } } });
  const all = [gun("rifle", "Shoulder Arms", ["m", "x"]), gun("pistol", "Handgun", ["s"]), under("m", "Microwaver Underbarrel"), under("s", "Stun Gun Underbarrel"),
    under("x", "Micromissile Underbarrel", "Heavy Weapons"), under("loose", "Shrieker Underbarrel", "Archery")];
  assert.deepEqual(U.hostSkillUpdates(all), [{ _id: "m", "system.weaponSkill": "Shoulder Arms" }]);
  assert.deepEqual(U.hostSkillUpdates([]), []);
  const sent = [];
  const actor = { isOwner: true, items: all, async updateEmbeddedDocuments(type, updates) { sent.push(updates); } };
  assert.equal(await U.Underbarrels.sync(actor), 1);
  assert.deepEqual(sent, [[{ _id: "m", "system.weaponSkill": "Shoulder Arms" }]]);
  assert.equal(await U.Underbarrels.sync({ ...actor, isOwner: false }), 0);
});
