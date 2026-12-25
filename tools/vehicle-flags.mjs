// Give every ride in packs/_source/rides-2070 Neon Vehicles' data beside the older vehicle sheet's:
// `node tools/vehicle-flags.mjs` (--dry to only count, --check to fail when a file would change).
//
// The reading of the old data is Neon Vehicles' own (scripts/rules/legacy.js), from its checkout beside this
// one or the folder named in NEON_VEHICLES. The old flags and every _id stay; run again, nothing changes.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const module_ = path.resolve(process.env.NEON_VEHICLES || path.join(root, "..", "cpr-neon-vehicles"));
const legacy = path.join(module_, "scripts/rules/legacy.js");
if (!existsSync(legacy)) {
  console.error(`Neon Vehicles isn't at ${module_}: set NEON_VEHICLES to its folder.`);
  process.exit(1);
}
const { readOld } = await import(pathToFileURL(legacy).href);
const { MODULE_ID, SHEET_CLASS } = await import(pathToFileURL(path.join(module_, "scripts/constants.js")).href);

const dir = path.join(root, "packs/_source/rides-2070");
const [dry, check] = [process.argv.includes("--dry"), process.argv.includes("--check")];
const n = { rides: 0, seats: 0, guns: 0, fitted: 0, changed: 0, without: 0, warnings: 0 };
for (const name of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
  const file = path.join(dir, name);
  const text = readFileSync(file, "utf8");
  const doc = JSON.parse(text);
  if (!doc.items) continue; // a folder
  const old = readOld(doc);
  if (!old) {
    n.without++; // a cyberpet
    continue;
  }
  for (const w of old.warnings) {
    n.warnings++;
    console.warn(`${doc.name}: ${w.code} ${JSON.stringify(w.data)}`);
  }
  doc.flags[MODULE_ID] = { vehicle: old.vehicle };
  doc.flags.core = { ...doc.flags.core, sheetClass: SHEET_CLASS };
  const marks = new Map(old.items.map(({ _id, ...mark }) => [_id, mark]));
  for (const item of doc.items) {
    const mark = marks.get(item._id);
    if (mark) item.flags = { ...item.flags, [MODULE_ID]: mark };
    else if (item.flags) delete item.flags[MODULE_ID];
    if (mark?.seat) n.guns++;
    if (mark?.fitted) n.fitted++;
  }
  n.rides++;
  n.seats += old.vehicle.seats.length;
  const next = JSON.stringify(doc, null, 2) + (text.endsWith("\n") ? "\n" : "");
  if (next === text) continue;
  n.changed++;
  if (!dry && !check) writeFileSync(file, next);
}
console.log(`${n.rides} rides (${n.seats} seats, ${n.guns} mounted guns, ${n.fitted} fittings), ${n.changed} ${dry || check ? "to change" : "changed"}, ${n.without} without vehicle data, ${n.warnings} warnings`);
if (check && n.changed) process.exit(1);
