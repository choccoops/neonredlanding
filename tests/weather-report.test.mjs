import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

/* A small Foundry: world settings, chat, and a world clock that tells its listeners. */
let n = 0;
const settings = new Map();
const chat = [];
const hooks = {};
const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
const en = new Map(flat(JSON.parse(await readFile(new URL("../lang/en.json", import.meta.url), "utf8"))));
globalThis.foundry = {
  utils: { deepClone: (o) => structuredClone(o), randomID: () => `id${++n}` },
  applications: { handlebars: { renderTemplate: async (path, data) => JSON.stringify({ card: path.split("/").at(-1), ...data }) } }
};
globalThis.Handlebars = { escapeExpression: (s) => String(s) };
globalThis.Hooks = {
  on: (name, fn) => (hooks[name] ??= []).push(fn),
  once() {},
  callAll: (name, ...args) => { for (const fn of hooks[name] ?? []) fn(...args); }
};
globalThis.ChatMessage = { create: async (data) => { chat.push({ ...data, ...JSON.parse(data.content) }); return data; } };
globalThis.ui = { notifications: { info() {}, warn() {}, error() {} } };
const gm = { id: "gm", isGM: true, active: true };
const users = [gm, { id: "p1", isGM: false, active: true }];
users.activeGM = gm;
globalThis.game = {
  user: gm,
  users,
  actors: [],
  system: { id: "cyberpunk-red-core" },
  modules: new Map(),
  i18n: {
    localize: (k) => en.get(k) ?? k,
    format: (k, d) => (en.get(k) ?? k).replace(/\{(\w+)\}/g, (_, x) => d[x])
  },
  settings: {
    get: (m, k) => { if (!settings.has(k)) throw new Error(`no ${k}`); return settings.get(k); },
    set: async (m, k, v) => {
      await null;
      settings.set(k, structuredClone(v));
      if (k === "calendars") Hooks.callAll("cpr-neon-hub.calendarChanged", v.list);
    }
  },
  time: {
    worldTime: 0,
    async advance(s) {
      await null;
      this.worldTime += s;
      Hooks.callAll("updateWorldTime", this.worldTime, s);
    }
  }
};

const R = await import("../scripts/calendar/weather-report.js");
const { dayNumber, fromDayNumber } = await import("../scripts/calendar/cal-dates.js");
const { planWeather } = await import("../scripts/calendar/weather-data.js");
const { Clock } = await import("../scripts/calendar/clock.js");
const { CalendarStore } = await import("../scripts/calendar/cal-store.js");
const { CalendarOps } = await import("../scripts/calendar/cal-ops.js");
const { WeatherStore } = await import("../scripts/calendar/weather-store.js");

// As main.js wires it, with the world clock's listener there before the calendars'.
Hooks.on("updateWorldTime", () => WeatherStore.maintain());
Hooks.on("cpr-neon-hub.calendarChanged", () => WeatherStore.maintain());
Clock.init();
const rest = async () => { for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r)); await Clock.settled(); await WeatherStore._ops; } };
const HOUR = 3600;
const DAY = 24 * HOUR;
/** Advance the world clock and hand back the cards it brought. */
async function pass(seconds) {
  chat.length = 0;
  await game.time.advance(seconds);
  await rest();
  return [...chat];
}
const kinds = (cards) => cards.map((c) => c.flags["cpr-neon-hub"].weatherCard);

// 2045-03-07 is a Tuesday; the forecast day is Monday.
async function setup(calendar = {}, { hour = 12, plan = 42 } = {}) {
  settings.clear();
  settings.set("neonClockMode", "replace");
  settings.set("lifestyleEra", "2045");
  settings.set("weatherOff", []);
  settings.set("calendarWeather", {});
  settings.set("headquarters", {});
  settings.set("calendars", { list: [{ id: "c", name: "Crew", year: 2045, month: 3, day: 7, players: ["p1"], rentDay: 31, ...calendar }] });
  game.time.worldTime = hour * HOUR;
  if (plan) await WeatherStore.plan("c", CalendarStore.get("c"), plan);
  await rest();
  chat.length = 0;
}
beforeEach(() => setup());

test("a report is due once its hour has passed; a calendar without a clock reports by date", () => {
  assert.equal(R.reportDay(100, 359, 6), 99);
  assert.equal(R.reportDay(100, 360, 6), 100);
  assert.equal(R.reportDay(100, 0, 0), 100);
  assert.equal(R.reportDay(100, null, 6), 100);
});

test("the mark only moves on: no repeats, no rewinds, and a new date isn't time passing", () => {
  assert.deepEqual(R.nextReport(null, 100), { mark: 100, span: null }, "a fresh start is quiet");
  assert.deepEqual(R.nextReport(99, 100), { mark: 100, span: { from: 100, to: 100 } });
  assert.deepEqual(R.nextReport(95, 100), { mark: 100, span: { from: 96, to: 100 } });
  assert.deepEqual(R.nextReport(100, 100), { mark: 100, span: null });
  assert.deepEqual(R.nextReport(100, 60), { mark: 100, span: null });
  assert.deepEqual(R.nextReport(1000, 100), { mark: 100, span: null }, "back more than a year: start again from there");
  assert.deepEqual(R.nextReport(100, 12000), { mark: 12000, span: { from: 12000, to: 12000 } }, "on by decades: just the day");
});

test("a span owes at most its latest weekly forecast", () => {
  const day = (d) => dayNumber({ year: 2045, month: 3, day: d });
  assert.equal(R.weeklyDue({ from: day(7), to: day(12) }, 1), null);
  assert.equal(R.weeklyDue({ from: day(7), to: day(13) }, 1), "2045-03-13");
  assert.equal(R.weeklyDue({ from: day(7), to: day(30) }, 1), "2045-03-27");
  assert.equal(R.weeklyDue({ from: day(7), to: day(30) }, -1), null);
  assert.equal(R.weeklyDue(null, 1), null);
});

test("long spans list the latest days and sum up the rest", () => {
  const from = { year: 2045, month: 3, day: 1 };
  const a = dayNumber(from);
  const days = planWeather(from, 37);
  const { rows, earlier, first } = R.spanDays(days, { from: a, to: a + 36 });
  assert.equal(rows.length, 14);
  assert.equal(earlier.length, 23);
  assert.equal(first, a);
  assert.equal(rows.at(-1).n, a + 36, "the day it is now is always listed");
  assert.deepEqual(R.missingRuns({ [R.keyOf(a + 2)]: {} }, a, a + 4), [{ from: a, count: 2 }, { from: a + 3, count: 2 }]);
  assert.deepEqual(R.spanDays({}, { from: a, to: a + 3 }), { rows: [], earlier: [], first: null });
});

test("the summary: the usual sky, short events each, lasting ones once", () => {
  const flood = (day) => ({ cond: "overcast", event: { key: "flooding", id: "f", day, of: 3 } });
  const acid = { cond: "clear", strange: { key: "acidRain" } };
  assert.deepEqual(R.summarise([flood(1), flood(2), flood(3), acid, acid]), {
    count: 5, sky: "overcast", strange: [{ key: "acidRain", times: 2 }, { key: "flooding", times: 1 }]
  });
  assert.equal(R.summarise([]), null);
});

test("strange weather until the next report: over, to come, and before tomorrow's", () => {
  const at = (start, minutes) => ({ strange: { key: "acidRain", start, minutes } });
  assert.deepEqual(R.strangeAhead(at(60, 120), at(300, 60), 360, 6).map((x) => x.when), ["earlier", "overnight"]);
  assert.deepEqual(R.strangeAhead(at(300, 120), at(600, 60), 360, 6).map((x) => x.when), ["today"], "still going on; tomorrow's is tomorrow's news");
  assert.deepEqual(R.strangeAhead(at(60, 60), at(60, 60), null, 6).map((x) => x.when), ["today"]);
  assert.deepEqual(R.strangeAhead({}, undefined, 360, 6), []);
});

test("weather settings: public and daily by default, daily off where posting was off", () => {
  const w = (weather) => CalendarStore.normalize({ weather }).weather;
  assert.deepEqual(w(undefined), { forecastDay: 1, auto: true, chat: true, daily: true, reportHour: 6, audience: "public" });
  assert.equal(w({ chat: false }).daily, false);
  assert.equal(w({ chat: false, daily: true }).daily, true);
  assert.equal(w({ reportHour: 24 }).reportHour, 6);
  assert.equal(w({ reportHour: 0 }).reportHour, 0);
  assert.equal(w({ audience: "players" }).audience, "players");
});

test("a card when the morning comes, not at midnight, and not again", async () => {
  assert.deepEqual(kinds(await pass(13 * HOUR)), [], "01:00, past midnight");
  const cards = await pass(5 * HOUR);
  assert.deepEqual(kinds(cards), ["daily"], "06:00");
  assert.deepEqual(cards[0].whisper, [], "for everyone, though the calendar has a player");
  assert.equal(cards[0].date, "Wednesday, March 8, 2045");
  assert.equal(cards[0].until, "until 06:00 tomorrow");
  assert.deepEqual(kinds(await pass(HOUR)), []);
  assert.deepEqual(kinds(await pass(-10 * HOUR)), [], "back over the hour");
  assert.deepEqual(kinds(await pass(10 * HOUR)), [], "and on again");
});

test("the weekly forecast goes out on its morning, just before the day's", async () => {
  await pass(5 * DAY);
  assert.deepEqual(kinds(await pass(13 * HOUR)), [], "Monday 01:00");
  assert.equal(WeatherStore.of("c").forecast.issued, "2045-03-13", "on the calendar from midnight");
  const cards = await pass(5 * HOUR);
  assert.deepEqual(kinds(cards), ["weekly", "daily"]);
  assert.deepEqual(cards[0].whisper, []);
});

test("days that go by together share a card, with at most one weekly forecast", async () => {
  const [weekly, span, ...more] = await pass(23 * DAY);
  assert.deepEqual(kinds([weekly, span, ...more]), ["weekly", "span"]);
  assert.equal(weekly.issued, "Monday 27.03");
  assert.equal(weekly.days[0].date.day, 30, "days gone by are left out");
  assert.equal(span.days.length, 14);
  assert.equal(span.range, "Wednesday, March 8, 2045 – Thursday, March 30, 2045");
  assert.match(span.earlier, /^9 earlier days: mostly /);
  assert.deepEqual(span.days.map((d) => d.today), [...Array(13).fill(false), true]);
});

test("a skip past the planned days fills them in, and the calendar keeps what the card says", async () => {
  await setup({}, { plan: 10 });
  const cards = await pass(60 * DAY);
  const span = cards.at(-1);
  assert.equal(span.days.length, 14);
  assert.match(span.earlier, /^46 earlier days/);
  const { days } = WeatherStore.of("c");
  const a = dayNumber({ year: 2045, month: 3, day: 7 });
  assert.deepEqual(R.missingRuns(days, a, a + 60 + 28), []);
  const { WeatherView } = await import("../scripts/calendar/weather-view.js");
  assert.deepEqual(span.days.map((d) => d.temp), span.days.map((d, i) => WeatherView.actual(days[R.keyOf(a + 47 + i)]).temp));
});

test("forward, back and forward again repeats nothing", async () => {
  await pass(5 * DAY);
  assert.deepEqual(kinds(await pass(-3 * DAY)), []);
  assert.deepEqual(kinds(await pass(3 * DAY)), []);
  assert.deepEqual(kinds(await pass(DAY)), ["weekly", "daily"]);
  await pass(-3 * DAY);
  assert.equal((await pass(5 * DAY)).at(-1).days.length, 2, "only the days it hadn't told");
});

test("a skip that lands before the hour tells the days gone by, and the morning its own", async () => {
  const [card] = await pass(2 * DAY + 14 * HOUR); // Friday 02:00
  assert.equal(card.card, "span-card.hbs");
  assert.deepEqual(card.days.map((d) => d.today), [false, false]);
  assert.deepEqual(kinds(await pass(4 * HOUR)), ["daily"]);
});

test("several calendars each report once, however the clock moves them", async () => {
  const list = [
    { id: "c", name: "Crew", year: 2045, month: 3, day: 7, weather: { audience: "players" }, players: ["p1"] },
    { id: "d", name: "Others", year: 2045, month: 6, day: 1, weather: { audience: "players" } }
  ];
  await setup({}, { hour: 5, plan: 0 });
  settings.set("calendars", { list });
  for (const c of list) await WeatherStore.plan(c.id, c, 42);
  const cards = await pass(5 * DAY + 2 * HOUR); // 05:00 to 07:00, five days on: both dates move after the clock has
  const daily = cards.filter((c) => c.card === "span-card.hbs");
  assert.deepEqual(daily.map((c) => c.days.length), [6, 6]);
  assert.deepEqual(daily.map((c) => c.whisper), [["p1", "gm"], []], "whispered to its players; no players, everyone");
});

test("a calendar that keeps its own date reports when the date changes", async () => {
  await setup({ clock: false }, { hour: 1 });
  assert.deepEqual(kinds(await pass(3 * DAY)), []);
  await CalendarOps.shift("c", { days: 1 });
  await rest();
  assert.deepEqual(kinds(chat), ["daily"]);
  assert.equal(chat[0].until, null);
});

test("nothing posts with the cards off, without weather, or from another GM's client; nothing comes late", async () => {
  await setup({ weather: { chat: false } });
  assert.deepEqual(kinds(await pass(8 * DAY)), []);
  await CalendarStore.update("c", { weather: { chat: true, daily: true } });
  await rest();
  assert.deepEqual(kinds(chat), []);
  assert.deepEqual(kinds(await pass(DAY)), ["daily"]);

  await setup({}, { plan: 0 });
  assert.deepEqual(kinds(await pass(3 * DAY)), []);

  await setup({ weather: { auto: false } }, { plan: 2 });
  assert.deepEqual(kinds(await pass(DAY)), ["daily"]);
  assert.deepEqual(kinds(await pass(DAY)), [], "past the last planned day");

  await setup();
  users.activeGM = { id: "gm2" };
  try {
    assert.deepEqual(kinds(await pass(DAY)), []);
  } finally {
    users.activeGM = gm;
  }
});

test("posting by hand: today's isn't repeated in the morning, and a span stops at today", async () => {
  await pass(5 * DAY + 14 * HOUR); // Monday 02:00
  chat.length = 0;
  assert.ok(await WeatherStore.postToday("c"));
  assert.deepEqual(kinds(chat), ["daily"]);
  assert.deepEqual(kinds(await pass(4 * HOUR)), ["weekly"]);
  chat.length = 0;
  await WeatherStore.postSpan("c", { year: 2045, month: 3, day: 10 }, { year: 2045, month: 3, day: 20 });
  assert.deepEqual(chat[0].days.map((d) => d.date), ["Fri 10.03", "Sat 11.03", "Sun 12.03", "Mon 13.03"]);
  assert.equal(await WeatherStore.postSpan("c", fromDayNumber(0), fromDayNumber(3)), null);
});
