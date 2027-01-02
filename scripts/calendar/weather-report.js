/**
 * When the weather report goes out and which days it covers. A report is due once a day, at the calendar's
 * morning report hour; a calendar remembers the last day it reported, so what's due is worked out from where
 * time stands now, whatever moved it and however far.
 *
 * Plain functions on day numbers (see cal-dates.js), no Foundry, so they can be tested.
 */
import { dayNumber, fromDayNumber } from "./cal-dates.js";
import { dayKey } from "./cal-notes-data.js";
import { lastWeekday } from "./weather-data.js";

/** The report goes out at six in the morning unless the GM picks another hour. */
export const REPORT_HOUR = 6;
/** Days listed one by one on a card for a stretch of time; earlier ones are summed up in a line. */
export const MAX_ROWS = 14;
/** Moving a calendar further than this, either way, is setting a new date, not time passing. */
export const REDATE_DAYS = 366;

export const keyOf = (n) => dayKey(fromDayNumber(n));

/**
 * The latest day whose report time has come.
 * @param {number} today - the calendar's day
 * @param {number|null} minutes - the time of day, or null for a calendar that doesn't follow the clock:
 *   its days have no hours, so its report is due as soon as the date changes
 * @param {number} hour - the report hour
 */
export function reportDay(today, minutes, hour = REPORT_HOUR) {
  return minutes === null || minutes >= hour * 60 ? today : today - 1;
}

/**
 * What to report, given the last day reported and the latest day due.
 * The mark only moves forward, so time wound back and on again isn't reported twice. With no mark yet
 * (weather just planned, or a world from before daily reports) it starts from now, without a report.
 * @returns {{ mark: number, span: { from: number, to: number }|null }}
 */
export function nextReport(mark, due) {
  if (!Number.isInteger(mark)) return { mark: due, span: null };
  if (mark - due > REDATE_DAYS) return { mark: due, span: null };
  if (due <= mark) return { mark, span: null };
  return { mark: due, span: { from: due - mark > REDATE_DAYS ? due : mark + 1, to: due } };
}

/** The forecast day whose weekly card is due in a span: the latest one only, or null. */
export function weeklyDue(span, forecastDay) {
  if (!span || !(forecastDay >= 0)) return null;
  const n = dayNumber(lastWeekday(fromDayNumber(span.to), forecastDay));
  return n >= span.from ? keyOf(n) : null;
}

/** Runs of days without weather between two days, both included: [{ from, count }]. */
export function missingRuns(days, from, to) {
  const runs = [];
  for (let n = from; n <= to; n++) {
    if (days[keyOf(n)]) continue;
    const last = runs.at(-1);
    if (last && last.from + last.count === n) last.count++;
    else runs.push({ from: n, count: 1 });
  }
  return runs;
}

/**
 * A span's days that have weather, oldest first: the latest `max` to list, and those before them to sum up.
 * @returns {{ rows: { n: number, key: string, day: object }[], earlier: object[], first: number|null }}
 */
export function spanDays(days, { from, to }, max = MAX_ROWS) {
  const all = [];
  for (let n = from; n <= to; n++) {
    const key = keyOf(n);
    if (days[key]) all.push({ n, key, day: days[key] });
  }
  const cut = Math.max(0, all.length - max);
  return { rows: all.slice(cut), earlier: all.slice(0, cut).map((d) => d.day), first: all[0]?.n ?? null };
}

/** Days in a nutshell: the most common sky, and how often each strange condition came (one that lasts days counts once). */
export function summarise(days) {
  if (!days.length) return null;
  const skies = new Map();
  const strange = new Map();
  const events = new Set();
  const add = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  for (const d of days) {
    add(skies, d.cond);
    if (d.strange) add(strange, d.strange.key);
    if (d.event && !events.has(d.event.id)) {
      events.add(d.event.id);
      add(strange, d.event.key);
    }
  }
  const byCount = (map) => [...map].sort((a, b) => b[1] - a[1]);
  return { count: days.length, sky: byCount(skies)[0][0], strange: byCount(strange).map(([key, times]) => ({ key, times })) };
}

/**
 * Short strange weather from now until the next morning report: today's, and tomorrow's if it comes before then.
 * @param {number|null} minutes - the time of day (null: no clock, so the day as a whole)
 * @returns {{ strange: object, when: "earlier"|"today"|"overnight" }[]} earlier: it's already over
 */
export function strangeAhead(today, tomorrow, minutes, hour = REPORT_HOUR) {
  const out = [];
  if (today?.strange) out.push({ strange: today.strange, when: minutes !== null && today.strange.start + today.strange.minutes <= minutes ? "earlier" : "today" });
  if (minutes !== null && tomorrow?.strange && tomorrow.strange.start < hour * 60) out.push({ strange: tomorrow.strange, when: "overnight" });
  return out;
}
