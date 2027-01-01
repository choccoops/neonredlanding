import { MODULE_ID, TEMPLATE_PATH } from "../constants.js";
import { Compat, Notify } from "../compat.js";
import { HubSocket } from "../socket.js";
import { CalendarStore } from "./cal-store.js";
import { weekday } from "./cal-dates.js";
import { moonDays, litPath } from "./moon.js";
import { WeatherStore } from "./weather-store.js";
import { WeatherView } from "./weather-view.js";
import { SkipTimeApp } from "./skip-app.js";
import { Clock, SMALLTIME_ID } from "./clock.js";
import { formatTime, stepLabel } from "./clock-time.js";
import {
  CLOCK_MODES, DEFAULT_MODE, DEFAULT_STATE, normalizeState, clampPosition, defaultPosition, phaseOfDay, dayPercent,
  skyStops, mayControl, leadCalendar, takeOverSmallTime
} from "./neon-clock-data.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
export const CLOCK_MODE_SETTING = "neonClockMode";
export const CLOCK_STATE_SETTING = "neonClockState";
const ELEMENT_ID = "neon-hub-clock";
const PHASE_ICON = { night: "fa-moon", dawn: "fa-cloud-sun", day: "fa-sun", dusk: "fa-cloud-moon" };

/** The most a player's own request may move the clock, either way. */
const DAY_SECONDS = 86400;

/**
 * The Neon Clock: Neon Hub's own on-screen clock for the world clock SmallTime keeps (Foundry's world time). It
 * shows the time, the date of the calendar that moves with the clock, the sky and the day's weather, and gives
 * whoever SmallTime lets move the time its step buttons and a slider. Each user can fold it to a bar, close it and
 * bring it back (the clock button in Token Controls, SmallTime's own button and hotkey, or the Neon Hub: Clock
 * macro), and drag it where they like; it remembers.
 *
 * It isn't a window: it sits on the screen like SmallTime does, so Escape and "close all windows" leave it alone.
 * SmallTime keeps running underneath (darkness link, moon, its settings); with "Replace SmallTime's window" its
 * own window just doesn't open.
 */
export const NeonClock = {
  element: null,
  /** The minutes being dragged to on the slider, so world-time updates don't fight the drag. */
  dragging: null,
  mode: DEFAULT_MODE,
  smallTimeToggle: null,

  register() {
    game.settings.register(MODULE_ID, CLOCK_MODE_SETTING, {
      name: "NEONHUB.NeonClock.Setting.Mode",
      hint: "NEONHUB.NeonClock.Setting.ModeHint",
      scope: "world",
      config: true,
      type: String,
      choices: Object.fromEntries(CLOCK_MODES.map((m) => [m, `NEONHUB.NeonClock.Setting.Modes.${m}`])),
      default: DEFAULT_MODE,
      onChange: (value) => this.applyMode(value)
    });
    game.settings.register(MODULE_ID, CLOCK_STATE_SETTING, {
      scope: "client",
      config: false,
      type: Object,
      default: { ...DEFAULT_STATE }
    });
    game.keybindings.register(MODULE_ID, "toggleNeonClock", {
      name: "NEONHUB.NeonClock.Keybinding",
      hint: "NEONHUB.NeonClock.KeybindingHint",
      editable: [],
      restricted: false,
      onDown: () => {
        this.toggle();
        return true;
      }
    });
  },

  init() {
    // SmallTime's script has run by now (every module's has, before init), so its window can be taken over before
    // its first canvasReady opens it.
    this.smallTimeToggle = takeOverSmallTime(globalThis.SmallTimeApp, { replacing: () => this.replacing, toggle: () => this.toggle() });
    Hooks.on("updateWorldTime", () => this.tick());
    // SmallTime works out who may see and move its clock on canvasReady; read it once it has.
    Hooks.on("canvasReady", () => {
      setTimeout(() => this.render(), 0);
    });
    for (const hook of ["calendarChanged", "weatherChanged"]) Hooks.on(`${MODULE_ID}.${hook}`, () => this.render());
    Hooks.on("updateSetting", (setting) => {
      if (setting.key?.startsWith(`${SMALLTIME_ID}.`)) this.render();
    });
    Hooks.on("updateUser", (user, changes) => {
      if (user.isSelf && "character" in changes) this.render();
    });
    Hooks.once("ready", () => {
      this.mode = this.setting;
      if (this.replacing) this.hideSmallTime();
      HubSocket.register("neonClockAdvance", (payload, user) => this.advanceFor(user, payload?.seconds));
      window.addEventListener("resize", foundry.utils.debounce(() => this.place(), 100));
      this.render();
    });
  },

  /* ---------------------------------------- */
  /*  Settings                                */
  /* ---------------------------------------- */

  get setting() {
    try {
      const mode = game.settings.get(MODULE_ID, CLOCK_MODE_SETTING);
      return CLOCK_MODES.includes(mode) ? mode : DEFAULT_MODE;
    } catch {
      return DEFAULT_MODE;
    }
  },

  /** The Neon Clock is in use in this world. */
  get on() {
    return this.setting !== "off";
  },

  /** It stands in for SmallTime's window (SmallTime enabled, mode "replace"). */
  get replacing() {
    return Clock.active && this.setting === "replace";
  },

  get state() {
    return normalizeState(game.settings.get(MODULE_ID, CLOCK_STATE_SETTING));
  },

  async saveState(change) {
    await game.settings.set(MODULE_ID, CLOCK_STATE_SETTING, { ...this.state, ...change });
  },

  /** The GM changed the mode: every client shows or hides the clock, and SmallTime's window as it should be. */
  async applyMode(value) {
    const before = this.mode;
    this.mode = CLOCK_MODES.includes(value) ? value : DEFAULT_MODE;
    if (this.replacing) this.hideSmallTime();
    else if (before === "replace" && Clock.active) await this.showSmallTime();
    // The clock button in Token Controls comes and goes with it.
    if (ui.controls?.rendered) ui.controls.render({ reset: true });
    this.render();
  },

  hideSmallTime() {
    const ST = globalThis.SmallTimeApp;
    if (!ST?._isOpen) return;
    try {
      game.modules.get(SMALLTIME_ID)?.myApp?.close({ smallTime: true });
    } catch (err) {
      console.warn(`${MODULE_ID} | couldn't close SmallTime's window`, err);
    }
  },

  async showSmallTime() {
    const ST = globalThis.SmallTimeApp;
    if (!ST || ST._isOpen || !this.smallTimeToggle) return;
    try {
      await game.settings.set(SMALLTIME_ID, "visible", true);
      await this.smallTimeToggle.call(ST, "initial");
    } catch (err) {
      console.warn(`${MODULE_ID} | couldn't bring SmallTime's window back`, err);
    }
  },

  /* ---------------------------------------- */
  /*  Who sees it, who moves the time         */
  /* ---------------------------------------- */

  /** In use, and this user may see the time: GMs always; players when SmallTime shows them its clock in this scene. */
  get visible() {
    if (!this.on) return false;
    if (game.user.isGM) return true;
    if (!Clock.active) return true;
    return game.modules.get(SMALLTIME_ID)?.clockAuth ?? true;
  },

  get canControl() {
    return this.userMayControl(game.user);
  },

  userMayControl(user) {
    if (!user) return false;
    if (user.isGM) return true;
    return mayControl(user.role, { smallTime: Clock.active, allowTrusted: !!Clock.setting("allow-trusted", false) });
  },

  /** Move the world clock: the GM directly, a Trusted Player (with SmallTime's leave) through the GM. */
  async advance(seconds) {
    seconds = Math.round(Number(seconds) || 0);
    if (!seconds) return;
    if (game.user.isGM) return Clock.advance(seconds);
    if (!this.canControl) return Notify.warn(L("NEONHUB.NeonClock.NoControl"));
    return HubSocket.request("neonClockAdvance", { seconds });
  },

  async setTime(minutes) {
    return this.advance((Math.round(minutes) - Clock.minutes) * 60);
  },

  /** GM side of a player's request. */
  async advanceFor(user, seconds) {
    if (!this.userMayControl(user)) throw new Error(L("NEONHUB.NeonClock.NoControl"));
    // The clock's own buttons and dial stay within a day: a request for more isn't from them, and would run months of rent.
    const s = Math.round(Number(seconds) || 0);
    if (Math.abs(s) > DAY_SECONDS) throw new Error(L("NEONHUB.NeonClock.TooFar"));
    return Clock.advance(s);
  },

  /* ---------------------------------------- */
  /*  Open, fold, close                       */
  /* ---------------------------------------- */

  get isOpen() {
    return !!this.element?.isConnected && !this.element.hidden;
  },

  async open() {
    if (!this.on) return Notify.info(L("NEONHUB.NeonClock.Off"));
    if (!this.visible) return Notify.info(L("NEONHUB.NeonClock.Hidden"));
    await this.saveState({ open: true });
    return this.render();
  },

  async close() {
    await this.saveState({ open: false });
    return this.render();
  },

  async toggle() {
    return this.isOpen ? this.close() : this.open();
  },

  async collapse(collapsed = true) {
    await this.saveState({ collapsed });
    return this.render();
  },

  /* ---------------------------------------- */
  /*  Drawing                                 */
  /* ---------------------------------------- */

  context() {
    const options = Clock.options;
    const minutes = this.dragging ?? Clock.minutes;
    const phase = phaseOfDay(minutes, options);
    const [time, suffix = ""] = formatTime(minutes, options.hour12).split(" ");
    const control = this.canControl;
    const calendar = this.calendar();
    return {
      collapsed: this.state.collapsed,
      time,
      suffix,
      phase,
      phaseLabel: L(`NEONHUB.NeonClock.Phase.${phase}`),
      phaseIcon: PHASE_ICON[phase],
      percent: dayPercent(minutes),
      minutes,
      sky: skyStops(options),
      date: calendar ? this.dateContext(calendar) : null,
      weather: calendar ? this.weatherContext(calendar, phase) : null,
      control,
      isGM: game.user.isGM,
      steps: control ? [-options.largeStep, -options.smallStep, options.smallStep, options.largeStep].map((m) => ({ minutes: m, label: stepLabel(m), back: m < 0 })) : []
    };
  },

  /** The calendar whose date the clock shows (see leadCalendar). */
  calendar() {
    const followers = CalendarStore.visibleTo().filter((c) => c.clock);
    let preferred = null;
    if (game.user.isGM) preferred = game.settings.get(MODULE_ID, "calendarActive") || null;
    else if (game.user.character) preferred = CalendarStore.forActor(game.user.character)?.id ?? null;
    return leadCalendar(followers, preferred);
  },

  dateContext(c) {
    let moon = null;
    try {
      const [m] = moonDays([{ year: c.year, month: c.month, day: c.day }], CalendarStore.zone);
      if (m) moon = { path: litPath(m.fraction, m.waxing, 9), label: L(`NEONHUB.Calendar.Moon.${m.phase}`) };
    } catch { /* no moon */ }
    return {
      name: c.name,
      color: c.color,
      weekday: L(`NEONHUB.Calendar.WeekdayShort.${weekday(c)}`),
      day: String(c.day).padStart(2, "0"),
      month: L(`NEONHUB.Calendar.MonthShort.${c.month}`),
      year: c.year,
      moon
    };
  },

  weatherContext(c, phase) {
    try {
      const seen = WeatherStore.has(c.id) ? WeatherStore.seen(c, c) : null;
      if (!seen?.actual) return null;
      const w = WeatherView.actual(seen.actual);
      const night = phase === "night" || phase === "dusk";
      return { icon: night && w.icon === "fa-sun" ? "fa-moon" : w.icon, color: w.color, label: w.label, temp: w.short };
    } catch {
      return null;
    }
  },

  async render() {
    if (!game.ready && !this.element) return;
    const show = this.visible && this.state.open;
    if (!show) {
      if (this.element) this.element.hidden = true;
      return;
    }
    const html = await Compat.renderTemplate(`${TEMPLATE_PATH}/calendar/neon-clock.hbs`, this.context());
    // Mid-drag on the time slider: redrawing would take the slider out from under the pointer. Wait for the release.
    if (this.element && this.dragging !== null) {
      this.stale = true;
      return;
    }
    if (!this.element) {
      this.element = document.createElement("section");
      this.element.id = ELEMENT_ID;
      this.element.className = "neon-hub nh-clock";
      this.element.setAttribute("aria-label", L("NEONHUB.NeonClock.Title"));
      this.listen(this.element);
      document.body.append(this.element);
    }
    this.element.hidden = false;
    this.element.dataset.phase = phaseOfDay(this.dragging ?? Clock.minutes, Clock.options);
    this.element.classList.toggle("is-collapsed", this.state.collapsed);
    this.element.innerHTML = html;
    this.place();
  },

  /** The world clock moved: update in place. */
  tick() {
    if (!this.isOpen || this.dragging !== null) return;
    const minutes = Clock.minutes;
    // A new part of the day can change more than the readout (the weather's sun turns to a moon): redraw.
    if (this.element.dataset.phase !== phaseOfDay(minutes, Clock.options)) return this.render();
    this.paint(minutes);
  },

  /** Show a time of day without redrawing: the readout, the marker, the sky. */
  paint(minutes) {
    const el = this.element;
    if (!el) return;
    const options = Clock.options;
    const phase = phaseOfDay(minutes, options);
    const [time, suffix = ""] = formatTime(minutes, options.hour12).split(" ");
    for (const t of el.querySelectorAll(".nh-clock-time")) t.textContent = time;
    for (const s of el.querySelectorAll(".nh-clock-suffix")) s.textContent = suffix;
    for (const i of el.querySelectorAll(".nh-clock-phase-icon")) i.className = `fa-solid ${PHASE_ICON[phase]} nh-clock-phase-icon`;
    const label = el.querySelector(".nh-clock-phase-label");
    if (label) label.textContent = L(`NEONHUB.NeonClock.Phase.${phase}`);
    const root = el.querySelector(".nh-clock-body");
    if (root) root.dataset.phase = phase;
    el.dataset.phase = phase;
    const marker = el.querySelector(".nh-clock-marker");
    if (marker) marker.style.left = `${dayPercent(minutes)}%`;
    const slider = el.querySelector(".nh-clock-slider");
    if (slider && this.dragging === null) slider.value = minutes;
  },

  /** Where it goes: where this user left it, kept on screen; else above the player list. */
  place() {
    const el = this.element;
    if (!el || el.hidden) return;
    const size = { width: el.offsetWidth, height: el.offsetHeight };
    const viewport = { vw: window.innerWidth, vh: window.innerHeight };
    const state = this.state;
    let pos;
    if (state.left !== null && state.top !== null) pos = clampPosition(state, size, viewport);
    else {
      const players = document.getElementById("players")?.getBoundingClientRect();
      pos = defaultPosition(players, size, viewport);
    }
    el.style.left = `${pos.left}px`;
    el.style.top = `${pos.top}px`;
  },

  /* ---------------------------------------- */
  /*  Events                                  */
  /* ---------------------------------------- */

  listen(el) {
    el.addEventListener("click", (event) => {
      const button = event.target.closest("[data-clock]");
      if (!button || el.dataset.dragged) return;
      event.preventDefault();
      this.onAction(button.dataset.clock, button).catch((err) => Notify.warn(err.message));
    });
    el.addEventListener("pointerdown", (event) => this.onPointerDown(event));
    el.addEventListener("input", (event) => {
      if (!event.target.matches(".nh-clock-slider")) return;
      this.dragging = Number(event.target.value);
      this.paint(this.dragging);
    });
    el.addEventListener("change", (event) => {
      if (!event.target.matches(".nh-clock-slider")) return;
      const minutes = Number(event.target.value);
      this.dragging = null;
      this.setTime(minutes).catch((err) => {
        Notify.warn(err.message);
        this.paint(Clock.minutes);
      }).finally(() => this.settle());
    });
    // Let go back where the drag began: no "change" comes, so end the drag here.
    for (const type of ["pointerup", "pointercancel", "focusout"]) {
      el.addEventListener(type, (event) => {
        if (!event.target.matches?.(".nh-clock-slider")) return;
        setTimeout(() => {
          if (this.dragging === null) return;
          this.dragging = null;
          this.paint(Clock.minutes);
          this.settle();
        }, 250); // after any "change", which sets the time itself
      });
    }
  },

  /** A drag is over: draw whatever changed meanwhile. */
  settle() {
    if (!this.stale) return;
    this.stale = false;
    this.render();
  },

  async onAction(action, button) {
    switch (action) {
      case "collapse": return this.collapse(true);
      case "expand": return this.collapse(false);
      case "close": return this.close();
      case "step": return this.advance(Number(button.dataset.minutes) * 60);
      case "skip": return SkipTimeApp.start();
      case "calendar": return game.modules.get(MODULE_ID)?.api?.openCalendar();
      default: return null;
    }
  },

  /** Drag by the grip (or anywhere on the folded bar); a click that didn't move still clicks. */
  onPointerDown(event) {
    const el = this.element;
    if (event.button !== 0 || !el) return;
    const grip = event.target.closest(".nh-clock-grip, .nh-clock-bar");
    if (!grip || event.target.closest("button:not(.nh-clock-bar), input")) return;
    const start = { x: event.clientX, y: event.clientY, left: el.offsetLeft, top: el.offsetTop };
    let moved = false;
    const size = { width: el.offsetWidth, height: el.offsetHeight };
    const onMove = (ev) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      el.classList.add("is-dragging");
      const pos = clampPosition({ left: start.left + dx, top: start.top + dy }, size, { vw: window.innerWidth, vh: window.innerHeight });
      el.style.left = `${pos.left}px`;
      el.style.top = `${pos.top}px`;
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      el.classList.remove("is-dragging");
      if (!moved) return;
      // Swallow the click that follows the drag.
      el.dataset.dragged = "1";
      setTimeout(() => delete el.dataset.dragged, 0);
      this.saveState({ left: el.offsetLeft, top: el.offsetTop });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }
};

