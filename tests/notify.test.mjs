import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const seen = [];
globalThis.foundry = { utils: { getProperty: () => undefined } };
globalThis.ui = { notifications: { warn: (m, o) => seen.push(["warn", m, o]), info: (m) => seen.push(["info", m]), error: (m) => seen.push(["error", m]) } };
globalThis.game = { release: { generation: 12 } };

const { Notify } = await import("../scripts/compat.js");
const Borg = await import("../full-borg/scripts/constants.js");

test("on v12 a name is shown as written, not read as markup", () => {
  seen.length = 0;
  Notify.warn(`<img src=x onerror="alert(1)"> can't fit in Smith & Wesson`, { permanent: true });
  Borg.Notify.info("<b>Rex</b> went metal");
  assert.deepEqual(seen, [
    ["warn", `&lt;img src=x onerror="alert(1)"&gt; can't fit in Smith &amp; Wesson`, { permanent: true }],
    ["info", "&lt;b&gt;Rex&lt;/b&gt; went metal"]
  ]);
});

test("v13 escapes messages itself: they go through untouched", () => {
  seen.length = 0;
  game.release.generation = 13;
  Notify.error("<b>Blade</b> & co");
  Borg.Notify.warn("<b>Blade</b>");
  game.release.generation = 12;
  assert.deepEqual(seen, [["error", "<b>Blade</b> & co"], ["warn", "<b>Blade</b>", undefined]]);
});

test("no script calls ui.notifications directly", () => {
  const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
  const direct = [...walk("scripts"), ...walk("full-borg/scripts")]
    .filter((f) => f.endsWith(".js") && !f.endsWith("scripts/compat.js") && !f.endsWith("full-borg/scripts/constants.js"))
    .filter((f) => /ui\.notifications\??\.(info|warn|error|notify)\(/.test(readFileSync(f, "utf8")));
  assert.deepEqual(direct, []);
});
