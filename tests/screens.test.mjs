import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, access } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const MOD = "cpr-neon-hub";
const MATT_ID = "monks-active-tiles";

/* ---- a stand-in Foundry and PIXI, enough for the screens to run without a canvas ---- */

/** An object that answers anything: any property, any call, any `new`. */
const anything = () => new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : (t[k] ??= anything())),
  set: (t, k, v) => ((t[k] = v), true),
  apply: () => anything(),
  construct: () => anything()
});

const settings = new Map([[`${MOD}.screenFx`, true], [`${MOD}.calendarActive`, ""], [`${MOD}.calendarMoonZone`, "UTC"], [`${MOD}.calendars`, { list: [] }]]);
const hooks = new Map();
let ids = 0;
globalThis.foundry = {
  utils: {
    randomID: () => `id${++ids}`,
    deepClone: (o) => structuredClone(o),
    mergeObject: (a, b) => Object.assign(a, b),
    getProperty: (o, k) => k.split(".").reduce((x, p) => x?.[p], o),
    hasProperty: (o, k) => k.split(".").reduce((x, p) => (x && typeof x === "object" && p in x ? x[p] : undefined), o) !== undefined
  }
};
globalThis.Hooks = { on: (name, fn) => hooks.set(name, [...(hooks.get(name) ?? []), fn]), callAll: (name, ...args) => (hooks.get(name) ?? []).forEach((fn) => fn(...args)) };
globalThis.game = {
  user: { isGM: true, character: null },
  system: { id: "cyberpunk-red-core" },
  i18n: { localize: (k) => k, format: (k) => k },
  settings: { get: (m, k) => settings.get(`${m}.${k}`), register: () => {} },
  modules: { get: () => ({ active: true }) }
};
globalThis.Handlebars = { escapeExpression: (s) => String(s) };
globalThis.fromUuidSync = (uuid) => ({ name: `scene ${uuid}` });
globalThis.document = { createElement: () => anything() };
const renders = [];
globalThis.PIXI = {
  BLEND_MODES: { ADD: 1 },
  Sprite: anything(),
  Container: anything(),
  Texture: { from: () => anything() },
  RenderTexture: { create: (o) => ({ ...o, destroyed: false, destroy() { this.destroyed = true; } }) }
};

const D = await import("../scripts/screens/screen-data.js");
const { createEffect } = await import("../scripts/screens/screen-fx.js");
const { Screens } = await import("../scripts/screens/screens.js");
const { MATT } = await import("../scripts/matt.js");

/* ------------------------------------------ */
/*  Data                                      */
/* ------------------------------------------ */

test("an effect's options are filled in and kept inside their ranges", () => {
  assert.equal(D.normalizeFx({ type: "confetti" }), null);
  assert.equal(D.normalizeFx(null), null);
  const rain = D.normalizeFx({ type: "rain", density: 99, angle: "-80", color: "#ff0000" });
  assert.equal(rain.density, 4);
  assert.equal(rain.angle, -45);
  assert.equal(rain.color, 0xff0000);
  assert.equal(rain.speed, 1, "left out: the default");
  assert.equal(rain.fps, 30);
  assert.equal(D.normalizeFx({ type: "neon", color: "not a colour" }).color, D.FX_TYPES.neon.options.color[1]);
  for (const type of Object.keys(D.FX_TYPES)) assert.ok(D.normalizeFx({ type }), type);
});

test("a glow with an image is an image; one without can't be", () => {
  assert.equal(D.normalizeFx({ type: "pulse", src: "a.webp", shape: "star" }).shape, "image");
  assert.equal(D.normalizeFx({ type: "pulse", shape: "image" }).shape, "glow");
  assert.equal(D.normalizeFx({ type: "pulse", shape: "star" }).shape, "star");
  const swapped = D.normalizeFx({ type: "pulse", min: 0.9, max: 0.2 });
  assert.deepEqual([swapped.min, swapped.max], [0.2, 0.9]);
});

test("a screen's settings are made safe; a scene without them isn't a screen", () => {
  assert.equal(D.normalizeScreen(undefined), null);
  assert.deepEqual(D.normalizeScreen({ kind: "poster", startMode: "teleport", start: 4 }), { kind: "living", home: "", calendar: "", start: "", startMode: "view", asked: false });
  assert.equal(D.normalizeScreen({ home: "pod" }).home, "pod");
  assert.equal(D.normalizeScreen({ home: "castle" }).home, "", "only the homes there are");
  assert.equal(D.normalizeScreen({ kind: "title" }).kind, "title");
});

test("an effect's picture is the tile's size, up to 2048 a side", () => {
  assert.deepEqual(D.fxSize(1920, 1080), { width: 1920, height: 1080 });
  assert.deepEqual(D.fxSize(4096, 2048), { width: 2048, height: 1024 });
  assert.deepEqual(D.fxSize(-300, 200), { width: 300, height: 200 }, "a flipped tile");
  assert.deepEqual(D.fxSize(0, 0), { width: 8, height: 8 });
});

/** The area inside an outline, by the shoelace formula. */
const area = (points) => Math.abs(points.reduce((sum, [x, y], i) => {
  const [nx, ny] = points[(i + 1) % points.length];
  return sum + x * ny - nx * y;
}, 0)) / 2;

test("the Moon's lit outline covers the fraction of the disc that's lit, on the right side", () => {
  const disc = Math.PI * 100 * 100;
  for (const f of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
    for (const waxing of [true, false]) {
      const outline = D.litOutline(f, waxing, 100, 96);
      assert.ok(Math.abs(area(outline) / disc - f) < 0.01, `fraction ${f}: ${area(outline) / disc}`);
      const meanX = outline.reduce((s, [x]) => s + x, 0) / outline.length;
      if (f > 0 && f < 1) assert.ok(waxing ? meanX > 0 : meanX < 0, `${f} ${waxing ? "waxing: lit on the right" : "waning: lit on the left"}`);
      assert.ok(outline.every(([x, y]) => Math.hypot(x, y) <= 100.001), "inside the disc");
    }
  }
});

test("the Moon on a date: new on the 8 April 2024 eclipse, full two weeks on", () => {
  const dark = D.moonOn({ year: 2024, month: 4, day: 8 }, "UTC");
  assert.ok(dark.fraction < 0.02, `new: ${dark.fraction}`);
  const full = D.moonOn({ year: 2024, month: 4, day: 23 }, "UTC");
  assert.ok(full.fraction > 0.97, `full: ${full.fraction}`);
  const growing = D.moonOn({ year: 2024, month: 4, day: 15 }, "UTC");
  assert.equal(growing.waxing, true);
  assert.equal(D.moonOn({ year: 2024, month: 4, day: 30 }, "UTC").waxing, false);
  assert.ok(D.sameMoon(full, { ...full }));
  assert.ok(!D.sameMoon(full, dark));
  assert.ok(!D.sameMoon(full, null));
  assert.deepEqual(D.moonOn({ year: "x" }, "UTC"), { fraction: 1, waxing: true, phase: "full" }, "no date: a full Moon, not a crash");
});

test("the Moon follows the screen's calendar, else the viewer's own, else the first", () => {
  const calendars = [{ id: "a", name: "Crew" }, { id: "b", name: "Orbit" }];
  assert.equal(D.pickCalendar(calendars, "b", "a").id, "b");
  assert.equal(D.pickCalendar(calendars, "Orbit", "a").id, "b", "by name too");
  assert.equal(D.pickCalendar(calendars, "", "b").id, "b");
  assert.equal(D.pickCalendar(calendars, "gone", null).id, "a", "a calendar that was deleted: the first");
  assert.equal(D.pickCalendar([], "b", "a"), null);
});

test("a stuttering sign stays between dark and full, repeats for the same seed, and does both", () => {
  let dark = 0, full = 0;
  for (let i = 0; i < 2400; i++) {
    const t = i / 40;
    const f = D.flicker(t, 1234, 1);
    assert.ok(f >= 0 && f <= 1, `flicker(${t}) = ${f}`);
    assert.equal(f, D.flicker(t, 1234, 1));
    if (f < 0.1) dark++;
    if (f > 0.85) full++;
  }
  assert.ok(dark > 10 && full > 10, `dark ${dark}, full ${full}`);
  assert.ok(dark + full < 1200, "mostly it just hums");
});

test("breathing and fading stay in range", () => {
  assert.equal(D.breathe(0, 0.2, 0.8, 4), 0.2);
  assert.ok(Math.abs(D.breathe(2, 0.2, 0.8, 4) - 0.8) < 1e-9);
  assert.equal(D.envelope(0), 0);
  assert.equal(D.envelope(0.5), 1);
  assert.equal(D.envelope(1), 0);
  assert.equal(D.envelope(7), 0);
  const a = D.seeded(5), b = D.seeded(5);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()], "the same seed, the same layout");
  assert.notEqual(D.seedOf("tileA"), D.seedOf("tileB"));
});

test("the Start button is a Monk's Active Tile Triggers 'go to scene' action", () => {
  assert.equal(D.startButton(D.normalizeScreen({})), null, "not linked: nothing to do");
  const view = MATT.buildActions(D.startButton({ start: "Scene.hub1", startMode: "view" }), {});
  assert.equal(view.length, 1);
  assert.equal(view[0].action, "scene");
  assert.equal(view[0].data.sceneid.id, "Scene.hub1");
  assert.equal(view[0].data.activate, false);
  assert.equal(view[0].data.for, "trigger", "only whoever clicked is taken there");
  assert.equal(MATT.buildActions(D.startButton({ start: "Scene.hub1", startMode: "everyone" }), {})[0].data.for, "everyone");
  assert.equal(MATT.buildActions(D.startButton({ start: "Scene.hub1", startMode: "activate" }), {})[0].data.activate, true);
  assert.equal(MATT.buildActions(D.startButton({ start: "Scene.hub1", startMode: "activate" }), {})[0].data.for, "everyone", "MATT only activates when the GM running it is among these");
});

/* ------------------------------------------ */
/*  The compendium                            */
/* ------------------------------------------ */

const sourceDir = path.join(root, "packs", "_source", "screens");
const sources = await Promise.all((await readdir(sourceDir)).filter((f) => f.endsWith(".json")).map(async (f) => JSON.parse(await readFile(path.join(sourceDir, f), "utf8"))));
const scenes = sources.filter((d) => d._key.startsWith("!scenes!"));
const exists = (file) => access(file).then(() => true, () => false);
const local = (src) => path.join(root, src.replace(`modules/${MOD}/`, ""));

test("the Screens pack is in the module, with a title screen and the ten living spaces, each as a hub and bare", async () => {
  const manifest = JSON.parse(await readFile(path.join(root, "module.json"), "utf8"));
  const pack = manifest.packs.find((p) => p.name === "screens");
  assert.equal(pack?.type, "Scene");
  assert.ok(manifest.packFolders[0].packs.includes("screens"));
  assert.equal(scenes.filter((s) => s.flags[MOD].screen.kind === "title").length, 1);
  assert.equal(scenes.filter((s) => s.flags[MOD].screen.kind === "living").length, 20);
  const folders = new Set(sources.filter((d) => d._key.startsWith("!folders!")).map((d) => d._id));
  for (const s of scenes) assert.ok(folders.has(s.folder), `${s.name} is in a folder of the pack`);
  const all = sources.flatMap((d) => [d._id, ...(d.tiles ?? []).map((t) => t._id)]);
  assert.equal(new Set(all).size, all.length, "no id used twice");
});

test("every screen opens as a hub page does, with its art in the module", async () => {
  for (const s of scenes) {
    assert.equal(s.tokenVision, false, s.name);
    assert.equal(s.fog.exploration, false, s.name);
    assert.equal(s.grid.type, 0, s.name);
    assert.equal(s.padding, 0, s.name);
    assert.ok(D.normalizeScreen(s.flags[MOD].screen), s.name);
    for (const src of [s.background.src, s.thumb]) assert.ok(await exists(local(src)), `${s.name}: ${src}`);
  }
});

test("every tile is an effect the module knows or a picture, inside its scene", async () => {
  for (const s of scenes) {
    assert.ok(s.tiles.length >= 5, `${s.name} moves`);
    assert.equal(s.tiles.filter((t) => t.flags[MOD].fx?.type === "moon").length, 1, `${s.name} has one Moon`);
    for (const t of s.tiles) {
      const where = `${s.name} / ${t._id}`;
      assert.equal(t._key, `!scenes.tiles!${s._id}.${t._id}`, where);
      assert.ok(t.x >= 0 && t.y >= 0 && t.x + t.width <= s.width + 60 && t.y + t.height <= s.height + 60, `${where} is on the picture`);
      assert.ok(t.width > 0 && t.height > 0, where);
      assert.ok(await exists(local(t.texture.src)), `${where}: ${t.texture.src}`);
      const raw = t.flags[MOD].fx;
      if (raw) {
        const fx = D.normalizeFx(raw);
        assert.ok(fx, `${where}: unknown effect ${raw.type}`);
        for (const key of Object.keys(raw)) assert.ok(key === "type" || key in D.FX_TYPES[raw.type].options, `${where}: ${raw.type} has no option "${key}"`);
        assert.ok(t.texture.src.endsWith("blank.webp"), `${where}: an effect tile's own picture is the transparent one`);
        if (fx.src) assert.ok(await exists(local(fx.src)), `${where}: ${fx.src}`);
      } else assert.ok(!t.texture.src.endsWith("blank.webp"), `${where}: a picture tile has a picture`);
    }
  }
});

test("the title screen has one Start button: a click tile that lights up, waiting to be linked", async () => {
  const title = scenes.find((s) => s.flags[MOD].screen.kind === "title");
  const starts = title.tiles.filter((t) => t.flags[MOD].start);
  assert.equal(starts.length, 1);
  const [start] = starts;
  assert.ok(start.flags[MOD].element, "hub/hover.js lights a tile that has an element and a hover image");
  assert.ok(await exists(local(start.flags[MOD].hover)));
  assert.deepEqual(start.flags[MATT_ID], { ...MATT.tileFlags([]) }, "the same flags Neon Hub writes for a button with nothing to do yet");
  assert.equal(Math.max(...title.tiles.map((t) => t.sort)), start.sort, "nothing is drawn over it");
  // A home hub's one such tile is its Leave button (see the home menu, below); a bare living space has none.
  for (const s of scenes.filter((x) => x !== title)) {
    assert.deepEqual(s.tiles.filter((t) => t.flags[MOD].start).map((t) => t.flags[MOD].element), s.flags[MOD].screen.home ? ["leave"] : [], s.name);
  }
});

test("every string the screens use is in the language file", async () => {
  const lang = JSON.parse(await readFile(path.join(root, "lang", "en.json"), "utf8"));
  const code = await readFile(path.join(root, "scripts", "screens", "screens.js"), "utf8");
  const keys = new Set([...code.matchAll(/"(NEONHUB\.[A-Za-z0-9.]+)"/g)].map((m) => m[1]));
  for (const mode of D.START_MODES) keys.add(`NEONHUB.Screens.Mode.${mode}`);
  for (const home of D.HOME_KEYS) keys.add(`NEONHUB.Screens.Home.${home}`);
  for (const k of ["Start", "StartHint", "Leave", "LeaveHint", "LeaveAll", "Linked", "Unlinked", "LeaveLinked", "LeaveUnlinked", "Mode.Label", "Mode.LeaveLabel"]) keys.add(`NEONHUB.Screens.${k}`);
  for (const key of keys) assert.equal(typeof key.split(".").reduce((o, p) => o?.[p], lang), "string", key);
});

/* ------------------------------------------ */
/*  Painting on tiles                         */
/* ------------------------------------------ */

function makeScene(screen = { kind: "living" }) {
  const scene = {
    id: "scene1", name: "Test", uuid: "Scene.scene1", flags: { [MOD]: { screen } }, tiles: [],
    getFlag(m, k) { return this.flags[m]?.[k]; },
    async setFlag(m, k, v) { (this.flags[m] ??= {})[k] = v; }
  };
  scene.tiles.find = Array.prototype.find.bind(scene.tiles);
  return scene;
}

function makeTile(scene, id, fx, extra = {}) {
  const own = { mine: true };
  const tile = {
    id, texture: own, own, refreshed: 0, visible: true, isPreview: false,
    mesh: { texture: own, destroyed: false, resize(...args) { this.fitted = args; } },
    _refreshMesh() { this.refreshed++; }
  };
  tile.document = {
    id, parent: scene, width: 400, height: 200, object: tile, flags: { [MOD]: { fx, ...extra } }, updates: [],
    getFlag(m, k) { return this.flags[m]?.[k]; },
    async update(change) {
      this.updates.push(change);
      for (const [k, v] of Object.entries(change)) {
        if (k.startsWith("flags.-=")) delete this.flags[k.slice(8)];
        else if (k === "flags") Object.assign(this.flags, v);
      }
    }
  };
  scene.tiles.push(tile.document);
  return tile;
}

function stage(scene, tiles) {
  renders.length = 0;
  const ticker = { elapsedMS: 100, fns: [], add(fn, ctx) { this.fns.push([fn, ctx]); }, remove(fn) { this.fns = this.fns.filter(([f]) => f !== fn); } };
  globalThis.canvas = { ready: true, scene, tiles: { placeables: tiles }, app: { ticker, renderer: { render: (root, o) => renders.push(o.renderTexture) } } };
  Screens.clear();
  return ticker;
}
const frame = (ticker) => ticker.fns.forEach(([fn, ctx]) => fn.call(ctx));

test("effects build for every type without a canvas to draw on", () => {
  for (const type of Object.keys(D.FX_TYPES)) {
    const effect = createEffect(D.normalizeFx({ type }), 320, 180, 7);
    assert.ok(effect, type);
    effect.update(0.1, 1);
    effect.destroy();
  }
  assert.equal(createEffect(null, 10, 10), null);
});

test("an effect tile shows the effect's picture; a plain tile is left alone", () => {
  const scene = makeScene();
  const rain = makeTile(scene, "rain", { type: "rain" });
  const plain = makeTile(scene, "plain", undefined);
  const ticker = stage(scene, [rain, plain]);
  Screens.scan();
  const entry = Screens.live.get("rain");
  assert.ok(entry, "the rain tile is live");
  assert.deepEqual([entry.texture.width, entry.texture.height], [400, 200]);
  assert.equal(rain.texture, entry.texture);
  assert.equal(rain.mesh.texture, entry.texture);
  assert.equal(rain.refreshed, 1, "the mesh is refitted to the tile");
  assert.deepEqual(rain.mesh.fitted, [400, 200, { fit: "fill", scaleX: 1, scaleY: 1 }], "to the tile's size, whatever the picture's");
  assert.equal(plain.mesh.texture, plain.own);
  assert.equal(Screens.live.size, 1);
  assert.equal(renders.length, 1, "painted once at the start");
  assert.equal(ticker.fns.length, 1, "and then by the ticker");
});

test("it repaints at the effect's own pace, and not while the tile is hidden", () => {
  const scene = makeScene();
  const haze = makeTile(scene, "haze", { type: "haze" }); // 15 a second
  const ticker = stage(scene, [haze]);
  Screens.scan();
  renders.length = 0;
  ticker.elapsedMS = 20;
  frame(ticker);
  frame(ticker);
  frame(ticker);
  assert.equal(renders.length, 0, "60 ms in: not due yet");
  frame(ticker);
  assert.equal(renders.length, 1, "80 ms: due");
  haze.visible = false;
  for (let i = 0; i < 10; i++) frame(ticker);
  assert.equal(renders.length, 1, "hidden from this user: not painted");
});

test("when Foundry redraws the tile from its own image, the effect's picture goes back on", () => {
  const scene = makeScene();
  const tile = makeTile(scene, "neon", { type: "neon" });
  stage(scene, [tile]);
  Screens.scan();
  const { texture } = Screens.live.get("neon");
  tile.mesh.texture = tile.own;
  Screens.keep(tile);
  assert.equal(tile.mesh.texture, texture);
  // A full redraw gives the tile a new mesh: attaching again reuses the running effect.
  tile.mesh = { texture: tile.own, destroyed: false };
  Screens.attach(tile);
  assert.equal(tile.mesh.texture, texture);
  assert.equal(Screens.live.size, 1);
});

test("leaving the scene stops everything", () => {
  const scene = makeScene();
  const tile = makeTile(scene, "stars", { type: "stars" });
  const ticker = stage(scene, [tile]);
  Screens.scan();
  const { texture } = Screens.live.get("stars");
  Screens.clear();
  assert.equal(Screens.live.size, 0);
  assert.equal(texture.destroyed, true);
  assert.equal(ticker.fns.length, 0);
  assert.equal(tile.mesh.texture, tile.own, "the tile has its own image back, not a destroyed picture");
  assert.equal(tile.texture, tile.own);
});

test("with animation switched off, the Moon still shows and the rain doesn't", () => {
  const scene = makeScene();
  const moon = makeTile(scene, "moon", { type: "moon" });
  const rain = makeTile(scene, "rain", { type: "rain" });
  const ticker = stage(scene, [moon, rain]);
  settings.set(`${MOD}.screenFx`, false);
  try {
    Screens.scan();
    assert.deepEqual([...Screens.live.keys()], ["moon"]);
    renders.length = 0;
    ticker.elapsedMS = 500;
    for (let i = 0; i < 5; i++) frame(ticker);
    assert.equal(renders.length, 0, "a still picture isn't repainted");
  } finally {
    settings.set(`${MOD}.screenFx`, true);
  }
});

test("the Moon turns when the calendar's date moves, by the calendar the screen names", () => {
  const cal = (id, name, day) => ({ id, name, year: 2024, month: 4, day, players: [] });
  settings.set(`${MOD}.calendars`, { list: [cal("a", "Crew", 8), cal("b", "Orbit", 23)] });
  const scene = makeScene({ kind: "title", calendar: "b" });
  const moon = makeTile(scene, "moon", { type: "moon" });
  const ticker = stage(scene, [moon]);
  try {
    Screens.scan();
    assert.ok(Screens.moon.fraction > 0.97, "the screen's calendar: full");
    assert.equal(Screens.calendar().id, "b");
    renders.length = 0;
    settings.set(`${MOD}.calendars`, { list: [cal("a", "Crew", 8), cal("b", "Orbit", 30)] });
    Screens.showMoon();
    assert.ok(Screens.moon.fraction < 0.75 && !Screens.moon.waxing, `a week on: waning (${Screens.moon.fraction})`);
    ticker.elapsedMS = 1;
    frame(ticker);
    assert.equal(renders.length, 1, "repainted for the new phase at once");
    scene.flags[MOD].screen.calendar = "";
    Screens.showMoon();
    assert.ok(Screens.moon.fraction < 0.02, "no calendar named: the first one, a new Moon");
  } finally {
    settings.set(`${MOD}.calendars`, { list: [] });
  }
});

test("linking Start writes the go-to-scene action on the Start tile, and unlinking clears it", async () => {
  const scene = makeScene({ kind: "title" });
  const start = makeTile(scene, "start", undefined, { start: true });
  start.document.flags[MATT_ID] = MATT.tileFlags([]);
  stage(scene, [start]);
  const saved = await Screens.configure(scene, { start: "Scene.hub1", startMode: "everyone", calendar: "a" });
  assert.deepEqual(saved, { kind: "title", home: "", calendar: "a", start: "Scene.hub1", startMode: "everyone", asked: true });
  assert.deepEqual(scene.flags[MOD].screen, saved);
  const matt = start.document.flags[MATT_ID];
  assert.equal(matt.active, true);
  assert.deepEqual(matt.trigger, ["click", "hoverin", "hoverout"]);
  const go = matt.actions.find((a) => a.action === "scene");
  assert.equal(go.data.sceneid.id, "Scene.hub1");
  assert.equal(go.data.for, "everyone");
  assert.ok(`flags.-=${MATT_ID}` in start.document.updates[0], "the old action list is removed first, not merged into");

  await Screens.configure(scene, { start: "" });
  assert.equal(start.document.flags[MATT_ID].active, false);
  assert.deepEqual(start.document.flags[MATT_ID].actions, []);
  assert.equal(scene.flags[MOD].screen.calendar, "a", "what wasn't changed is kept");
});

test("only a GM sets a screen up", async () => {
  const scene = makeScene({ kind: "title" });
  stage(scene, []);
  game.user.isGM = false;
  try {
    await assert.rejects(() => Screens.configure(scene, { start: "Scene.x" }));
  } finally {
    game.user.isGM = true;
  }
});

/* ------------------------------------------ */
/*  Going home                                */
/* ------------------------------------------ */

test("a home is its living screen: by name in either era, by where it is, else by its rent", async () => {
  const housing = [];
  for (const pack of ["lifestyle", "lifestyle-2070"]) {
    const dir = path.join(root, "packs", "_source", pack);
    for (const f of await readdir(dir)) {
      const d = JSON.parse(await readFile(path.join(dir, f), "utf8"));
      const ls = d.flags?.[MOD]?.lifestyle;
      if (ls?.category === "housing" && !d.name.startsWith("Template:")) housing.push({ name: d.name, ...ls });
    }
  }
  assert.ok(housing.length >= 23);
  const byName = Object.fromEntries(housing.map((h) => [h.name, D.homeKey(h)]));
  assert.deepEqual(
    ["Living on the Street", "Living in a Vehicle", "Vehicle with a Housing Upgrade", "Living in a Ship", "Cube Hotel", "Cargo Container", "Megabuilding Pod",
      "Studio Apartment", "Two Bedroom Apartment", "Two-Bedroom Apartment", "Corporate Conapt", "Upscale ConApt", "Luxury Penthouse",
      "North Oak Estate House", "North Oak Estate McMansion", "Corporate Beaverville McMansion"].map((n) => byName[n]),
    ["street", "vehicle", "vehicle", "ship", "cube", "pod", "pod", "studio", "twobed", "twobed", "conapt", "conapt", "penthouse", "estate", "estate", "estate"]
  );
  for (const key of Object.values(byName)) assert.ok(D.HOME_KEYS.includes(key));
  // Each as a household the GM renamed: found again from what it is, not what it's called.
  for (const h of housing.filter((x) => x.monthly > 0 || x.env)) {
    assert.equal(D.homeKey({ ...h, name: "The Crew's Place" }), byName[h.name], h.name);
  }
  assert.equal(D.homeKey({ name: "Loft over the Noodle Bar", monthly: 3200 }), "conapt");
  assert.equal(D.homeKey({ name: "Arcology Floor", monthly: 40000 }), "estate");
  assert.equal(D.homeKey({ name: "Company Flat", monthly: 0, sleeps: 3 }), "conapt", "a perk goes by how many it sleeps");
  assert.equal(D.homeKey(null), "");
});

test("the pack has one hub for each home, and the same room bare for a scene played there", () => {
  const living = scenes.filter((s) => s.flags[MOD].screen.kind === "living");
  const hubs = living.filter((s) => s.flags[MOD].screen.home);
  assert.deepEqual(hubs.map((s) => s.flags[MOD].screen.home).sort(), [...D.HOME_KEYS].sort(), "going home finds the hub, and only the hub");
  const bare = living.filter((s) => !s.flags[MOD].screen.home);
  assert.equal(bare.length, hubs.length);
  assert.notEqual(new Set(hubs.map((s) => s.folder)).size + new Set(bare.map((s) => s.folder)).size, 1);
  assert.ok(!hubs.some((h) => bare.some((b) => b.folder === h.folder)), "each kind in its own folder");
  const look = (t) => [t.x, t.y, t.width, t.height, t.texture.src, JSON.stringify(t.flags[MOD].fx ?? null)];
  for (const hub of hubs) {
    const room = bare.find((s) => s.name === hub.name.replace(/^Home: /, ""));
    assert.ok(room, `${hub.name} has its bare room`);
    assert.equal(room.background.src, hub.background.src);
    // The same effects, in the same places; no menu, no way out, nothing to click.
    assert.deepEqual(room.tiles.map(look), hub.tiles.filter((t) => t.flags[MOD].fx).map(look), room.name);
    assert.ok(room.tiles.length && room.tiles.every((t) => t.flags[MOD].fx && !t.flags[MOD].start && !t.flags[MOD].companion && !t.flags["monks-active-tiles"]), room.name);
  }
  assert.equal(scenes.find((s) => s.flags[MOD].screen.kind === "title").flags[MOD].screen.home, "");
});

test("going home opens the scene of the housing on the character's sheet", async () => {
  const viewed = [];
  const world = ["studio", "penthouse"].map((home) => ({ ...makeScene({ kind: "living", home }), id: home, name: `Home: ${home}`, view() { viewed.push(home); return this; } }));
  world.push({ ...makeScene({ kind: "title" }), id: "title", view() { viewed.push("title"); } });
  game.scenes = world;
  const homes = { rin: { name: "Studio Apartment", monthly: 1500 }, vex: { name: "Luxury Penthouse", monthly: 15000 }, mo: { name: "Megabuilding Pod", monthly: 1000 }, ash: null };
  Screens.homeFinder = (actor) => homes[actor.id];
  const warned = [];
  globalThis.ui = { notifications: { warn: (m) => warned.push(m), info: () => {} } };
  globalThis.canvas = { tokens: { controlled: [] } };
  try {
    game.user.character = { id: "rin", name: "Rin" };
    await Screens.goHome();
    await Screens.goHome({ id: "vex", name: "Vex" });
    assert.deepEqual(viewed, ["studio", "penthouse"], "each to their own");
    assert.deepEqual(Screens.homeOf({ id: "vex" }).key, "penthouse");

    await Screens.goHome({ id: "ash", name: "Ash" });
    assert.deepEqual(warned, ["NEONHUB.Screens.NoHome"], "nowhere to go");

    // A home this world has no scene for: a player is told which to ask for; a GM is offered it.
    const imported = [];
    game.packs = { get: () => ({ getIndex: async () => [{ _id: "p1", name: "Home: Megabuilding Pod", flags: { [MOD]: { screen: { home: "pod" } } } }] }) };
    game.scenes.importFromCompendium = async (pack, id) => { imported.push(id); return { view() { viewed.push("imported"); return this; } }; };
    game.user.isGM = false;
    await Screens.goHome({ id: "mo", name: "Mo" });
    assert.deepEqual([warned.at(-1), imported], ["NEONHUB.Screens.HomeMissing", []]);
    game.user.isGM = true;
    globalThis.foundry.applications = { api: { DialogV2: { confirm: async () => true } } };
    await Screens.goHome({ id: "mo", name: "Mo" });
    assert.deepEqual([imported, viewed.at(-1)], [["p1"], "imported"]);

    game.user.character = null;
    await Screens.goHome();
    assert.equal(warned.at(-1), "NEONHUB.Screens.NoCharacter");
    canvas.tokens.controlled = [{ actor: { id: "rin", name: "Rin" } }];
    await Screens.goHome();
    assert.equal(viewed.at(-1), "studio", "a GM's selected token");
  } finally {
    game.user.isGM = true;
    game.user.character = null;
    Screens.homeFinder = null;
  }
});

/* ------------------------------------------ */
/*  The home menu                             */
/* ------------------------------------------ */

const { COMPANION_WINDOWS } = await import("../scripts/constants.js");
const HOME_ID = "cpr-neon-at-home";
const livingScenes = scenes.filter((s) => s.flags[MOD].screen.kind === "living" && s.flags[MOD].screen.home);
const stripIds = (flags) => ({ ...flags, actions: flags.actions.map(({ id, ...rest }) => rest) });

test("every living screen has a button for each Neon At Home window, and a way out", async () => {
  const windows = Object.keys(COMPANION_WINDOWS).filter((k) => k.startsWith(`${HOME_ID}/`) && k !== `${HOME_ID}/home`);
  const netOnly = [`${HOME_ID}/deck`, `${HOME_ID}/deepDive`];
  assert.equal(windows.length, 11);
  for (const scene of livingScenes) {
    const menu = scene.tiles.filter((t) => t.flags[MOD].companion);
    assert.deepEqual(menu.map((t) => t.flags[MOD].companion).sort(), [...windows].sort(), scene.name);
    const boxes = [];
    for (const t of menu) {
      const own = t.flags[MOD];
      assert.equal(own.needs, HOME_ID);
      assert.equal(own.role, netOnly.includes(own.companion) ? "Netrunner" : undefined, `${scene.name}: ${own.companion}`);
      assert.equal(own.element, own.companion.split("/")[1], "lights up under the pointer, as a hub button does");
      for (const src of [t.texture.src, own.hover]) assert.ok(await exists(local(src)), src);
      // What the hub editor would write for a "Neon module window" button, for the player who clicked.
      const wanted = MATT.tileFlags(MATT.buildActions({ action: { type: "companion", window: own.companion } }, {}));
      assert.deepEqual(stripIds(t.flags[MATT_ID]), stripIds(wanted), `${scene.name}: ${own.companion}`);
      assert.equal(new Set(t.flags[MATT_ID].actions.map((a) => a.id)).size, 4);
      boxes.push(t);
    }
    const leave = scene.tiles.filter((t) => t.flags[MOD].start);
    assert.equal(leave.length, 1, `${scene.name}: one Leave`);
    assert.deepEqual(leave[0].flags[MATT_ID], MATT.tileFlags([]), "waiting to be linked");
    assert.ok(await exists(local(leave[0].flags[MOD].hover)));
    boxes.push(leave[0]);
    // On top of the painting's effects, and no two on the same spot.
    const top = Math.max(...scene.tiles.filter((t) => t.flags[MOD].fx).map((t) => t.sort));
    for (const [i, a] of boxes.entries()) {
      assert.ok(a.sort > top);
      for (const b of boxes.slice(i + 1)) {
        assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${scene.name}: buttons overlap`);
      }
    }
    // The Netrunner's two sit in a row of their own, so everyone else's menu has no holes in it.
    const net = menu.filter((t) => t.flags[MOD].role);
    const rest = [...menu.filter((t) => !t.flags[MOD].role), leave[0]];
    assert.ok(Math.max(...net.map((t) => t.y + t.height)) <= Math.min(...rest.map((t) => t.y)));
    for (const row of [net, ...[...new Set(rest.map((t) => t.y))].map((y) => rest.filter((t) => t.y === y))]) {
      const left = Math.min(...row.map((t) => t.x));
      const right = Math.max(...row.map((t) => t.x + t.width));
      assert.equal(left, scene.width - right, `${scene.name}: a row is centred`);
    }
  }
  assert.equal(scenes.find((s) => s.flags[MOD].screen.kind === "title").tiles.filter((t) => t.flags[MOD].companion).length, 0);
});

test("a button for one Role shows for the GM and for a player whose character has it", () => {
  assert.ok(D.roleAllows("", [], false) && D.roleAllows(undefined, [], false), "a button for everyone");
  assert.ok(D.roleAllows("Netrunner", [], true), "the GM sees every button");
  assert.ok(D.roleAllows("Netrunner", ["Solo", "Netrunner"], false));
  assert.ok(D.roleAllows("netrunner", ["Netrunner"], false));
  assert.ok(!D.roleAllows("Netrunner", ["Solo"], false));
  assert.ok(!D.roleAllows("Netrunner", [], false), "no character, no Role");

  const button = (role, hidden = false) => ({ visible: true, mesh: { visible: true }, document: { hidden, getFlag: (m, k) => (k === "role" ? role : undefined) } });
  const [deck, loadout] = [button("Netrunner"), button(undefined)];
  const roles = { rin: ["Solo"], lattice: ["Netrunner", "Tech"] };
  Screens.roleFinder = (actor) => roles[actor.id];
  globalThis.canvas = { tiles: { placeables: [deck, loadout] } };
  try {
    game.user.isGM = false;
    game.user.character = { id: "rin" };
    assert.equal(Screens.gate(deck), false);
    assert.deepEqual([deck.visible, deck.mesh.visible, Screens.gate(loadout), loadout.mesh.visible], [false, false, true, true]);
    assert.equal(Screens.allows("Netrunner"), false, "and a click where it would be opens nothing");

    // They take the Role (or the GM gives them another character): the button comes back.
    game.user.character = { id: "lattice" };
    Screens.regate();
    assert.deepEqual([deck.visible, deck.mesh.visible, Screens.allows("Netrunner")], [true, true, true]);
    game.user.character = null;
    Screens.regate();
    assert.equal(deck.mesh.visible, false, "a player with no character");

    game.user.isGM = true;
    Screens.regate();
    assert.equal(deck.mesh.visible, true, "the GM");
    // A button the GM hid stays hidden from a Netrunner.
    game.user.isGM = false;
    game.user.character = { id: "lattice" };
    const hiddenDeck = button("Netrunner", true);
    canvas.tiles.placeables = [hiddenDeck];
    Screens.regate();
    assert.equal(hiddenDeck.mesh.visible, false);
  } finally {
    game.user.isGM = true;
    game.user.character = null;
    Screens.roleFinder = null;
  }
});

function menuScene(id, screen = { kind: "living" }) {
  const scene = makeScene(screen);
  scene.id = id;
  scene.uuid = `Scene.${id}`;
  scene.updates = [];
  scene.updateEmbeddedDocuments = async (type, updates) => {
    scene.updates.push(updates);
    for (const u of updates) {
      const t = scene.tiles.find((x) => x.id === u._id);
      t.hidden = u.hidden;
      if (`flags.${MOD}.hiddenFor` in u) t.flags[MOD].hiddenFor = u[`flags.${MOD}.hiddenFor`];
      if (`flags.${MOD}.-=hiddenFor` in u) delete t.flags[MOD].hiddenFor;
    }
  };
  const add = (tid, own, hidden = false) => scene.tiles.push({ id: tid, hidden, flags: { [MOD]: own }, getFlag(m, k) { return this.flags[m]?.[k]; }, async update() {} });
  add("deck", { needs: HOME_ID, companion: `${HOME_ID}/deck` });
  add("bay", { needs: HOME_ID, companion: `${HOME_ID}/bay` }, true);
  add("leave", { start: true });
  add("rain", { fx: { type: "rain" } });
  return scene;
}

test("without Neon At Home its buttons are hidden, and come back with it; one the GM hid stays hidden", async () => {
  const scene = menuScene("pod");
  const modules = game.modules;
  game.user.id = "gm";
  game.users = { activeGM: { id: "gm" } };
  try {
    game.modules = { get: (id) => (id === HOME_ID ? { active: false } : { active: true }) };
    assert.equal(await Screens.syncMenu(scene), 1);
    assert.deepEqual(scene.tiles.map((t) => [t.id, t.hidden]), [["deck", true], ["bay", true], ["leave", false], ["rain", false]]);
    assert.equal(scene.tiles[0].flags[MOD].hiddenFor, HOME_ID);
    assert.equal(scene.tiles[1].flags[MOD].hiddenFor, undefined, "already hidden by the GM: not ours");
    assert.equal(await Screens.syncMenu(scene), 0, "once");

    game.modules = { get: () => ({ active: true }) };
    assert.equal(await Screens.syncMenu(scene), 1);
    assert.deepEqual(scene.tiles.map((t) => [t.id, t.hidden]), [["deck", false], ["bay", true], ["leave", false], ["rain", false]]);
    assert.equal(scene.tiles[0].flags[MOD].hiddenFor, undefined);

    game.user.isGM = false;
    game.modules = { get: () => ({ active: false }) };
    assert.equal(await Screens.syncMenu(scene), 0, "players change nothing");
  } finally {
    game.user.isGM = true;
    game.modules = modules;
  }
});

test("one answer links Leave on every living screen, each keeping its own home", async () => {
  const [pod, studio] = [menuScene("pod", { kind: "living", home: "pod" }), menuScene("studio", { kind: "living", home: "studio", calendar: "c2" })];
  const title = menuScene("title", { kind: "title" });
  const hub = { id: "hub", uuid: "Scene.hub", name: "The Hub", flags: {}, tiles: [], getFlag: () => undefined };
  const world = [pod, studio, title, hub];
  game.scenes = world;
  const asked = [];
  globalThis.foundry.applications = { api: { DialogV2: { prompt: async (config) => {
    asked.push(config.content);
    return { start: "Scene.hub", startMode: "view", home: "pod", calendar: "", all: /name="all"/.test(config.content) };
  } } } };
  globalThis.fromUuid = async (uuid) => world.find((s) => s.uuid === uuid) ?? null;
  globalThis.ui = { notifications: { info: () => {}, warn: () => {} } };
  await Screens.setup(pod);
  assert.match(asked[0], /NEONHUB\.Screens\.Leave/);
  assert.match(asked[0], /name="all"/, "there's another living screen to link");
  assert.deepEqual([pod, studio].map((s) => [s.flags[MOD].screen.start, s.flags[MOD].screen.home, s.flags[MOD].screen.calendar, s.flags[MOD].screen.asked]),
    [["Scene.hub", "pod", "", true], ["Scene.hub", "studio", "c2", true]]);
  assert.equal(title.flags[MOD].screen.start, undefined, "the title screen's Start is its own");
  assert.deepEqual(Screens.livingScreens().map((s) => s.id), ["pod", "studio"]);
});
