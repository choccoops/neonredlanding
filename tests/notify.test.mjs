import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const seen = [];
globalThis.foundry = { utils: { getProperty: () => undefined } };
globalThis.ui = { notifications: { warn: (m, o) => seen.push(["warn", m, o]), info: (m) => seen.push(["info", m]), error: (m) => seen.push(["error", m]) } };

const { Notify } = await import("../scripts/compat.js");
const Borg = await import("../full-borg/scripts/constants.js");

test("messages go through untouched: Foundry escapes them itself", () => {
  seen.length = 0;
  Notify.warn(`<img src=x onerror="alert(1)"> can't fit in Smith & Wesson`, { permanent: true });
  Borg.Notify.info("<b>Rex</b> went metal");
  assert.deepEqual(seen, [
    ["warn", `<img src=x onerror="alert(1)"> can't fit in Smith & Wesson`, { permanent: true }],
    ["info", "<b>Rex</b> went metal"]
  ]);
});

test("no script calls ui.notifications directly", () => {
  const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
  const direct = [...walk("scripts"), ...walk("full-borg/scripts")]
    .filter((f) => f.endsWith(".js") && !f.endsWith("scripts/compat.js") && !f.endsWith("full-borg/scripts/constants.js"))
    .filter((f) => /ui\.notifications\??\.(info|warn|error|notify)\(/.test(readFileSync(f, "utf8")));
  assert.deepEqual(direct, []);
});
