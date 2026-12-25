// Bring the compendium sources (packs/_source, full-borg/packs/_source) to Foundry V13 / Cyberpunk RED 0.93:
// `node tools/migrate-packs-v13.mjs` (add --dry to only count). A pack that's already up to date isn't touched, so it
// can be run again after regenerating packs. Then `npm run build:packs`.
//
// - items (on their own, on actors, and kept inside flags): system.source -> system.sources, no magazine.ammoData: null,
//   the crit rule of what can't cause Critical Injuries, and the data model version they're now at;
// - roll table results: text -> description, no documentCollection / documentId;
// - icons the system dropped or moved; _stats that named the old versions.
// Ids, keys and everything else stay as they are.
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ICONS, neverCrit, toSources } from "../scripts/items/v13-data.js";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DATA_MODEL = 50; // the system migration version these sources match (its MigrationRunner's LATEST_VERSION)
const TYPES = new Set(["ammo", "armor", "clothing", "criticalInjury", "cyberdeck", "cyberware", "drug", "gear", "itemUpgrade", "netarch",
  "program", "role", "skill", "vehicle", "weapon"]);
const count = {};
const tally = (k) => { count[k] = (count[k] ?? 0) + 1; };

/** The object with one key swapped for another, in the same place. */
const swap = (obj, from, to, value) => Object.fromEntries(Object.entries(obj).map(([k, v]) => (k === from ? [to, value] : [k, v])));

function item(doc) {
  if ("source" in doc.system) {
    if ("sources" in doc.system) delete doc.system.source;
    else doc.system = swap(doc.system, "source", "sources", toSources(doc.system.source));
    tally("sources");
  }
  if (doc.system.magazine?.ammoData === null) {
    delete doc.system.magazine.ammoData;
    tally("ammoData");
  }
  const crit = neverCrit(doc);
  if (crit) {
    const keys = crit.path.split(".");
    const last = keys.pop();
    const at = keys.reduce((o, k) => (o[k] ??= {}), doc.system);
    if (JSON.stringify(at[last]) !== JSON.stringify(crit.value)) {
      at[last] = { ...crit.value };
      tally("never crits");
    }
  }
}

function icon(text) {
  if (!text.includes("icons/")) return text;
  let out = ICONS[text] ?? text;
  if (out === text) for (const [from, to] of Object.entries(ICONS)) out = out.replaceAll(from, to);
  if (out !== text) tally("icons");
  return out;
}

function walk(node) {
  if (!node || typeof node !== "object") return;
  if (TYPES.has(node.type) && node.system && typeof node.system === "object") item(node);
  if (node._migration && node._migration.current !== DATA_MODEL) {
    node._migration.current = DATA_MODEL;
    tally("data model version");
  }
  if (node._stats?.systemVersion?.startsWith("0.92")) {
    node._stats.systemVersion = "0.93.2";
    if (node._stats.coreVersion) node._stats.coreVersion = "13.351";
    tally("_stats");
  }
  for (const [k, v] of Object.entries(node)) {
    if (typeof v === "string") node[k] = icon(v);
    else walk(v);
  }
}

function table(doc) {
  doc.results = doc.results.map((r) => {
    if (typeof r !== "object" || !("text" in r || "documentCollection" in r || "documentId" in r)) return r;
    if (r.type !== "text" || r.documentId) throw new Error(`${doc.name}: a result that links a document needs a documentUuid`);
    const out = "text" in r ? swap(r, "text", "description", r.text) : { ...r };
    delete out.documentCollection;
    delete out.documentId;
    tally("table results");
    return out;
  });
}

const dry = process.argv.includes("--dry");
let changed = 0;
for (const base of ["packs/_source", "full-borg/packs/_source"]) {
  for (const e of await readdir(path.join(root, base), { withFileTypes: true, recursive: true })) {
    if (!e.isFile() || !e.name.endsWith(".json")) continue;
    const file = path.join(e.parentPath ?? e.path, e.name);
    const text = await readFile(file, "utf8");
    const end = text.endsWith("\n") ? "\n" : "";
    const doc = JSON.parse(text);
    if (`${JSON.stringify(doc, null, 2)}${end}` !== text) tally("(files laid out differently)");
    const before = JSON.stringify(doc);
    if (Array.isArray(doc.results)) table(doc);
    walk(doc);
    if (JSON.stringify(doc) === before) continue;
    changed++;
    if (!dry) await writeFile(file, `${JSON.stringify(doc, null, 2)}${end}`);
  }
}
console.log(`${changed} file(s) ${dry ? "would change" : "changed"}`, count);
