// The Mook Pack's guns come loaded. `npm run check`, `npm run build:packs` and the tests all ask this, so a pack with an
// empty one doesn't ship.
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

/**
 * What's wrong with an actor's ranged weapons, as Cyberpunk RED 0.93 loads one: rounds in `system.magazine.value`, and the
 * ammo item they came from, of a kind the gun fires, in `system.installedItems.list`.
 * @param {object} actor - the actor's source data
 * @returns {string[]} one line for each gun that wouldn't fire
 */
export function emptyGuns(actor) {
  const out = [];
  for (const gun of actor.items ?? []) {
    const { isRanged, magazine, ammoVariety = [], installedItems } = gun.system ?? {};
    if (!isRanged || !(magazine?.max > 0)) continue;
    const bad = (why) => out.push(`${actor.name}: ${gun.name} ${why}`);
    const ammo = (installedItems?.list ?? []).map((id) => actor.items.find((i) => i._id === id)).filter((i) => i?.type === "ammo");
    if (!(magazine.value > 0)) bad("is empty");
    else if (magazine.value > magazine.max) bad(`holds ${magazine.value} of ${magazine.max}`);
    if (ammo.length !== 1) bad(`has ${ammo.length} kinds of ammo loaded`);
    else if (!ammoVariety.includes(ammo[0].system.variety)) bad(`can't fire its ${ammo[0].name}`);
    else if (!(ammo[0].system.amount >= 0)) bad(`has ${ammo[0].system.amount} spare rounds`);
  }
  return out;
}

/** Every problem in the Mook Pack's sources. */
export async function emptyMookGuns(root) {
  const dir = path.join(root, "packs/_source/mooks-2070");
  const docs = await Promise.all((await readdir(dir)).filter((f) => f.endsWith(".json")).map(async (f) => JSON.parse(await readFile(path.join(dir, f), "utf8"))));
  return docs.flatMap(emptyGuns);
}
