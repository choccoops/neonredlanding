import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { rentDaysDue, RENT_MEMORY } from "../scripts/calendar/cal-dates.js";
import { mergeGigDraft, mergeScreamDraft, normalizeGig, normalizeScreamsheet } from "../scripts/journal/journal-data.js";

const D = (year, month, day) => ({ year, month, day });

test("rent days: a step back over rent day and forward again starts the month once", () => {
  // 30 Oct -> 2 Nov starts November.
  const first = rentDaysDue(D(2070, 10, 30), D(2070, 11, 2), 1, null);
  assert.equal(first.crossed, 1);
  // Back to 30 Oct: nothing, and November is remembered.
  const back = rentDaysDue(D(2070, 11, 2), D(2070, 10, 30), 1, first.mark);
  assert.equal(back.crossed, 0);
  assert.equal(back.mark, first.mark);
  // Forward to 2 Nov again: November isn't started a second time.
  const again = rentDaysDue(D(2070, 10, 30), D(2070, 11, 2), 1, back.mark);
  assert.equal(again.crossed, 0);
  // On into December: one new month.
  const on = rentDaysDue(D(2070, 11, 2), D(2070, 12, 5), 1, again.mark);
  assert.equal(on.crossed, 1);
  assert.equal(on.mark, first.mark + 1);
});

test("rent days: jumping far past the mark starts only the months not yet started", () => {
  const first = rentDaysDue(D(2070, 1, 10), D(2070, 4, 10), 1, null);
  assert.equal(first.crossed, 3);
  const back = rentDaysDue(D(2070, 4, 10), D(2070, 2, 10), 1, first.mark);
  const on = rentDaysDue(D(2070, 2, 10), D(2070, 6, 10), 1, back.mark);
  assert.equal(on.crossed, 2, "May and June; March and April were already started");
});

test("rent days: going back more than a year re-dates the calendar and forgets the mark", () => {
  const first = rentDaysDue(D(2075, 1, 10), D(2075, 3, 10), 1, null);
  const redated = rentDaysDue(D(2075, 3, 10), D(2070, 1, 10), 1, first.mark);
  assert.equal(redated.crossed, 0);
  assert.ok(first.mark - redated.mark > RENT_MEMORY);
  const on = rentDaysDue(D(2070, 1, 10), D(2070, 2, 10), 1, redated.mark);
  assert.equal(on.crossed, 1, "rent days run again from the new date");
});

test("rent days: without a mark it's the plain count, and the rent day is respected", () => {
  assert.equal(rentDaysDue(D(2045, 10, 15), D(2046, 1, 20), 1).crossed, 3);
  assert.equal(rentDaysDue(D(2045, 3, 10), D(2045, 3, 20), 15).crossed, 1);
  assert.equal(rentDaysDue(D(2045, 12, 5), D(2045, 10, 5), 1).crossed, 0);
});

test("a gig saved from a stale edit window keeps what the Journal did meanwhile", () => {
  const base = normalizeGig({
    status: "found", client: "Wakako",
    objectives: [{ id: "o1", text: "Get in", state: "open" }, { id: "o2", text: "Get out", state: "open" }],
    rewards: [{ id: "r1", kind: "eddies", amount: 500, split: "each" }]
  });
  // The window opened here. Then the Journal: objective ticked, gig completed and paid out.
  const live = normalizeGig({
    ...base, status: "completed", dates: { completed: "14 Mar 2070" }, payout: { at: 5, by: "GM", date: "14 Mar 2070" },
    objectives: [{ id: "o1", text: "Get in", state: "done" }, { id: "o2", text: "Get out", state: "open" }],
    rewards: [{ id: "r1", kind: "eddies", amount: 500, split: "each", paid: true, paidTo: "V, Jackie" }]
  });
  // The form still holds the old state; the GM fixed the client's name and failed the second objective.
  const draft = { ...base, client: "Wakako Okada", objectives: [{ id: "o1", text: "Get in", state: "open" }, { id: "o2", text: "Get out", state: "failed" }] };
  const saved = mergeGigDraft(live, draft, base);
  assert.equal(saved.client, "Wakako Okada");
  assert.equal(saved.status, "completed");
  assert.equal(saved.dates.completed, "14 Mar 2070");
  assert.equal(saved.payout.by, "GM");
  assert.equal(saved.rewards[0].paid, true, "a paid reward stays paid: no second payout");
  assert.equal(saved.rewards[0].paidTo, "V, Jackie");
  assert.equal(saved.objectives[0].state, "done", "untouched in the form: keeps what the Journal set");
  assert.equal(saved.objectives[1].state, "failed", "changed in the form: the form wins");
});

test("a gig's new reward row can't arrive already paid", () => {
  const live = normalizeGig({ status: "active", rewards: [] });
  const saved = mergeGigDraft(live, { rewards: [{ id: "new", kind: "eddies", amount: 100, paid: true, paidTo: "V" }] }, live);
  assert.equal(saved.rewards[0].paid, false);
});

test("a screamsheet saved from a stale edit window stays published and keeps rolled stories", () => {
  const base = normalizeScreamsheet({ masthead: "NC Wire", stories: [{ id: "s1", headline: "Old news", body: "…" }] });
  const live = normalizeScreamsheet({ ...base, published: true, publishedAt: 77, stories: [...base.stories, { id: "s2", headline: "Rolled", body: "…" }] });
  const saved = mergeScreamDraft(live, { ...base, masthead: "Night City Wire", stories: [{ id: "s1", headline: "Old news, edited", body: "…" }] }, base);
  assert.equal(saved.masthead, "Night City Wire");
  assert.equal(saved.published, true, "not un-published, so it isn't sent out twice");
  assert.equal(saved.publishedAt, 77);
  assert.deepEqual(saved.stories.map((st) => st.headline), ["Old news, edited", "Rolled"]);
  // A story the form deleted stays deleted.
  const cut = mergeScreamDraft(live, { ...base, stories: [] }, base);
  assert.deepEqual(cut.stories.map((st) => st.id), ["s2"]);
});

test("templates: text people write never goes into a tooltip unescaped", () => {
  // Foundry v12 writes data-tooltip into the page as HTML. Anything but a localized string or a
  // plain number has to go through the nhTip helper.
  const safe = /^(localize\b|nhTip\b|#if\b|\/if\b|else\b|#unless\b|\/unless\b|#each\b|\/each\b|@last\b)/;
  const known = new Set(["an.gradeLabel", "date.moon.label", "role.rule", "rep.level", "kindLabel", "gig.progress.done", "gig.progress.total"]);
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith(".hbs") ? [`${dir}/${e.name}`] : []));
  const bad = [];
  for (const file of walk(new URL("../templates", import.meta.url).pathname)) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/data-tooltip="((?:[^"{]|\{\{[^}]*\}\})*)"/g)) {
      for (const expr of m[1].matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)) {
        if (!safe.test(expr[1]) && !known.has(expr[1])) bad.push(`${file.split("/templates/")[1]}: {{${expr[1]}}}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});
