import { MODULE_ID, TEMPLATE_PATH } from "../constants.js";
import { Compat, Notify } from "../compat.js";
import { CalendarStore } from "./cal-store.js";
import { CalendarOps } from "./cal-ops.js";
import { Clock } from "./clock.js";
import { addDays, dayNumber, fromDayNumber, sameDate, weekday, pad } from "./cal-dates.js";
import { dayKey } from "./cal-notes-data.js";
import { planWeather, forecastWeek, lastWeekday, parseKey, offFor, forecastPosted, eraSwitchOff } from "./weather-data.js";
import { reportDay, nextReport, weeklyDue, missingRuns, spanDays, summarise, strangeAhead, keyOf } from "./weather-report.js";
import { WeatherView } from "./weather-view.js";

const { deepClone } = foundry.utils;
const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

export const WEATHER_SETTING = "calendarWeather";
export const WEATHER_OFF_SETTING = "weatherOff";
/** Whether the era's own weather was applied to this world (once, and again when the era becomes the 2070s). */
const WEATHER_ERA_SETTING = "weatherEraApplied";
/** How far ahead weather is kept planned, and how long past days are kept. */
const AHEAD = 35;
const KEEP = 120;

/**
 * Planned weather per calendar, in a world setting:
 * { [calendarId]: { days: { "YYYY-MM-DD": day }, forecast: { issued, days } | null, revealed: [keys],
 *   posted: [keys], reported: key, byHand: key } }
 * posted: the weeks whose forecast card went out; reported: the last day whose morning report is done;
 * byHand: the last day the GM posted themselves, so the morning report doesn't repeat it.
 * The GM plans it; players see today's weather, the week's forecast and any day the GM reveals.
 * As with GM notes, hiding is done in the interface: world settings reach every client.
 */
export const WeatherStore = {
  /** GM writes run one at a time, each on fresh data, so a date change and a new plan can't clobber each other. */
  _ops: Promise.resolve(),

  serial(fn) {
    const job = this._ops.then(fn);
    this._ops = job.catch(() => null);
    return job;
  },

  register() {
    game.settings.register(MODULE_ID, WEATHER_SETTING, {
      scope: "world",
      config: false,
      type: Object,
      default: {},
      onChange: () => Hooks.callAll(`${MODULE_ID}.weatherChanged`)
    });
    game.settings.register(MODULE_ID, WEATHER_OFF_SETTING, {
      scope: "world",
      config: false,
      type: Array,
      default: [],
      onChange: () => Hooks.callAll(`${MODULE_ID}.weatherChanged`)
    });
    game.settings.register(MODULE_ID, WEATHER_ERA_SETTING, { scope: "world", config: false, type: Boolean, default: false });
  },

  /** The GM's saved list of conditions that are off, or null when they never saved one. */
  get savedOff() {
    const world = game.settings.storage?.get("world");
    if (world?.getSetting && !world.getSetting(`${MODULE_ID}.${WEATHER_OFF_SETTING}`)) return null;
    return [...(game.settings.get(MODULE_ID, WEATHER_OFF_SETTING) ?? [])];
  },

  /**
   * Active GM: in a 2070s world, switch Radioactive Windstorms and Blood Rain off where the saved list still
   * has them on. Once per world, and again whenever the Lifestyle era is changed to the 2070s (`again`);
   * the GM can tick them back in the Weather window. Days already planned keep their weather.
   */
  async applyEra({ again = false } = {}) {
    if (!game.user.isGM || Compat.activeGM?.id !== game.user.id) return false;
    const done = !again && game.settings.get(MODULE_ID, WEATHER_ERA_SETTING);
    const off = eraSwitchOff(this.savedOff, game.settings.get(MODULE_ID, "lifestyleEra"), done);
    if (!done) await game.settings.set(MODULE_ID, WEATHER_ERA_SETTING, true);
    if (!off) return false;
    await this.setOff(off);
    Notify.info(L("NEONHUB.Weather.EraOff"));
    return true;
  },

  all() {
    try {
      return game.settings.get(MODULE_ID, WEATHER_SETTING) ?? {};
    } catch {
      return {};
    }
  },

  /** Weather of one calendar. */
  of(calendarId) {
    const raw = this.all()[calendarId] ?? {};
    return { days: raw.days ?? {}, forecast: raw.forecast ?? null, revealed: raw.revealed ?? [], posted: raw.posted ?? [], reported: raw.reported ?? null, byHand: raw.byHand ?? null };
  },

  /**
   * Condition keys that are off. Until the GM saves a choice in the Weather window, a 2070s game (the world's
   * Lifestyle era) has no Radioactive Windstorms or Blood Rain: they're gone by then.
   */
  get off() {
    try {
      return offFor(this.savedOff, game.settings.get(MODULE_ID, "lifestyleEra"));
    } catch {
      return [];
    }
  },

  async setOff(keys) {
    await game.settings.set(MODULE_ID, WEATHER_OFF_SETTING, [...new Set(keys)]);
  },

  has(calendarId) {
    return Object.keys(this.of(calendarId).days).length > 0;
  },

  /* ---------------------------------------- */
  /*  What a viewer sees                      */
  /* ---------------------------------------- */

  /**
   * A day's weather as this user sees it: { actual } for the GM, today, past days and days the
   * GM revealed; { forecast } for days in the current forecast; null otherwise.
   */
  seen(calendar, date, user = game.user) {
    const data = this.of(calendar.id);
    const key = dayKey(date);
    const actual = data.days[key] ?? null;
    const offset = dayNumber(date) - dayNumber(calendar);
    if (user.isGM || offset <= 0 || data.revealed.includes(key)) return actual ? { actual, key } : null;
    const forecast = data.forecast?.days.find((d) => d.key === key && !d.unknown);
    return forecast ? { forecast, key } : null;
  },

  /* ---------------------------------------- */
  /*  Writing (GM)                            */
  /* ---------------------------------------- */

  async _write(calendarId, change) {
    if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
    const all = deepClone(this.all());
    const current = all[calendarId] ?? { days: {}, forecast: null, revealed: [] };
    all[calendarId] = { ...current, ...change(deepClone(current)) };
    await game.settings.set(MODULE_ID, WEATHER_SETTING, all);
  },

  /** GM: plan `count` days of weather from a date, replacing what was planned there. */
  plan(calendarId, from, count) {
    return this.serial(() => this._plan(calendarId, from, count));
  },

  async _plan(calendarId, from, count) {
    const { calendar, due } = await this._now(calendarId);
    if (!calendar) return;
    const before = this.of(calendarId).days[dayKey(addDays(from, -1))] ?? null;
    const planned = planWeather(from, count, { off: this.off, before });
    // Reports start from here: days already reported and then wound back have new weather, so they're news again.
    await this._write(calendarId, (w) => ({
      days: this._prune({ ...w.days, ...planned }, calendar),
      reported: keyOf(due),
      posted: (w.posted ?? []).filter((k) => k <= keyOf(due))
    }));
    // A new plan makes the current forecast stale: issue it again, quietly.
    await this._issue(calendar, { force: true });
  },

  /** GM: forget a calendar's weather. */
  clear(calendarId) {
    return this.serial(async () => {
      if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
      const all = deepClone(this.all());
      delete all[calendarId];
      await game.settings.set(MODULE_ID, WEATHER_SETTING, all);
    });
  },

  /** GM: show a day's full weather to players (or hide it again). */
  reveal(calendarId, key, shown) {
    return this.serial(() => this._write(calendarId, (w) => {
      const set = new Set(w.revealed);
      if (shown) set.add(key);
      else set.delete(key);
      return { revealed: [...set] };
    }));
  },

  _prune(days, calendar) {
    const oldest = dayNumber(calendar) - KEEP;
    return Object.fromEntries(Object.entries(days).filter(([k]) => dayNumber(parseKey(k)) >= oldest));
  },

  /**
   * Where a calendar stands: its date, the time of day (null if it doesn't follow a clock), and the latest day
   * whose morning report is due. Waits for calendars still being moved by the clock, so the two always match.
   */
  async _now(calendarId) {
    await Clock.settled();
    const calendar = CalendarStore.get(calendarId);
    if (!calendar) return { calendar: null };
    const minutes = calendar.clock && Clock.running ? Clock.minutes : null;
    return { calendar, minutes, due: reportDay(dayNumber(calendar), minutes, calendar.weather.reportHour) };
  },

  /**
   * Active GM, when a calendar's date or the world clock changes: keep its weather planned ahead, issue the
   * week's forecast when its forecast day comes round, and post the morning report when its hour has passed.
   */
  maintain() {
    if (!game.user.isGM || Compat.activeGM?.id !== game.user.id) return Promise.resolve();
    return this.serial(() => this._maintain());
  },

  async _maintain() {
    for (const { id, name } of CalendarStore.all()) {
      if (!this.has(id)) continue;
      try {
        const now = await this._now(id);
        if (!now.calendar) continue;
        if (now.calendar.weather.auto) await this._extend(now);
        await this._issue(now.calendar);
        await this._report(now);
      } catch (err) {
        console.error(`${MODULE_ID} | weather for ${name} failed`, err);
      }
    }
  },

  /** The last day reported, as a day number, or null. */
  _mark(data) {
    return data.reported ? dayNumber(parseKey(data.reported)) : null;
  },

  /** Plan any missing days up to AHEAD days on, from today or from the first day skipped since the last report. */
  async _extend({ calendar, due }) {
    const data = this.of(calendar.id);
    const today = dayNumber(calendar);
    const since = nextReport(this._mark(data), due).span?.from ?? today;
    const from = Math.min(today, Math.max(since, today - KEEP + 1));
    const last = Object.keys(data.days).sort().at(-1);
    const planned = last && dayNumber(parseKey(last)) >= today + AHEAD - 7;
    if (planned && !missingRuns(data.days, from, today).length) return;
    const days = { ...data.days };
    for (const run of missingRuns(days, from, today + AHEAD)) {
      Object.assign(days, planWeather(fromDayNumber(run.from), run.count, { off: this.off, before: days[keyOf(run.from - 1)] ?? null }));
    }
    await this._write(calendar.id, () => ({ days: this._prune(days, calendar) }));
  },

  /**
   * Issue the week's forecast if it's due: on the latest forecast day on or before today. Its chat card goes out
   * with the morning report.
   * @param {object} options - force: issue again even if done
   */
  issue(calendar, options = {}) {
    return this.serial(() => this._issue(calendar, options));
  },

  async _issue(calendar, { force = false } = {}) {
    const fd = calendar.weather.forecastDay;
    const data = this.of(calendar.id);
    if (fd < 0) {
      if (data.forecast) await this._write(calendar.id, () => ({ forecast: null }));
      return null;
    }
    const issued = lastWeekday(calendar, fd);
    if (!force && data.forecast?.issued === dayKey(issued)) return data.forecast;
    const week = forecastWeek(issued, data.days, { off: this.off });
    await this._write(calendar.id, () => ({ forecast: week }));
    return week;
  },

  /* ---------------------------------------- */
  /*  Chat cards                              */
  /* ---------------------------------------- */

  /**
   * The morning report, if one is due: the week's forecast when its day has come, then today's forecast, or one
   * card for all the days when more than one went by. What's reported is saved before it's posted, and also when
   * the cards are switched off, so nothing is posted twice or comes late.
   */
  async _report({ calendar, minutes, due }) {
    const data = this.of(calendar.id);
    const { mark, span } = nextReport(this._mark(data), due);
    if (keyOf(mark) === data.reported) return;
    const { chat, daily, forecastDay } = calendar.weather;
    const week = chat ? weeklyDue(span, forecastDay) : null;
    // One card a week, and only for the forecast in force: before the report hour on a new forecast day, last week's is stale.
    const sent = week && data.forecast?.issued === week ? forecastPosted(data.posted, week) : null;
    await this._write(calendar.id, () => ({ reported: keyOf(mark), ...(sent ? { posted: sent.posted } : {}) }));
    if (!span) return;
    if (sent && !sent.already) await this.postForecast(calendar, data.forecast, { from: dayKey(calendar) });
    if (!daily) return;
    const today = dayNumber(calendar);
    if (span.from < span.to || span.to !== today) await this._postSpan(calendar, span);
    else if (data.byHand !== keyOf(today)) await this._postToday(calendar, minutes);
  },

  /** Post a card: to everyone, or whispered to the calendar's players and the GMs. */
  _post(calendar, type, content) {
    return ChatMessage.create({
      content,
      speaker: { alias: L("NEONHUB.Weather.Service") },
      whisper: calendar.weather.audience === "players" ? CalendarOps.audience(calendar) : [],
      flags: { [MODULE_ID]: { weatherCard: type, calendar: calendar.id } }
    });
  },

  async _postToday(calendar, minutes) {
    const { days } = this.of(calendar.id);
    const day = days[dayKey(calendar)];
    if (!day) return null;
    const hour = calendar.weather.reportHour;
    const ahead = strangeAhead(day, days[dayKey(addDays(calendar, 1))], minutes, hour);
    const content = await Compat.renderTemplate(`${TEMPLATE_PATH}/calendar/daily-card.hbs`, {
      name: calendar.name,
      color: calendar.color,
      date: WeatherView.longDate(calendar),
      until: minutes !== null && hour ? L("NEONHUB.Weather.Until", { time: WeatherView.time(hour * 60) }) : null,
      day: WeatherView.actual(day),
      hazards: WeatherView.hazards(day, ahead)
    });
    return this._post(calendar, "daily", content);
  },

  async _postSpan(calendar, { from, to }) {
    const today = dayNumber(calendar);
    const { rows, earlier, first: start } = spanDays(this.of(calendar.id).days, { from: Math.max(from, today - KEEP + 1), to: Math.min(to, today) });
    if (!rows.length) return null;
    const first = fromDayNumber(start);
    const last = fromDayNumber(rows.at(-1).n);
    const content = await Compat.renderTemplate(`${TEMPLATE_PATH}/calendar/span-card.hbs`, {
      name: calendar.name,
      color: calendar.color,
      range: sameDate(first, last) ? WeatherView.longDate(last) : `${WeatherView.longDate(first)} – ${WeatherView.longDate(last)}`,
      earlier: WeatherView.summary(summarise(earlier)),
      days: rows.map(({ n, day }) => ({ ...WeatherView.actual(day), date: WeatherView.rowDate(fromDayNumber(n)), today: n === today, hazards: WeatherView.hazards(day) }))
    });
    return this._post(calendar, "span", content);
  },

  /** GM: post today's forecast now. The morning report doesn't repeat it. Null if today has no weather. */
  postToday(calendarId) {
    return this.serial(async () => {
      const now = await this._now(calendarId);
      if (!now.calendar || !this.has(calendarId)) return null;
      if (now.calendar.weather.auto) await this._extend(now);
      const message = await this._postToday(now.calendar, now.minutes);
      if (message) await this._write(calendarId, () => ({ byHand: dayKey(now.calendar) }));
      return message;
    });
  },

  /** GM: post the weather of a run of days on one card, up to the calendar's date. Null if none of them has weather. */
  postSpan(calendarId, from, to = null) {
    return this.serial(async () => {
      const { calendar } = await this._now(calendarId);
      return calendar ? this._postSpan(calendar, { from: dayNumber(from), to: dayNumber(to ?? calendar) }) : null;
    });
  },

  /** The week's forecast as a chat card; `from` (a day's key) leaves out days that have already gone by. */
  async postForecast(calendar, week = this.of(calendar.id).forecast, { from = "" } = {}) {
    const ahead = week?.days.filter((d) => !d.unknown && d.key >= from) ?? [];
    if (!ahead.length) return null;
    const issued = parseKey(week.issued);
    const content = await Compat.renderTemplate(`${TEMPLATE_PATH}/calendar/forecast-card.hbs`, {
      name: calendar.name,
      color: calendar.color,
      issued: `${L(`NEONHUB.Calendar.Weekday.${weekday(issued)}`)} ${pad(issued.day)}.${pad(issued.month)}`,
      days: ahead.map((d) => ({ ...WeatherView.forecast(d), date: WeatherView.shortDate(parseKey(d.key)) }))
    });
    return this._post(calendar, "weekly", content);
  }
};
