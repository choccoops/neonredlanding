/** Every file of ours that the packs, scripts, templates and styles name is in the module. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const HOME = { "cpr-neon-hub": root, "cpr-neon-full-borg": path.join(root, "full-borg") };
const files = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath ?? e.path, e.name)) : []);
const rel = (f) => path.relative(root, f);

/** The module files a text names with their extension (a path built at runtime, with ${...} or {{...}} in it, can't be checked). */
function named(text) {
  const out = [];
  for (const [, id, p] of text.matchAll(/modules\/(cpr-neon-hub|cpr-neon-full-borg)\/([^"'`\s()<>\\|,?#]+\.[a-z0-9]{2,5})(?![\w.{$])/gi)) if (!/[{}$*]/.test(p)) out.push([id, decodeURI(p)]);
  for (const [, p] of text.matchAll(/(?<![\w/{}-])(assets\/[^"'`\s()<>\\|,?#]+\.(?:webp|svg|png|jpe?g|gif|mp3|ogg|webm|mp4))/gi)) if (!/[{}$*]/.test(p)) out.push(["cpr-neon-hub", decodeURI(p)]);
  return out;
}

test("every pack document, script, template, style and language file names files that exist", () => {
  let seen = 0;
  const gone = new Set();
  for (const home of Object.values(HOME)) {
    for (const f of [path.join(home, "module.json"), ...["packs/_source", "scripts", "templates", "styles", "lang"].flatMap((d) => files(path.join(home, d)))]) {
      for (const [id, p] of named(readFileSync(f, "utf8"))) {
        seen++;
        if (!existsSync(path.join(HOME[id], p))) gone.add(`${rel(f)}: ${p}`);
      }
    }
    for (const f of files(path.join(home, "styles"))) {
      for (const [, p] of readFileSync(f, "utf8").matchAll(/url\(["']?(?!data:|#|https?:|\/)([^"')?#]+)/g)) {
        seen++;
        if (!existsSync(path.resolve(path.dirname(f), p))) gone.add(`${rel(f)}: ${p}`);
      }
    }
  }
  assert.deepEqual([...gone], []);
  assert.ok(seen > 1000, `${seen} references found`);
});

test("the art folders hold what the rides use, and nothing of the mooks'", () => {
  const dir = path.join(root, "packs/_source/rides-2070");
  const rides = readdirSync(dir).map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8"))).filter((d) => d.type === "mook");
  assert.equal(rides.length, 205);
  const used = new Set(rides.flatMap((r) => [r.img, r.prototypeToken.texture.src]));
  const shipped = ["rides", "tokens", "ring"].flatMap((d) => readdirSync(path.join(root, "assets/art", d)).map((f) => `modules/cpr-neon-hub/assets/art/${d}/${f}`));
  assert.deepEqual([...used].sort(), shipped.sort());
  assert.ok(!existsSync(path.join(root, "assets/art/mooks")), "the old mook portraits are gone");
});
