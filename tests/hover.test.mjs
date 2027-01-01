import { test } from "node:test";
import assert from "node:assert/strict";

globalThis.foundry = { utils: { getProperty: (o, k) => k.split(".").reduce((x, p) => x?.[p], o) } };
globalThis.game = { user: { isGM: false } };
const { HubHover } = await import("../scripts/hub/hover.js");

const normal = { name: "normal" }, lit = { name: "lit" };
function makeTile(id, x, y, { hidden = false, sort = 0 } = {}) {
  const tile = {
    id, texture: normal, refreshed: 0,
    mesh: { texture: normal, destroyed: false },
    document: { x, y, width: 100, height: 50, hidden, sort, getFlag: () => "lit.webp" },
    _refreshMesh() { this.refreshed++; }
  };
  return tile;
}
function stage(tiles, pos) {
  globalThis.canvas = {
    ready: true,
    tokens: { active: true },
    tiles: { get: (id) => tiles.find((t) => t.id === id) },
    stage: {},
    app: { renderer: { events: { pointer: { getLocalPosition: () => pos } } } }
  };
  HubHover.current = null;
  HubHover.lit = new Map(tiles.map((t) => [t.id, lit]));
}

test("hovering a button shows its lit image on the tile and its mesh, and leaving restores it", () => {
  const a = makeTile("a", 0, 0);
  stage([a], { x: 50, y: 25 });
  HubHover.move();
  assert.equal(a.texture, lit);
  assert.equal(a.mesh.texture, lit);
  assert.equal(a.refreshed, 1, "the mesh is refitted to the tile");
  canvas.app.renderer.events.pointer.getLocalPosition = () => ({ x: 500, y: 500 });
  HubHover.move();
  assert.equal(a.texture, normal);
  assert.equal(a.mesh.texture, normal);
  assert.equal(HubHover.current, null);
});

test("only the topmost button lights up, and hidden ones never do for players", () => {
  const low = makeTile("low", 0, 0, { sort: 1 }), high = makeTile("high", 0, 0, { sort: 2, hidden: true });
  stage([low, high], { x: 10, y: 10 });
  HubHover.move();
  assert.equal(high.mesh.texture, normal);
  assert.equal(low.mesh.texture, lit);
  HubHover.leave();
  game.user.isGM = true;
  HubHover.move();
  assert.equal(high.mesh.texture, lit);
  game.user.isGM = false;
  HubHover.leave();
});

test("buttons light up on any layer, with the hand MATT only gives on the token layer", () => {
  const a = makeTile("a", 0, 0);
  stage([a], { x: 50, y: 25 });
  canvas.tokens.active = false;
  canvas.app.view = { style: { cursor: "" } };
  HubHover.move();
  assert.equal(a.mesh.texture, lit);
  assert.equal(canvas.app.view.style.cursor, "pointer");
  HubHover.leave();
  assert.equal(a.mesh.texture, normal);
  assert.equal(canvas.app.view.style.cursor, "");
});

test("a GM on the Tiles layer sees buttons as they are", () => {
  const a = makeTile("a", 0, 0);
  stage([a], { x: 50, y: 25 });
  HubHover.move();
  canvas.tokens.active = false;
  canvas.tiles.active = true;
  game.user.isGM = true;
  HubHover.move();
  assert.equal(a.mesh.texture, normal);
  game.user.isGM = false;
});

/** A button on a viewed scene that isn't the active one, recording what MATT is asked to run. */
function clickable() {
  const a = makeTile("a", 0, 0), runs = [];
  Object.assign(a.document, {
    id: "a",
    flags: { "monks-active-tiles": { actions: [{}] } },
    checkClick: (pt, method, event) => ({ tile: a.document, args: { method, pt, options: { event } } }),
    trigger: (args) => runs.push(args.method)
  });
  stage([a], { x: 50, y: 25 });
  canvas.scene = { active: false, tiles: [a.document] };
  game.users = { activeGM: { id: "gm" } };
  HubHover.pressed = { x: 10, y: 10 };
  return { a, runs, click: { target: { id: "board" }, clientX: 10, clientY: 10, detail: 1 } };
}

test("a click runs the button once whatever the layer, for players and the GM", () => {
  const { runs, click } = clickable();
  assert.equal(HubHover.clicked(click), false, "MATT runs it on the token layer");
  assert.deepEqual(runs, []);
  canvas.tokens.active = false;
  assert.equal(HubHover.clicked(click), true);
  game.user.isGM = true;
  assert.equal(HubHover.clicked(click), true);
  assert.deepEqual(runs, ["click", "click"]);
  canvas.tiles.active = true;
  assert.equal(HubHover.clicked(click), false, "a GM arranging tiles");
  game.user.isGM = false;
  assert.equal(runs.length, 2);
});

test("drags, second clicks, things lying on the button and MATT's refusals don't run it", () => {
  const { a, runs, click } = clickable();
  canvas.tokens.active = false;
  assert.equal(HubHover.clicked({ ...click, clientX: 60 }), false, "a template dragged out");
  assert.equal(HubHover.clicked({ ...click, detail: 2 }), false, "a double click");
  canvas.activeLayer = { hover: {} };
  assert.equal(HubHover.clicked(click), false, "a template's own handle");
  canvas.activeLayer = { hover: null };
  a.document.checkClick = () => null;
  assert.equal(HubHover.clicked(click), false, "MATT says no");
  assert.deepEqual(runs, []);
});
