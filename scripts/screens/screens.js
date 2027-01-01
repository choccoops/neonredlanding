import { MODULE_ID, MATT_ID, HUB_FLAG } from "../constants.js";
import { Compat, Notify } from "../compat.js";
import { MATT } from "../matt.js";
import { CalendarStore } from "../calendar/cal-store.js";
import { FX_FLAG, FX_TYPES, HOME_KEYS, SCREEN_FLAG, START_FLAG, START_MODES, fxSize, homeKey, moonOn, normalizeFx, normalizeScreen, pickCalendar, roleAllows, sameMoon, seedOf, startButton } from "./screen-data.js";
import { createEffect } from "./screen-fx.js";

/** Tile flag: the module a menu button's window belongs to. */
const NEEDS_FLAG = "needs";
/** Tile flag: the Role a menu button is for (the Cyberdeck and Deep Dive are a Netrunner's). */
export const ROLE_FLAG = "role";
/** Tile flag: this button was hidden because that module isn't active (not by the GM's own hand). */
const HIDDEN_FOR_FLAG = "hiddenFor";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));

/** Effects that still make a picture worth showing when motion is switched off. */
const STILL = new Set(["moon", "pulse", "stars", "haze"]);
const FX_SETTING = "screenFx";

/**
 * Animated screens: title screens and living-space backgrounds from the Screens compendium, or any scene
 * a GM adds effect tiles to.
 *
 * An effect tile (flags.cpr-neon-hub.fx) is painted live on each client: the effect is drawn into a
 * texture of the tile's size a few times a second, and that texture is shown on the tile in place of its
 * own (transparent) image. Nothing is written to the scene while it plays, so it costs no traffic, and a
 * tile keeps everything a tile has: position, size, sort order, opacity, hidden.
 */
export const Screens = {
  /** tile id -> { tile, fx, effect, texture, wait } for the effect tiles on the viewed scene. */
  live: new Map(),
  /** Seconds the effects have been running on this scene. */
  clock: 0,
  ticking: false,
  /** The Moon being shown. */
  moon: null,

  register() {
    game.settings.register(MODULE_ID, FX_SETTING, {
      name: "NEONHUB.Screens.Setting.Name",
      hint: "NEONHUB.Screens.Setting.Hint",
      scope: "client",
      config: true,
      type: Boolean,
      default: true,
      onChange: () => this.scan()
    });
  },

  init() {
    Hooks.on("canvasReady", () => {
      this.scan();
      this.syncMenu().catch((err) => console.warn(`${MODULE_ID} | screen menu`, err));
      this.offerSetup();
    });
    Hooks.on("canvasTearDown", () => this.clear());
    Hooks.on("drawTile", (tile) => {
      this.attach(tile);
      this.gate(tile);
    });
    Hooks.on("refreshTile", (tile) => {
      this.keep(tile);
      this.gate(tile);
    });
    // A Role gained or lost, on the sheet or by its active Role: the buttons that are for it follow.
    for (const hook of ["createItem", "deleteItem", "updateItem"]) {
      Hooks.on(hook, (item) => {
        if (item.type === "role" && item.parent && item.parent === game.user.character) this.regate();
      });
    }
    Hooks.on("updateActor", (actor, changes) => {
      if (actor === game.user.character && foundry.utils.hasProperty(changes, "system.roleInfo")) this.regate();
    });
    Hooks.on("destroyTile", (tile) => {
      if (this.live.get(tile.id)?.tile === tile) this.detach(tile.id);
    });
    Hooks.on("updateTile", (doc, changes) => {
      if (doc.parent !== canvas.scene) return;
      const fxChanged = foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`) || "width" in changes || "height" in changes;
      if (!fxChanged) return;
      this.detach(doc.id);
      if (doc.object?.mesh) this.attach(doc.object);
    });
    Hooks.on("updateScene", (scene, changes) => {
      if (scene === canvas.scene && foundry.utils.hasProperty(changes, `flags.${MODULE_ID}.${SCREEN_FLAG}`)) this.showMoon();
    });
    Hooks.on(`${MODULE_ID}.calendarChanged`, () => this.showMoon());
    Hooks.on("updateUser", (user, changes) => {
      if (user === game.user && "character" in changes) {
        this.showMoon();
        this.regate();
      }
    });
  },

  /** Whether effects move on this client. */
  get animated() {
    try {
      return game.settings.get(MODULE_ID, FX_SETTING) !== false;
    } catch {
      return true;
    }
  },

  /** A scene's screen settings, or null when it isn't one. */
  screenOf(scene) {
    return normalizeScreen(scene?.getFlag(MODULE_ID, SCREEN_FLAG));
  },

  fxOf(doc) {
    return normalizeFx(doc?.getFlag(MODULE_ID, FX_FLAG));
  },

  /* ---------------------------------------- */
  /*  Painting                                */
  /* ---------------------------------------- */

  /** Start every effect tile on the viewed scene afresh. */
  scan() {
    this.clear();
    if (!canvas?.ready) return;
    for (const tile of canvas.tiles?.placeables ?? []) this.attach(tile);
  },

  /** Give an effect tile its effect. Safe to call again for a tile that already has one. */
  attach(tile) {
    if (!tile?.document || tile.isPreview || tile.document.parent !== canvas.scene) return;
    const fx = this.fxOf(tile.document);
    if (!fx) return;
    if (!tile.mesh) return; // its placeholder image didn't load: nothing to paint on
    const known = this.live.get(tile.id);
    if (known) {
      // Redrawn by Foundry: the same effect goes on the new mesh.
      known.tile = tile;
      if (tile.texture && tile.texture !== known.texture) known.original = tile.texture;
      return this.show(known);
    }
    if (!this.animated && !STILL.has(fx.type)) return;
    const { width, height } = fxSize(tile.document.width, tile.document.height);
    let effect;
    try {
      effect = createEffect(fx, width, height, seedOf(tile.id));
    } catch (err) {
      console.warn(`${MODULE_ID} | Couldn't start the ${fx.type} effect:`, err);
      return;
    }
    if (!effect) return;
    const entry = { tile, fx, effect, texture: PIXI.RenderTexture.create({ width, height, resolution: 1 }), original: tile.texture, wait: 0 };
    this.live.set(tile.id, entry);
    if (fx.type === "moon") effect.setPhase(this.moon ??= this.moonNow());
    this.paint(entry, 0);
    this.show(entry);
    this.run();
  },

  /** Foundry repainted the tile from its own image: put the effect's picture back. */
  keep(tile) {
    const entry = this.live.get(tile.id);
    if (entry && entry.tile === tile && tile.mesh && tile.mesh.texture !== entry.texture) this.show(entry);
  },

  /** Show an effect's picture on its tile. */
  show(entry) {
    this.put(entry.tile, entry.texture);
  },

  /**
   * Put a texture on a tile the way hub buttons light up (see hub/hover.js): on the tile and on its mesh,
   * then the mesh is refitted. The effect's picture isn't the size of the tile's own (tiny, transparent)
   * image, so the fit is asked for by every name Foundry has had for it.
   */
  put(tile, texture) {
    if (!tile.mesh || tile.mesh.destroyed) return;
    tile.texture = texture;
    tile.mesh.texture = texture;
    tile._refreshMesh?.();
    tile._refreshSize?.();
    const { width, height, texture: t } = tile.document;
    tile.mesh.resize?.(width, height, { fit: t?.fit ?? "fill", scaleX: t?.scaleX ?? 1, scaleY: t?.scaleY ?? 1 });
  },

  paint(entry, dt) {
    entry.effect.update(dt, this.clock);
    entry.effect.dirty = false;
    canvas.app.renderer.render(entry.effect.root, { renderTexture: entry.texture, clear: true });
  },

  detach(id) {
    const entry = this.live.get(id);
    if (!entry) return;
    this.live.delete(id);
    try {
      // The tile outlives its effect (its flag was removed, or motion was switched off): give it its own
      // image back before the effect's picture is destroyed under it.
      const { tile, texture, original } = entry;
      if (tile.mesh && !tile.mesh.destroyed && tile.mesh.texture === texture) {
        this.put(tile, original && original.baseTexture !== null ? original : PIXI.Texture.EMPTY);
      }
    } catch { /* the tile is going too */ }
    try {
      entry.effect.destroy();
      entry.texture.destroy(true);
    } catch { /* torn down with the canvas */ }
    if (!this.live.size) this.rest();
  },

  clear() {
    for (const id of [...this.live.keys()]) this.detach(id);
    this.clock = 0;
    this.moon = null;
    this.rest();
  },

  run() {
    if (this.ticking || !canvas.app?.ticker) return;
    this.ticking = true;
    canvas.app.ticker.add(this.tick, this);
  },

  rest() {
    if (!this.ticking) return;
    this.ticking = false;
    canvas.app?.ticker?.remove(this.tick, this);
  },

  /** Once a frame: repaint the effects that are due. */
  tick() {
    const dt = Math.min(0.25, (canvas.app.ticker.elapsedMS || 16) / 1000);
    this.clock += dt;
    const moving = this.animated;
    for (const entry of this.live.values()) {
      const { tile, fx, effect } = entry;
      if (!tile.mesh || tile.mesh.destroyed || !tile.visible) continue;
      entry.wait += dt;
      const due = moving && fx.fps > 0 && entry.wait >= 1 / fx.fps;
      if (!due && !effect.dirty) continue;
      try {
        this.paint(entry, due ? entry.wait : 0);
      } catch (err) {
        console.warn(`${MODULE_ID} | The ${fx.type} effect stopped:`, err);
        this.detach(tile.id);
        continue;
      }
      if (due) entry.wait = 0;
    }
  },

  /* ---------------------------------------- */
  /*  The Moon                                */
  /* ---------------------------------------- */

  /** The calendar the viewed screen's Moon follows for this user. */
  calendar() {
    const screen = this.screenOf(canvas.scene);
    let own = null;
    try {
      if (game.user.isGM) own = game.settings.get(MODULE_ID, "calendarActive") || null;
      else if (game.user.character) own = CalendarStore.forActor(game.user.character)?.id ?? null;
    } catch { /* settings not there yet */ }
    return pickCalendar(CalendarStore.visibleTo(), screen?.calendar ?? "", own);
  },

  /** Tonight's Moon by that calendar; with no calendar in the world, by today's real date. */
  moonNow() {
    const c = this.calendar();
    const now = new Date();
    const date = c ? { year: c.year, month: c.month, day: c.day } : { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
    return moonOn(date, CalendarStore.zone);
  },

  /** The date moved, or the screen follows another calendar: turn the Moons to the new phase. */
  showMoon() {
    if (!canvas?.ready) return;
    const moon = this.moonNow();
    if (sameMoon(moon, this.moon)) return;
    this.moon = moon;
    for (const entry of this.live.values()) {
      if (entry.fx.type === "moon") entry.effect.setPhase(moon);
    }
  },

  /* ---------------------------------------- */
  /*  Setting a screen up (GM)                */
  /* ---------------------------------------- */

  startTile(scene) {
    return scene?.tiles.find((t) => t.getFlag(MODULE_ID, START_FLAG)) ?? null;
  },

  /**
   * Save a screen's settings and, for a title screen, wire its Start button: the tile gets the Monk's
   * Active Tile Triggers action that takes whoever clicks it to the chosen scene.
   * @param {Scene} scene
   * @param {{ start?: string, startMode?: string, calendar?: string }} changes
   */
  async configure(scene, changes = {}) {
    if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
    const current = this.screenOf(scene) ?? normalizeScreen({});
    const screen = normalizeScreen({ ...current, ...changes, asked: true });
    await scene.setFlag(MODULE_ID, SCREEN_FLAG, screen);
    const tile = this.startTile(scene);
    if (tile) {
      const button = startButton(screen);
      const actions = button ? MATT.buildActions(button, {}) : [];
      // MATT's action list is replaced whole, never merged with the old one.
      await tile.update({ [`flags.-=${MATT_ID}`]: null });
      await tile.update({ flags: { [MATT_ID]: MATT.tileFlags(actions) } });
    }
    return screen;
  },

  /* ---------------------------------------- */
  /*  Buttons for one Role                    */
  /* ---------------------------------------- */

  /** Set by the module: the Roles a character has, as Cyberpunk RED's sheet does. */
  roleFinder: null,

  /** Is a button that's for one Role this viewer's? (Everyone's, when it names none; the GM sees them all.) */
  allows(role) {
    if (!role || game.user.isGM) return true;
    const who = Compat.ownCharacter();
    return roleAllows(role, who ? this.roleFinder?.(who) ?? [] : [], false);
  },

  /**
   * Hide a button from a player whose character doesn't have its Role, on their screen only: the tile itself
   * isn't changed, so the Netrunner beside them still has it. Called each time Foundry redraws the tile,
   * which is when it would show it again.
   */
  gate(tile) {
    const role = tile.document?.getFlag?.(MODULE_ID, ROLE_FLAG);
    if (!role) return true;
    const ok = this.allows(role);
    if (!ok) {
      tile.visible = false;
      if (tile.mesh) tile.mesh.visible = false;
    }
    return ok;
  },

  /** The viewer's Roles changed: show or hide the buttons that are for one. */
  regate() {
    for (const tile of canvas.tiles?.placeables ?? []) {
      if (!tile.document?.getFlag?.(MODULE_ID, ROLE_FLAG)) continue;
      // Back as Foundry has it (hidden tiles stay the GM's), then ours on top.
      const shown = !tile.document.hidden || game.user.isGM;
      tile.visible = shown;
      if (tile.mesh) tile.mesh.visible = shown;
      this.gate(tile);
    }
  },

  /**
   * A living screen's menu has a button for each window of another Neon module (Neon At Home). Where that
   * module isn't active the buttons would only say so, so the active GM hides them, and shows them again once
   * it is. A button the GM hid themselves is left hidden.
   * @returns {Promise<number>} how many tiles changed
   */
  async syncMenu(scene = canvas.scene) {
    if (!game.user.isGM || Compat.activeGM?.id !== game.user.id || !scene || !this.screenOf(scene)) return 0;
    const updates = [];
    for (const tile of scene.tiles) {
      const needs = tile.getFlag(MODULE_ID, NEEDS_FLAG);
      if (!needs) continue;
      const on = !!game.modules.get(needs)?.active;
      const ours = tile.getFlag(MODULE_ID, HIDDEN_FOR_FLAG) === needs;
      if (!on && !tile.hidden) updates.push({ _id: tile.id, hidden: true, [`flags.${MODULE_ID}.${HIDDEN_FOR_FLAG}`]: needs });
      else if (on && tile.hidden && ours) updates.push({ _id: tile.id, hidden: false, [`flags.${MODULE_ID}.-=${HIDDEN_FOR_FLAG}`]: null });
    }
    if (updates.length) await scene.updateEmbeddedDocuments("Tile", updates);
    return updates.length;
  },

  /** The world's living screens that have a way out to link (other than one). */
  livingScreens(except = null) {
    return game.scenes.filter((s) => s !== except && this.screenOf(s)?.kind === "living" && this.startTile(s));
  },

  /** The first time a GM opens an imported screen with a Start or Leave button, ask where it should go. */
  offerSetup() {
    const scene = canvas.scene;
    if (!game.user.isGM || !scene) return;
    const screen = this.screenOf(scene);
    if (!screen || screen.asked || screen.start || !this.startTile(scene)) return;
    this.setup(scene);
  },

  /** GM: the setup form for a screen (the viewed scene by default). */
  async setup(scene = canvas.scene) {
    if (!game.user.isGM) return Notify.warn(L("NEONHUB.Error.GMOnly"));
    const screen = this.screenOf(scene);
    if (!screen) return Notify.warn(L("NEONHUB.Screens.NotAScreen"));
    const hasStart = !!this.startTile(scene);
    // A title screen's button is Start; a living screen's is Leave, and one answer can do for all of them.
    const living = screen.kind === "living";
    const word = living ? "Leave" : "Start";
    const siblings = living && hasStart ? this.livingScreens(scene) : [];
    // A living screen not linked yet takes the others' way out as its suggestion.
    const current = screen.start || (living ? siblings.map((s) => this.screenOf(s).start).find(Boolean) ?? "" : "");

    const others = game.scenes.filter((s) => s.id !== scene.id);
    const hubs = others.filter((s) => s.getFlag(MODULE_ID, HUB_FLAG));
    const rest = others.filter((s) => !s.getFlag(MODULE_ID, HUB_FLAG));
    const option = (s) => `<option value="${s.uuid}" ${s.uuid === current ? "selected" : ""}>${esc(s.name)}</option>`;
    const group = (label, list) => (list.length ? `<optgroup label="${esc(label)}">${list.map(option).join("")}</optgroup>` : "");
    const modes = START_MODES.map((m) => `<option value="${m}" ${m === screen.startMode ? "selected" : ""}>${esc(L(`NEONHUB.Screens.Mode.${m}`))}</option>`).join("");
    const calendars = CalendarStore.all().map((c) => `<option value="${esc(c.id)}" ${c.id === screen.calendar ? "selected" : ""}>${esc(c.name)}</option>`).join("");

    const startFields = hasStart ? `
      <div class="form-group">
        <label>${esc(L(`NEONHUB.Screens.${word}`))}</label>
        <select name="start">
          <option value="">${esc(L("NEONHUB.Screens.StartNone"))}</option>
          ${group(L("NEONHUB.Screens.HubPages"), hubs)}${group(L("NEONHUB.Screens.OtherScenes"), rest)}
        </select>
        <p class="hint">${esc(L(MATT.active ? `NEONHUB.Screens.${word}Hint` : "NEONHUB.Screens.StartNoMatt"))}</p>
      </div>
      <div class="form-group">
        <label>${esc(L(`NEONHUB.Screens.Mode.${living ? "LeaveLabel" : "Label"}`))}</label>
        <select name="startMode">${modes}</select>
      </div>${siblings.length ? `
      <div class="form-group">
        <label class="nh-check"><input type="checkbox" name="all" checked> ${esc(L("NEONHUB.Screens.LeaveAll", { n: siblings.length }))}</label>
      </div>` : ""}` : "";

    // A living screen is somebody's home: which one, for "go home".
    const homes = HOME_KEYS.map((k) => `<option value="${k}" ${k === screen.home ? "selected" : ""}>${esc(L(`NEONHUB.Screens.Home.${k}`))}</option>`).join("");
    const homeField = screen.kind === "living" ? `
      <div class="form-group">
        <label>${esc(L("NEONHUB.Screens.HomeLabel"))}</label>
        <select name="home"><option value="">${esc(L("NEONHUB.Screens.HomeNone"))}</option>${homes}</select>
        <p class="hint">${esc(L("NEONHUB.Screens.HomeHint"))}</p>
      </div>` : "";

    const content = `
      ${startFields}${homeField}
      <div class="form-group">
        <label>${esc(L("NEONHUB.Screens.Calendar"))}</label>
        <select name="calendar">
          <option value="">${esc(L("NEONHUB.Screens.CalendarOwn"))}</option>
          ${calendars}
        </select>
        <p class="hint">${esc(L("NEONHUB.Screens.CalendarHint"))}</p>
      </div>`;

    const result = await Compat.DialogV2.prompt({
      window: { title: L("NEONHUB.Screens.Setup", { name: scene.name }), icon: "fa-solid fa-display" },
      classes: ["neon-hub", "nh-cal-dialog"],
      position: { width: 460 },
      content,
      rejectClose: false,
      ok: {
        label: L("NEONHUB.Screens.Save"),
        icon: "fa-solid fa-check",
        callback: (event, button) => ({
          start: button.form.elements.start?.value ?? screen.start,
          startMode: button.form.elements.startMode?.value ?? screen.startMode,
          home: button.form.elements.home?.value ?? screen.home,
          calendar: button.form.elements.calendar.value,
          all: !!button.form.elements.all?.checked
        })
      }
    });
    // Dismissed: don't ask again by itself, the scene's menu still has the form.
    if (!result) {
      if (!screen.asked) await scene.setFlag(MODULE_ID, SCREEN_FLAG, { ...screen, asked: true });
      return null;
    }
    const { all, ...changes } = result;
    const saved = await this.configure(scene, changes);
    // The same way out for every other living screen in the world, each keeping its own home and calendar.
    if (all) for (const other of siblings) await this.configure(other, { start: saved.start, startMode: saved.startMode });
    if (hasStart) {
      const target = saved.start ? await fromUuid(saved.start) : null;
      Notify.info(target ? L(`NEONHUB.Screens.${living ? "LeaveLinked" : "Linked"}`, { scene: target.name }) : L(`NEONHUB.Screens.${living ? "LeaveUnlinked" : "Unlinked"}`));
    }
    return saved;
  },

  /**
   * GM: add an effect tile to a scene (the viewed one by default), making the scene a screen if it isn't.
   * @param {string} type - one of FX_TYPES
   * @param {object} [options] - the effect's options, plus x, y, width, height and sort for the tile
   */
  async addEffect(type, { x, y, width, height, sort, scene = canvas.scene, ...options } = {}) {
    if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
    if (!FX_TYPES[type]) throw new Error(L("NEONHUB.Screens.UnknownEffect", { type, types: Object.keys(FX_TYPES).join(", ") }));
    const dims = scene.dimensions ?? { sceneX: 0, sceneY: 0, sceneWidth: scene.width, sceneHeight: scene.height };
    const whole = ["rain", "haze", "stars", "traffic"].includes(type);
    const w = width ?? (whole ? dims.sceneWidth : 300);
    const h = height ?? (whole ? dims.sceneHeight : 300);
    if (!this.screenOf(scene)) await scene.setFlag(MODULE_ID, SCREEN_FLAG, normalizeScreen({ kind: "living", asked: true }));
    const [tile] = await scene.createEmbeddedDocuments("Tile", [{
      x: x ?? dims.sceneX + (dims.sceneWidth - w) / 2,
      y: y ?? dims.sceneY + (dims.sceneHeight - h) / 2,
      width: w,
      height: h,
      sort: sort ?? 500,
      texture: { src: `modules/${MODULE_ID}/assets/art/screens/blank.webp` },
      flags: { [MODULE_ID]: { [FX_FLAG]: { type, ...options } } }
    }]);
    return tile;
  },

  /* ---------------------------------------- */
  /*  Going home                              */
  /* ---------------------------------------- */

  /** Set by the module: a character's home as Lifestyle describes it ({ name, env, monthly, sleeps }), or null. */
  homeFinder: null,

  /** Whose home: the one asked for, else your character, else (GM) the selected token's. */
  async resident(actor = null) {
    if (typeof actor === "string") return fromUuid(actor);
    return actor ?? Compat.ownCharacter() ?? canvas.tokens?.controlled?.[0]?.actor ?? null;
  },

  /**
   * A character's home and its living screen: the home on their sheet (their household's, or the housing
   * switched on in Lifestyle), which screen that is, and the scene of this world that shows it.
   * @returns {{ home: object|null, key: string, scene: Scene|null }}
   */
  homeOf(actor) {
    const home = actor ? this.homeFinder?.(actor) ?? null : null;
    const key = homeKey(home);
    const scene = key ? game.scenes.find((s) => this.screenOf(s)?.home === key) ?? null : null;
    return { home, key, scene };
  },

  /** The pack's scene for a home, to name it (or import it) when the world doesn't have it yet. */
  async packHome(key) {
    const pack = game.packs.get(`${MODULE_ID}.screens`);
    if (!pack) return null;
    const index = await pack.getIndex({ fields: [`flags.${MODULE_ID}.${SCREEN_FLAG}.home`] });
    const entry = index.find((e) => e.flags?.[MODULE_ID]?.[SCREEN_FLAG]?.home === key);
    return entry ? { pack, id: entry._id, name: entry.name } : null;
  },

  /**
   * Open a character's home: the living screen of the housing on their sheet. Each player goes to their own.
   * A GM who doesn't have that scene yet is offered it from the compendium.
   * @param {Actor|string|null} actor - default: your character (GM: the selected token's)
   */
  async goHome(actor = null) {
    const who = await this.resident(actor);
    if (!who) return Notify.warn(L("NEONHUB.Screens.NoCharacter"));
    const { home, key, scene } = this.homeOf(who);
    if (!key) return Notify.warn(L("NEONHUB.Screens.NoHome", { name: who.name }));
    if (scene) return scene.view();
    const packed = await this.packHome(key);
    const wanted = packed?.name ?? L(`NEONHUB.Screens.Home.${key}`);
    if (!game.user.isGM || !packed) return Notify.warn(L("NEONHUB.Screens.HomeMissing", { home: home.name, scene: wanted }));
    const yes = await Compat.DialogV2.confirm({
      window: { title: L("NEONHUB.Screens.ImportTitle"), icon: "fa-solid fa-house-chimney" },
      content: `<p>${esc(L("NEONHUB.Screens.ImportBody", { home: home.name, scene: wanted }))}</p>`,
      rejectClose: false
    });
    if (!yes) return null;
    const made = await game.scenes.importFromCompendium(packed.pack, packed.id, {}, { renderSheet: false });
    return made?.view();
  },

  /** For troubleshooting from the console. */
  status() {
    return {
      scene: canvas.scene?.name,
      screen: this.screenOf(canvas.scene),
      animated: this.animated,
      moon: this.moon,
      calendar: this.calendar()?.name ?? null,
      effects: [...this.live.values()].map((e) => ({ tile: e.tile.id, type: e.fx.type, size: `${e.texture.width}x${e.texture.height}`, shown: e.tile.mesh?.texture === e.texture }))
    };
  }
};
