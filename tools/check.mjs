// Pre-release checks (`npm run check`, also run by the release workflows):
// every script parses, every JSON file is valid, and every NEONHUB.* key the
// code and templates use exists in lang/en.json.
import { execFileSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { ICONS } from "../scripts/items/v13-data.js";
import { emptyMookGuns } from "./loaded-guns.mjs";
import { accidentalCancels } from "./stoppable-hooks.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let failed = 0;
const fail = (msg) => {
  failed++;
  console.error(`✗ ${msg}`);
};

async function files(dir, ext) {
  const out = [];
  if (!existsSync(path.join(root, dir))) return out;
  for (const e of await readdir(path.join(root, dir), { withFileTypes: true, recursive: true })) {
    if (e.isFile() && e.name.endsWith(ext)) out.push(path.join(e.parentPath ?? e.path, e.name));
  }
  return out;
}

// Neon Hub, then the Full Borg module (full-borg/, its own Foundry module): each checked against its own lang file.
const MODULES = [
  { dir: "", prefix: "NEONHUB" },
  { dir: "full-borg", prefix: "FULLBORG" }
];
const scripts = [];
const json = [];
const used = new Set();
for (const { dir, prefix } of MODULES) {
  const at = (p) => path.join(dir, p);
  // Scripts parse
  const own = (await files(at("scripts"), ".js")).filter((f) => dir || !f.startsWith(path.join(root, "full-borg")));
  scripts.push(...own);
  for (const file of own) {
    try {
      execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
    } catch (err) {
      fail(`${path.relative(root, file)}: ${err.stderr?.toString().trim()}`);
    }
  }

  // JSON is valid
  const ownJson = [path.join(root, at("module.json")), ...(await files(at("lang"), ".json")), ...(await files(at("packs/_source"), ".json"))];
  json.push(...ownJson);
  for (const file of ownJson) {
    try {
      JSON.parse(await readFile(file, "utf8"));
    } catch (err) {
      fail(`${path.relative(root, file)}: ${err.message}`);
    }
  }

  // Localization keys used are defined (keys built at runtime end in "." and are skipped)
  const flat = (obj, p = "") => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
  const defined = new Set(flat(JSON.parse(await readFile(path.join(root, at("lang/en.json")), "utf8"))));
  const templates = await files(at("templates"), ".hbs");
  const re = new RegExp(`${prefix}\\.[A-Za-z0-9_.]*[A-Za-z0-9_]`, "g");
  for (const file of [...own, ...templates]) {
    const text = await readFile(file, "utf8");
    for (const m of text.matchAll(re)) {
      used.add(m[0]);
      const isPrefix = [...defined].some((d) => d.startsWith(`${m[0]}.`));
      if (!defined.has(m[0]) && !isPrefix) fail(`${at("lang/en.json")} is missing ${m[0]}`);
    }
    // ApplicationV2 handles these data-action names itself and never calls the app's own handler.
    const code = text.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
    for (const m of code.matchAll(/data-action="(close|tab|toggleControls)"/g)) fail(`${path.relative(root, file)}: data-action="${m[1]}" is reserved by ApplicationV2`);
  }
}

// Foundry V13 / Cyberpunk RED 0.93: names that are gone and would fail without a word.
const GONE = [
  [/["'](render|get)(Actor|Item)Sheet(HeaderButtons)?["']/, "an Application V1 sheet hook (use the ...V2 one)"],
  [/getSceneDirectoryEntryContext/, "V12's name for getSceneContextOptions"],
  [/Math\.clamped/, "Math.clamp"],
  [/(?<![.\w])(AudioHelper|FilePicker|TextEditor|ImagePopout|FormDataExtended|renderTemplate|loadTemplates|loadTexture|JournalSheet)\s*[.(]/, "a V12 global (use Compat, or its foundry.* name)"],
  [/instanceof Token\b/, "foundry.canvas.placeables.Token"],
  [/ui\.controls\S*\.initialize/, "ui.controls.render({ reset: true })"],
  [/system\??\.source\b/, "system.sources"],
  [/cyberpunk-red-core\.(core|dlc)_/, "a compendium 0.93 renamed or moved"]
];
for (const file of scripts.filter((f) => !f.endsWith(path.join("scripts", "compat.js")))) {
  const lines = (await readFile(file, "utf8")).split("\n");
  for (const [i, line] of lines.entries()) {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
    for (const [re, use] of GONE) if (re.test(line)) fail(`${path.relative(root, file)}:${i + 1}: ${use}`);
  }
}
// A listener that returns false by accident on a hook that can be cancelled.
for (const file of scripts) {
  for (const { line, hook } of accidentalCancels(await readFile(file, "utf8"))) {
    fail(`${path.relative(root, file)}:${line}: "${hook}" stops at a listener that returns false. Put the arrow function's body in braces, or say it's meant with a "// may-cancel: why" comment`);
  }
}
// Vehicle data: only the source file knows whose flags it's in.
for (const file of scripts.filter((f) => !f.endsWith(path.join("scripts", "vehicle-source.js")))) {
  if (/mmutons-cyberpunk-red-vas|cpr-neon-vehicles/.test(await readFile(file, "utf8"))) fail(`${path.relative(root, file)}: names a vehicle sheet module (ask scripts/vehicle-source.js)`);
}
// The Mook Pack's guns are loaded (tools/gen/mook_ammo.py).
for (const line of await emptyMookGuns(root)) fail(`mooks-2070: ${line}`);
// Pack sources: run tools/migrate-packs-v13.mjs when one of these turns up.
const icons = new Set(Object.keys(ICONS));
const core = process.env.CPR_SYSTEM; // the system's src folder, to check every icon really is there
const seenIcons = new Set();
for (const file of json.filter((f) => f.includes("_source"))) {
  const old = new Set();
  JSON.parse(await readFile(file, "utf8"), function (key, value) {
    if (key === "source" && value && typeof value === "object" && "book" in value) old.add("system.source");
    if (key === "ammoData" && value === null) old.add("magazine.ammoData: null");
    if (key === "usage" && value === "none") old.add("system.usage: \"none\", which the system refuses (a validation error each time it's read)");
    if (key === "documentCollection") old.add("a table result in V12's shape");
    if (typeof value === "string") {
      if (icons.has(value) || value.startsWith("modules/cyberpunk-red-dlc/")) old.add(value);
      if (/^systems\/cyberpunk-red-core\/\S+\.(svg|png|webp)$/.test(value)) seenIcons.add(value);
    }
    return value;
  });
  for (const what of old) fail(`${path.relative(root, file)}: ${what}`);
}
if (core) for (const icon of seenIcons) if (!existsSync(path.join(core, icon.replace("systems/cyberpunk-red-core/", "")))) fail(`the system has no ${icon}`);

console.log(`${scripts.length} scripts, ${json.length} JSON files, ${used.size} localization keys checked`);
if (failed) {
  console.error(`${failed} problem(s)`);
  process.exit(1);
}
