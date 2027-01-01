import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { accidentalCancels, isStoppable } from "../tools/stoppable-hooks.mjs";

const pack = async (name) => {
  const dir = new URL(`../packs/_source/${name}/`, import.meta.url);
  return Promise.all((await readdir(dir)).filter((f) => f.endsWith(".json")).map(async (f) => JSON.parse(await readFile(new URL(f, dir), "utf8"))));
};

test("the check finds listeners that could cancel a hook by accident", () => {
  const hooks = (text) => accidentalCancels(text).map((x) => x.hook);
  assert.ok(isStoppable("preUpdateItem") && isStoppable("canvasReady") && isStoppable("dropCanvasData"));
  assert.ok(!isStoppable("updateItem") && !isStoppable("renderActorSheetV2"));
  assert.deepEqual(hooks('Hooks.on("preUpdateItem", (item, changes) => item.ours && fix(changes));'), ["preUpdateItem"]);
  assert.deepEqual(hooks('Hooks.on("preUpdateItem", (item, { a } = {}, b = f(1)) => x(item));'), ["preUpdateItem"]);
  assert.deepEqual(hooks('for (const hook of ["createToken", "canvasReady"]) Hooks.on(hook, () => go());'), ["canvasReady"]);
  assert.deepEqual(hooks('for (const hook of ["createToken"]) Hooks.on(hook, () => go());'), []);
  assert.deepEqual(hooks('Hooks.on("canvasReady", () => {\n  go();\n});'), []);
  assert.deepEqual(hooks('Hooks.on("canvasReady", async () => go());'), [], "a promise is never false");
  assert.deepEqual(hooks('Hooks.on("updateItem", (i) => i.ours && go());'), [], "nothing to cancel");
  assert.deepEqual(hooks('// may-cancel: refuses what does not fit\nHooks.on("preCreateItem", (i) => fits(i));'), []);
});

test("no item says it is used in a way the system refuses", async () => {
  // Cyberpunk RED 0.93.3's choices; anything else logs a validation error and is replaced.
  const usage = ["always", "carried", "equipped", "installed", "rezzed", "snorted", "toggled"];
  for (const name of ["lifestyle", "lifestyle-2070", "street-goods", "items-2070", "fashion-2070"]) {
    for (const d of await pack(name)) if (d.system?.usage !== undefined) assert.ok(usage.includes(d.system.usage), `${name}: ${d.name} (${d.system.usage})`);
  }
});

test("a gun with no damage is one whose card gives none", async () => {
  const guns = (await pack("items-2070")).filter((d) => d.type === "weapon" && d.system.isRanged && !/\dd\d/.test(d.system.damage));
  // Autofire-only guns: RED rolls Autofire's own 2d6, whatever the gun's damage says.
  const rest = guns.filter((d) => !(d.system.fireModes.autoFire > 0 && d.system.weaponSkill === "Autofire")).map((d) => d.name).sort();
  assert.deepEqual(rest, ["Hello Cutie Pwr-Up ModBall Gun", "Microwaver", "Pursuit Security Crybaby", "Shrieker"]);
});

test("shell-only shotguns deal a Shotgun Shell's damage and load only shells; the ModBall Gun loads ModBalls", async () => {
  const by = new Map((await pack("items-2070")).map((d) => [d.name, d.system]));
  const shells = { "Techronika ST-53 Grom": "4d6", Dezerter: "4d6", "Guts (Rebecca’s Shotgun)": "4d6", "Arasaka JKE-8 Musashi": "3d6", "Darra Polytechnic DAS-16 Blazar": "3d6" };
  for (const [name, damage] of Object.entries(shells)) {
    assert.equal(by.get(name).damage, damage, name);
    assert.deepEqual(by.get(name).ammoVariety, ["shotgunShell"], name);
  }
  assert.deepEqual(by.get("Hello Cutie Pwr-Up ModBall Gun").ammoVariety, ["paintball"]);
  const chaos = by.get("Chaos (Royce’s Pistol)");
  assert.equal(chaos.damage, "3d6", "what it deals before its first reload");
  assert.equal(chaos.magazine.max, 20);
});

/* ------------------------------------------ */
/*  Windows                                   */
/* ------------------------------------------ */

/** ApplicationV2 as far as opening goes: drawn in its own time, and no element to bring forward until then. */
class Window {
  #element = null;
  fronted = 0;
  get rendered() { return !!this.#element; }
  async render() {
    await new Promise((r) => setTimeout(r, 1));
    if (!this.fails) this.#element = { style: {} };
    return this;
  }
  bringToFront() {
    this.#element.style.zIndex = "1";
    this.fronted++;
  }
}

for (const [name, path] of [["Neon Hub", "../scripts/compat.js"], ["Full Borg", "../full-borg/scripts/constants.js"]]) {
  test(`${name}: opening a window the first time waits for it before bringing it forward`, async () => {
    const { showWindow } = await import(path);
    const app = new Window();
    assert.throws(() => app.bringToFront(), TypeError, "as Foundry's own does");
    assert.equal(await showWindow(app), app);
    assert.equal(app.fronted, 1);
    await showWindow(app);
    assert.equal(app.fronted, 2, "and again when it's open already");
    const shut = Object.assign(new Window(), { fails: true });
    await showWindow(shut);
    assert.equal(shut.fronted, 0, "not one that didn't come up");
  });
}

test("no window is brought forward straight after asking for it to be drawn", async () => {
  for (const root of ["../scripts/", "../full-borg/scripts/"]) {
    const dir = new URL(root, import.meta.url);
    for (const f of (await readdir(dir, { recursive: true })).filter((x) => x.endsWith(".js"))) {
      assert.doesNotMatch(await readFile(new URL(f, dir), "utf8"), /\.render\(\{ force: true \}\);\s*\n\s*\S+\.bringToFront/, f);
    }
  }
});
