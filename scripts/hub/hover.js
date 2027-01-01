import { MODULE_ID, MATT_ID, TILE_FLAG, HOVER_FLAG } from "../constants.js";
import { Compat, Notify } from "../compat.js";

/**
 * Lights hub buttons up under the pointer.
 *
 * Monk's Active Tile Triggers gives button tiles the hand cursor (their hover triggers only
 * land on a stop, so hovering never runs the click actions). The lit image itself is swapped
 * in here, on each user's own screen: MATT only runs hover actions for the GM while a GM is
 * connected, and a swap of the tile's texture changes nothing in the scene, so no one else
 * sees another player's hover.
 *
 * MATT only answers the pointer while the token layer is active. A hub is a page to click through, so on any
 * other layer (a player who left Measured Templates selected) the hand and the click are seen to here too.
 */
export const HubHover = {
  /** { tile, mesh, original, hand } for the button under the pointer. */
  current: null,
  /** Where the pointer last went down on the page, to tell a click from the end of a drag. */
  pressed: null,
  /** Lit images of the buttons on the viewed scene: tile id -> texture. */
  lit: new Map(),

  init() {
    // Same pointer source as MATT's own hover triggers.
    document.body.addEventListener("pointermove", () => this.move());
    document.body.addEventListener("pointerdown", (event) => {
      this.pressed = { x: event.clientX, y: event.clientY };
    });
    document.body.addEventListener("click", (event) => this.clicked(event));
    Hooks.on("canvasReady", () => {
      this.prepare();
    });
    Hooks.on("canvasTearDown", () => this.reset());
    Hooks.on("createTile", (doc) => this.changed(doc));
    Hooks.on("updateTile", (doc) => this.changed(doc));
    Hooks.on("deleteTile", (doc) => this.changed(doc));
    Hooks.on("canvasPan", () => this.leave());
  },

  /** Load the lit images of the scene's buttons and listen to the pointer. */
  async prepare() {
    this.reset();
    const scene = canvas.scene;
    for (const doc of scene?.tiles ?? []) await this.load(doc, scene);
  },

  async load(doc, scene = canvas.scene) {
    const src = doc.getFlag(MODULE_ID, HOVER_FLAG);
    if (!src || !doc.getFlag(MODULE_ID, TILE_FLAG)) return this.lit.delete(doc.id);
    try {
      const texture = await Compat.loadTexture(src);
      if (texture && canvas.scene === scene) this.lit.set(doc.id, texture);
    } catch (err) {
      console.warn(`${MODULE_ID} | Couldn't load the lit image ${src}:`, err);
    }
  },

  /** A tile was added, rebuilt or removed: drop its hover and reload its lit image. */
  changed(doc) {
    if (doc.parent !== canvas.scene) return;
    if (this.current?.tile.document === doc) this.leave();
    this.lit.delete(doc.id);
    if (doc.parent.tiles.has(doc.id)) this.load(doc);
  },

  reset() {
    this.leave();
    this.lit.clear();
  },

  /** A GM on the Tiles layer is arranging the buttons, not pressing them. */
  get editing() {
    return game.user.isGM && !!canvas.tiles?.active;
  },

  move() {
    if (!this.lit.size || !canvas?.ready) return;
    if (this.editing) return this.leave();
    const pointer = canvas.app?.renderer?.events?.pointer;
    if (!pointer) return;
    const tile = this.tileAt(pointer.getLocalPosition(canvas.stage));
    if (tile === this.current?.tile && tile?.mesh === this.current?.mesh) return;
    this.leave();
    if (tile) this.enter(tile);
  },

  /**
   * A button was clicked. MATT runs it from the token layer; on any other layer it's run here.
   * With no GM on, in a world whose Active Tile Triggers setting keeps players from running tiles themselves,
   * nothing would happen at all, so say why.
   * @returns {boolean} whether the click was dealt with here
   */
  clicked(event) {
    if (event?.target?.id !== "board" || !canvas?.ready || this.editing) return false;
    const pointer = canvas.app?.renderer?.events?.pointer;
    if (!pointer) return false;
    const ids = Array.from(canvas.scene?.tiles ?? []).filter((t) => t.getFlag(MODULE_ID, TILE_FLAG) && t.flags?.[MATT_ID]?.actions?.length).map((t) => t.id);
    const point = pointer.getLocalPosition(canvas.stage);
    const tile = this.tileAt(point, ids);
    if (!tile) return false;
    if (this.stuck) {
      Notify.warn(game.i18n.localize("NEONHUB.Error.NoGM"));
      return true;
    }
    return !canvas.tokens?.active && this.press(tile, point, event);
  },

  /** Whether nobody can run a player's click: no GM on, and MATT's setting keeps players from doing it. */
  get stuck() {
    if (game.user.isGM || Compat.activeGM) return false;
    try {
      return !game.settings.get(MATT_ID, "allow-player");
    } catch {
      return false;
    }
  },

  /** Run a button the way MATT's own click does, with MATT's checks (paused, GM only, switched off). */
  press(tile, point, event) {
    // The end of a drag (a template being drawn), a double click's second half, or something lying on the button.
    const from = this.pressed;
    if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 5) return false;
    if (event.detail > 1 || canvas.activeLayer?.hover) return false;
    const hit = tile.document.checkClick?.(point, "click", event);
    if (!hit) return false;
    hit.tile.trigger(hit.args);
    return true;
  },

  /** The topmost visible button (one with a lit image, unless told which) under a point. */
  tileAt({ x, y }, ids = this.lit.keys()) {
    let best = null;
    for (const id of ids) {
      const tile = canvas.tiles?.get(id);
      if (!tile?.mesh || (tile.document.hidden && !game.user.isGM)) continue;
      const { x: tx, y: ty, width, height } = tile.document;
      const left = Math.min(tx, tx + width), top = Math.min(ty, ty + height);
      if (x < left || x > left + Math.abs(width) || y < top || y > top + Math.abs(height)) continue;
      if (!best || tile.document.sort > best.document.sort) best = tile;
    }
    return best;
  },

  enter(tile) {
    const texture = this.lit.get(tile.id);
    if (!texture) return;
    this.current = { tile, mesh: tile.mesh, original: tile.texture ?? tile.mesh.texture, hand: !canvas.tokens?.active };
    if (this.current.hand) this.cursor("pointer");
    this.show(tile, texture);
  },

  leave() {
    const hovered = this.current;
    this.current = null;
    if (hovered?.hand) this.cursor("");
    if (hovered && !hovered.mesh.destroyed && hovered.tile.mesh === hovered.mesh) this.show(hovered.tile, hovered.original);
  },

  /** The canvas's cursor, set where MATT sets it. */
  cursor(style) {
    const board = canvas.app?.view;
    if (board?.style) board.style.cursor = style;
  },

  /**
   * Put a texture on a tile the way MATT's own image actions do: the tile keeps its texture
   * and redraws its mesh from it, so both must change, then the mesh is fitted to the tile.
   */
  show(tile, texture) {
    tile.texture = texture;
    tile.mesh.texture = texture;
    tile._refreshMesh?.();
  },

  /** For troubleshooting from the console. */
  status() {
    return {
      scene: canvas.scene?.name,
      tokenLayer: !!canvas.tokens?.active,
      editing: this.editing,
      lit: [...this.lit.keys()].map((id) => canvas.tiles?.get(id)?.document?.getFlag(MODULE_ID, HOVER_FLAG)),
      hovered: this.current?.tile.id ?? null
    };
  }
};
