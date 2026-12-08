import { MODULE_ID, MARKET_ID, TEMPLATE_PATH, THEMES, PAGE_SIZES, BUTTON_SIZES, BUTTON_ACTIONS, AUDIENCES, MESSENGER_VIEWS, COMPANION_WINDOWS, NIGHT_CITY_MAP } from "../constants.js";
import { Messenger } from "../messenger.js";
import { Companions } from "../companions.js";
import { Compat, Notify } from "../compat.js";
import { MATT } from "../matt.js";
import { HQStore } from "../hq/hq-data.js";
import { HQApp } from "../hq/hq-app.js";
import { defaultHub, defaultButton, normalizeHub, normalizeButton, computeLayout, validateHub } from "./hub-data.js";
import { renderBackground, renderButton } from "./render.js";
import { HubBuilder } from "./builder.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const { deepClone, getProperty, setProperty, debounce } = foundry.utils;
const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
/**
 * A Neon Market shop, open or closed (null if it isn't one), on an actor or a token.
 * Read straight from the flags: getFlag throws for a module that isn't active. An unlinked
 * token's shop lives in its actor delta (Neon Market sets it up from the token HUD).
 */
function shopOf(doc) {
  if (!doc) return null;
  if (doc.documentName === "Token") {
    return doc.delta?.flags?.[MARKET_ID]?.shop ?? doc._source?.delta?.flags?.[MARKET_ID]?.shop ?? (doc.actorLink ? shopOf(doc.actor) : null);
  }
  return doc.flags?.[MARKET_ID]?.shop ?? null;
}

/** Which document types each action accepts, and the action a dropped document implies. */
const DROP_TYPES = {
  Scene: "scene",
  JournalEntry: "journal",
  JournalEntryPage: "journal",
  Actor: "actor",
  Playlist: "playlist",
  PlaylistSound: "playlist",
  Macro: "macro"
};

/**
 * GM editor for one hub page: page settings on the left, a live preview in the middle,
 * the selected button on the right. "Build" turns it into a scene of MATT click tiles.
 */
export class HubEditor extends HandlebarsApplicationMixin(ApplicationV2) {
  static instances = new Map();

  constructor(scene = null, options = {}) {
    super({ id: `${MODULE_ID}-editor-${scene?.id ?? foundry.utils.randomID(6)}`, ...options });
    this.scene = scene;
    this.draft = scene ? HubBuilder.getHub(scene) ?? defaultHub() : HubEditor.#starterHub();
    this.selected = this.draft.buttons[0]?.id ?? null;
    this.dirty = !scene;
    this.building = false;
    this.progress = null;
    this._drawPreview = debounce(() => this.#drawPreview(), 150);
  }

  static DEFAULT_OPTIONS = {
    classes: ["neon-hub", "nh-editor"],
    tag: "div",
    window: { title: "NEONHUB.Editor.Title", icon: "fa-solid fa-table-cells-large", resizable: true },
    position: { width: 1320, height: 840 },
    actions: {
      select: HubEditor.#onSelect,
      addButton: HubEditor.#onAddButton,
      removeButton: HubEditor.#onRemoveButton,
      duplicateButton: HubEditor.#onDuplicateButton,
      moveButton: HubEditor.#onMoveButton,
      pickFile: HubEditor.#onPickFile,
      clearTarget: HubEditor.#onClearTarget,
      newHQ: HubEditor.#onNewHQ,
      build: HubEditor.#onBuild,
      viewScene: HubEditor.#onViewScene,
      activateScene: HubEditor.#onActivateScene
    }
  };

  static PARTS = {
    body: { template: `${TEMPLATE_PATH}/hub/editor.hbs`, scrollable: [".nh-ed-left", ".nh-ed-right", ".nh-ed-list"] }
  };

  static open(scene = null) {
    if (!game.user.isGM) return Notify.warn(L("NEONHUB.Error.GMOnly"));
    if (!MATT.active) Notify.warn(L("NEONHUB.Error.NoMatt"));
    const key = scene?.id ?? "new";
    let app = scene ? this.instances.get(key) : null;
    if (!app) {
      app = new this(scene);
      if (scene) this.instances.set(key, app);
    }
    app.render({ force: true });
    return app;
  }

  /** A new hub starts with a few useful buttons so the GM sees how it works. */
  static #starterHub() {
    return defaultHub({
      title: L("NEONHUB.Editor.DefaultName"),
      subtitle: L("NEONHUB.Editor.DefaultSubtitle"),
      buttons: [
        // The Night City Map when Neon Combat Manager is here, otherwise a scene to pick.
        defaultButton({
          label: L("NEONHUB.Starter.Map"), subtitle: L("NEONHUB.Starter.MapSub"), icon: "fa-solid fa-map-location-dot",
          action: Companions.available(NIGHT_CITY_MAP) ? { type: "companion", window: NIGHT_CITY_MAP } : { type: "scene" }
        }),
        defaultButton({ label: L("NEONHUB.Starter.Sheet"), subtitle: L("NEONHUB.Starter.SheetSub"), icon: "fa-solid fa-id-card", action: { type: "actor", ownCharacter: true } }),
        defaultButton({ label: L("NEONHUB.Starter.HQ"), subtitle: L("NEONHUB.Starter.HQSub"), icon: "fa-solid fa-house-signal", action: { type: "hq" } }),
        defaultButton({ label: L("NEONHUB.Starter.Lifestyle"), subtitle: L("NEONHUB.Starter.LifestyleSub"), icon: "fa-solid fa-wallet", action: { type: "lifestyle" } }),
        defaultButton({ label: L("NEONHUB.Starter.Calendar"), subtitle: L("NEONHUB.Starter.CalendarSub"), icon: "fa-solid fa-calendar-days", action: { type: "calendar" } }),
        defaultButton({ label: L("NEONHUB.Starter.Messenger"), subtitle: L("NEONHUB.Starter.MessengerSub"), icon: "fa-solid fa-mobile-screen-button", action: { type: "messenger", view: "inbox" } }),
        defaultButton({ label: L("NEONHUB.Starter.Market"), subtitle: L("NEONHUB.Starter.MarketSub"), icon: "fa-solid fa-store", action: { type: "shop" } })
      ]
    });
  }

  get title() {
    return this.scene ? `${L("NEONHUB.Editor.Title")}: ${this.scene.name}` : L("NEONHUB.Editor.TitleNew");
  }

  get selectedIndex() {
    return this.draft.buttons.findIndex((b) => b.id === this.selected);
  }

  /* ---------------------------------------- */
  /*  Context                                 */
  /* ---------------------------------------- */

  async _prepareContext() {
    const d = this.draft;
    const issues = validateHub(d, { hqExists: (id) => !!HQStore.get(id) });
    const idx = this.selectedIndex;
    const b = idx >= 0 ? d.buttons[idx] : null;
    const opt = (entries, value) => entries.map(([key, label]) => ({ key, label, selected: key === value }));

    let sel = null;
    if (b) {
      const a = b.action;
      sel = {
        ...b,
        index: idx,
        issue: issues[b.id] ? L(issues[b.id]) : null,
        actionTypes: opt(Object.entries(BUTTON_ACTIONS).map(([k, v]) => [k, L(v.label)]), a.type),
        sizes: opt(Object.keys(BUTTON_SIZES).map((k) => [k, L(`NEONHUB.Size.${k}`)]), b.size),
        audiences: opt(Object.entries(AUDIENCES).map(([k, v]) => [k, L(v)]), a.audience),
        sceneModes: opt(["trigger", "everyone", "activate"].map((k) => [k, L(`NEONHUB.SceneMode.${k}`)]), a.sceneMode),
        playModes: opt(["play", "stop", "pause", "next", "prev"].map((k) => [k, L(`NEONHUB.PlayMode.${k}`)]), a.playMode),
        colorValue: b.color || THEMES[d.theme].accent,
        is: Object.fromEntries(Object.keys(BUTTON_ACTIONS).map((k) => [k, a.type === k])),
        usesAudience: ["journal", "actor", "shop", "hq", "lifestyle", "calendar", "cred", "fashion", "messenger", "companion", "sound", "image"].includes(a.type) && !(a.type === "actor" && a.ownCharacter),
        targetName: a.target ? this.#nameOf(a.type, a.target) : null,
        dropLabel: L(`NEONHUB.Editor.DropFor.${a.type}`),
        shopClosed: a.type === "shop" && !!a.target && this.#shopClosed(a.target),
        targetOptions: this.#targetOptions(a.type, a.target),
        marketMissing: a.type === "shop" && !game.modules.get(MARKET_ID)?.active,
        messengerMissing: a.type === "messenger" && !Messenger.installed,
        companionGroups: Companions.groups().map((g) => ({
          name: g.active ? g.name : `${g.name} (${L("NEONHUB.Companion.NotActive")})`,
          options: g.windows.map((w) => ({ key: w.key, label: w.gm ? `${w.label} (${L("NEONHUB.Messenger.GMOnly")})` : w.label, selected: w.key === a.window }))
        })),
        companionMissing: a.type === "companion" && !Companions.available(a.window) ? L("NEONHUB.Editor.CompanionMissing", { module: Companions.moduleName(COMPANION_WINDOWS[a.window]?.module) }) : null,
        messengerViews: opt(Object.entries(MESSENGER_VIEWS).map(([k, v]) => [k, L(`NEONHUB.Messenger.View.${k}`) + (v.gm ? ` (${L("NEONHUB.Messenger.GMOnly")})` : "")]), a.view)
      };
    }

    return {
      d,
      themes: opt(Object.entries(THEMES).map(([k, t]) => [k, L(t.label)]), d.theme),
      sizes: opt(Object.keys(PAGE_SIZES).map((k) => [k, k.replace("x", " × ")]), d.size),
      layouts: opt([["grid", L("NEONHUB.Editor.LayoutGrid")], ["manual", L("NEONHUB.Editor.LayoutManual")]], d.layout),
      buttons: d.buttons.map((x, i) => ({
        id: x.id,
        index: i,
        label: x.label || L("NEONHUB.Editor.Untitled"),
        icon: x.icon || BUTTON_ACTIONS[x.action.type].icon,
        action: L(BUTTON_ACTIONS[x.action.type].label),
        selected: x.id === this.selected,
        issue: !!issues[x.id],
        gmOnly: x.gmOnly,
        first: i === 0,
        last: i === d.buttons.length - 1
      })),
      sel,
      issueCount: Object.keys(issues).length,
      scene: this.scene ? { name: this.scene.name, active: this.scene.active } : null,
      dirty: this.dirty,
      building: this.building,
      progress: this.progress,
      mattMissing: !MATT.active,
      mattVersion: MATT.version
    };
  }

  #nameOf(type, uuid) {
    if (type === "hq") return HQStore.get(uuid)?.name ?? L("NEONHUB.Matt.UnknownHQ");
    try {
      const doc = fromUuidSync(uuid);
      if (!doc) return L("NEONHUB.Editor.Missing");
      return doc.parent && doc.documentName !== "Actor" ? `${doc.parent.name}: ${doc.name}` : doc.name;
    } catch {
      return L("NEONHUB.Editor.Missing");
    }
  }

  /** A shop button's actor is a Neon Market shop that isn't open for business. */
  #shopClosed(uuid) {
    try {
      const doc = fromUuidSync(uuid);
      const shop = shopOf(doc) ?? shopOf(doc?.parent);
      return !!shop && !shop.enabled;
    } catch {
      return false;
    }
  }

  /** Dropdown choices for the selected action's target. */
  #targetOptions(type, value) {
    const one = (doc, label = doc.name) => ({ key: doc.uuid, label, selected: doc.uuid === value });
    const sorted = (c) => [...c].sort((a, b) => a.name.localeCompare(b.name));
    switch (type) {
      case "scene":
        return [{ group: null, options: sorted(game.scenes.filter((s) => s.id !== this.scene?.id)).map((s) => one(s)) }];
      case "journal":
        return sorted(game.journal).map((j) => ({
          group: j.name,
          options: [one(j, L("NEONHUB.Editor.WholeJournal")), ...j.pages.contents.sort((a, b) => a.sort - b.sort).map((p) => one(p))]
        }));
      case "actor":
        return [{ group: null, options: sorted(game.actors).map((a) => one(a)) }];
      case "shop": {
        // Every shop, open or not (a closed one can be set up now and opened later): world
        // actors, then unlinked tokens with their own shop, by scene.
        const label = (doc, shop) => {
          const name = shop.identity?.name || doc.name;
          return shop.enabled ? name : `${name} (${L("NEONHUB.Editor.ShopClosedTag")})`;
        };
        const groups = [{
          group: game.scenes.size ? L("NEONHUB.Editor.ShopActors") : null,
          options: sorted(game.actors.filter((a) => shopOf(a))).map((a) => one(a, label(a, shopOf(a))))
        }];
        for (const scene of sorted(game.scenes)) {
          const tokens = scene.tokens.filter((t) => !t.actorLink && shopOf(t));
          if (tokens.length) groups.push({ group: L("NEONHUB.Editor.ShopTokens", { scene: scene.name }), options: tokens.map((t) => one(t, label(t, shopOf(t)))) });
        }
        if (!groups[0].options.length && groups.length > 1) groups.shift();
        return groups;
      }
      case "hq":
        return [{ group: null, options: HQStore.all().map((hq) => ({ key: hq.id, label: hq.name, selected: hq.id === value })) }];
      case "playlist":
        return sorted(game.playlists).map((p) => ({
          group: p.name,
          options: [one(p, L("NEONHUB.Editor.WholePlaylist")), ...p.sounds.contents.map((s) => one(s))]
        }));
      case "macro":
        return [{ group: null, options: sorted(game.macros).map((m) => one(m)) }];
      default:
        return [];
    }
  }

  /* ---------------------------------------- */
  /*  Rendering                               */
  /* ---------------------------------------- */

  _onRender(context, options) {
    super._onRender?.(context, options);
    const root = this.element;
    for (const input of root.querySelectorAll("[data-path]")) {
      const live = input.matches("input[type=text], textarea, input[type=range], input[type=color]");
      input.addEventListener(live ? "input" : "change", (ev) => this.#onField(ev, live));
      if (live) input.addEventListener("change", () => this.#redrawSoon());
      // Named, so Foundry can put the cursor back in the same field after a redraw.
      if (!input.name) input.name = input.dataset.path;
    }
    // Leaving a text field by clicking something redraws the form. The click has to land first, on the
    // button as it is, or it's lost with the old form.
    if (!this.#watching) {
      this.#watching = true;
      root.addEventListener("pointerdown", () => {
        this.#pressing = true;
      }, true);
      const release = () => setTimeout(() => {
        this.#pressing = false;
        if (this.#redrawDue) this.#redrawSoon();
      }, 0);
      root.addEventListener("pointerup", release, true);
      root.addEventListener("pointercancel", release, true);
    }
    for (const zone of root.querySelectorAll("[data-drop]")) {
      const over = (ev) => {
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = "link";
        zone.classList.add("drag-over");
      };
      zone.addEventListener("dragenter", over);
      zone.addEventListener("dragover", over);
      zone.addEventListener("dragleave", (ev) => {
        if (!zone.contains(ev.relatedTarget)) zone.classList.remove("drag-over");
      });
      zone.addEventListener("drop", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        zone.classList.remove("drag-over");
        this.#onDrop(ev, zone.dataset.drop).catch((err) => {
          console.error(`${MODULE_ID} | drop failed`, err);
          Notify.error(L("NEONHUB.Editor.DropFailed", { error: err.message }));
        });
      });
    }
    const preview = root.querySelector("canvas.nh-preview");
    preview?.addEventListener("click", (ev) => this.#onPreviewClick(ev));
    this.#drawPreview();
  }

  #watching = false;
  #pressing = false;
  #redrawDue = false;

  #redrawSoon() {
    if (this.#pressing) {
      this.#redrawDue = true;
      return;
    }
    this.#redrawDue = false;
    this.render();
  }

  async #drawPreview() {
    const canvas = this.element?.querySelector("canvas.nh-preview");
    if (!canvas) return;
    const token = (this._previewToken = Symbol("preview"));
    const hub = normalizeHub(this.draft);
    const manual = this.scene && hub.layout === "manual" ? HubBuilder.manualPositions(this.scene) : {};
    const { frame, rects, overflow } = computeLayout(hub, manual);
    const box = canvas.parentElement.getBoundingClientRect();
    const scale = Math.min((box.width || 640) / frame.width, (box.height || 360) / frame.height);
    canvas.width = Math.round(frame.width * scale);
    canvas.height = Math.round(frame.height * scale);
    this._previewScale = scale;
    this._previewRects = rects;

    const bg = await renderBackground(hub);
    if (token !== this._previewToken) return;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bg, 0, 0, canvas.width, canvas.height);
    for (const button of hub.buttons) {
      const r = rects[button.id];
      if (!r) continue;
      const img = await renderButton(button, hub, r.w, r.h);
      if (token !== this._previewToken) return;
      ctx.globalAlpha = button.gmOnly ? 0.6 : 1;
      ctx.drawImage(img, r.x * scale, r.y * scale, r.w * scale, r.h * scale);
      ctx.globalAlpha = 1;
      if (button.id === this.selected) {
        ctx.strokeStyle = "#ffffff";
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 2;
        ctx.strokeRect(r.x * scale - 3, r.y * scale - 3, r.w * scale + 6, r.h * scale + 6);
        ctx.setLineDash([]);
      }
    }
    this.element?.querySelector(".nh-overflow")?.classList.toggle("visible", overflow);
  }

  #onPreviewClick(ev) {
    const canvas = ev.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const x = (ev.clientX - rect.left) * (canvas.width / rect.width) / this._previewScale;
    const y = (ev.clientY - rect.top) * (canvas.height / rect.height) / this._previewScale;
    for (const [id, r] of Object.entries(this._previewRects ?? {})) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        this.selected = id;
        this.render();
        return;
      }
    }
  }

  #coerce(input) {
    const raw = input.type === "checkbox" ? input.checked : input.value;
    switch (input.dataset.dtype) {
      case "Boolean": return !!raw;
      case "Number": return raw === "" ? 0 : Number(raw);
      default: return String(raw);
    }
  }

  #onField(ev, live) {
    const input = ev.currentTarget;
    const path = input.dataset.path;
    const value = this.#coerce(input);
    const before = getProperty(this.draft, path);
    setProperty(this.draft, path, value);
    this.dirty = true;
    this.element.querySelector(".nh-dirty")?.classList.add("visible");

    // Switching action type: swap a default icon for the new type's icon and drop the old target.
    const m = /^buttons\.(\d+)\.action\.type$/.exec(path);
    if (m) {
      const b = this.draft.buttons[Number(m[1])];
      if (!b.icon || b.icon === BUTTON_ACTIONS[before]?.icon) b.icon = BUTTON_ACTIONS[value].icon;
      b.action.target = "";
      b.action.file = "";
      // "Each player's own character" belongs to the old type; left on, it would hide the new target picker.
      b.action.ownCharacter = false;
    }
    this.draft = normalizeHub(this.draft);
    if (live) this._drawPreview();
    else this.render();
  }

  async #onDrop(ev, zone) {
    const data = Compat.getDragEventData(ev);
    if (!data?.type) return Notify.warn(L("NEONHUB.Editor.DropUnsupported"));
    let type = DROP_TYPES[data.type];
    if (!type || !data.uuid) return Notify.warn(L("NEONHUB.Editor.DropUnsupported"));
    const doc = await fromUuid(data.uuid);
    if (!doc) return Notify.warn(L("NEONHUB.Editor.Missing"));
    // An actor with a Neon Market shop (open or not) makes a shop button.
    const shop = type === "actor" ? shopOf(doc) : null;
    if (shop) type = "shop";
    const current = this.draft.buttons[this.selectedIndex];
    if (zone === "target" && current?.action.type === "shop" && type !== "shop") {
      return Notify.warn(L("NEONHUB.Editor.NotAShop", { name: doc.name }));
    }

    let button;
    if (zone === "list") {
      button = defaultButton({ label: shop?.identity?.name || doc.name, icon: BUTTON_ACTIONS[type].icon, action: { type } });
      this.draft.buttons.push(button);
    } else {
      button = this.draft.buttons[this.selectedIndex];
      if (!button) return;
      // A different kind of document switches the button to its action.
      if (button.action.type !== type) {
        if (!button.icon || button.icon === BUTTON_ACTIONS[button.action.type]?.icon) button.icon = BUTTON_ACTIONS[type].icon;
        button.action.type = type;
      }
    }
    button.action.target = doc.uuid;
    button.action.ownCharacter = false;
    const name = shop?.identity?.name || doc.name;
    if (!button.label || button.label === L("NEONHUB.Editor.NewButton") || button.label === "New button") button.label = name;
    if (shop && !shop.enabled) Notify.info(L("NEONHUB.Editor.ShopClosed", { name }));
    this.selected = button.id;
    this.draft = normalizeHub(this.draft);
    this.dirty = true;
    this.render();
  }

  /* ---------------------------------------- */
  /*  Actions                                 */
  /* ---------------------------------------- */

  static #onSelect(event, target) {
    this.selected = target.dataset.id;
    this.render();
  }

  static #onAddButton() {
    const b = defaultButton({ label: L("NEONHUB.Editor.NewButton") });
    this.draft.buttons.push(b);
    this.selected = b.id;
    this.dirty = true;
    this.render();
  }

  static #onDuplicateButton() {
    const idx = this.selectedIndex;
    if (idx < 0) return;
    const copy = normalizeButton({ ...deepClone(this.draft.buttons[idx]), id: "" });
    this.draft.buttons.splice(idx + 1, 0, copy);
    this.selected = copy.id;
    this.dirty = true;
    this.render();
  }

  static #onRemoveButton() {
    const idx = this.selectedIndex;
    if (idx < 0) return;
    this.draft.buttons.splice(idx, 1);
    this.selected = this.draft.buttons[Math.min(idx, this.draft.buttons.length - 1)]?.id ?? null;
    this.dirty = true;
    this.render();
  }

  static #onMoveButton(event, target) {
    const idx = Number(target.dataset.index);
    const to = idx + Number(target.dataset.dir);
    const list = this.draft.buttons;
    if (to < 0 || to >= list.length) return;
    [list[idx], list[to]] = [list[to], list[idx]];
    this.dirty = true;
    this.render();
  }

  static #onPickFile(event, target) {
    const path = target.dataset.target;
    const FP = Compat.FilePicker;
    new FP({
      type: target.dataset.type ?? "image",
      current: getProperty(this.draft, path) || "",
      callback: (file) => {
        setProperty(this.draft, path, file);
        this.draft = normalizeHub(this.draft);
        this.dirty = true;
        this.render();
      }
    }).render(true);
  }

  static #onClearTarget() {
    const b = this.draft.buttons[this.selectedIndex];
    if (!b) return;
    b.action.target = "";
    this.dirty = true;
    this.render();
  }

  static async #onNewHQ() {
    const hq = await HQApp.create();
    const b = this.draft.buttons[this.selectedIndex];
    if (hq && b) {
      b.action.target = hq.id;
      this.dirty = true;
      this.render();
    }
  }

  static async #onBuild() {
    if (this.building) return;
    const issues = validateHub(this.draft, { hqExists: (id) => !!HQStore.get(id) });
    if (Object.keys(issues).length) {
      const ok = await Compat.DialogV2.confirm({
        classes: ["neon-hub", "nh-cal-dialog"],
        window: { title: L("NEONHUB.Editor.Build") },
        content: `<p>${L("NEONHUB.Editor.BuildWithIssues", { n: Object.keys(issues).length })}</p>`,
        rejectClose: false
      });
      if (!ok) return;
    }
    this.building = true;
    this.progress = "0%";
    this.render();
    try {
      this.scene = await HubBuilder.build(this.draft, this.scene, (done, total) => {
        this.progress = `${Math.round((done / total) * 100)}%`;
        const el = this.element?.querySelector(".nh-progress");
        if (el) el.textContent = this.progress;
      });
      HubEditor.instances.set(this.scene.id, this);
      this.draft = HubBuilder.getHub(this.scene);
      this.dirty = false;
      Notify.info(L("NEONHUB.Editor.Built", { name: this.scene.name }));
    } catch (err) {
      console.error(`${MODULE_ID} | build failed`, err);
      Notify.error(L("NEONHUB.Editor.BuildFailed", { error: err.message }));
    } finally {
      this.building = false;
      this.progress = null;
      if (this.rendered) this.render();
    }
  }

  static #onViewScene() {
    this.scene?.view();
  }

  static async #onActivateScene() {
    await this.scene?.activate();
    this.render();
  }

  async close(options = {}) {
    if (this.dirty && !options.force && this.draft.buttons.length) {
      const ok = await Compat.DialogV2.confirm({
        classes: ["neon-hub", "nh-cal-dialog"],
        window: { title: L("NEONHUB.Editor.Unsaved") },
        content: `<p>${L("NEONHUB.Editor.UnsavedBody")}</p>`,
        rejectClose: false
      });
      if (!ok) return this;
    }
    return super.close(options);
  }

  _onClose(options) {
    super._onClose?.(options);
    if (this.scene) HubEditor.instances.delete(this.scene.id);
  }
}
