/**
 * Foundry V13 / Cyberpunk RED 0.93: what changed in item data, as plain rules. Used by tools/migrate-packs-v13.mjs
 * for the compendium sources and by v13-migration.js for copies already in a world. Pure (the tests import it).
 */
const CORE = "systems/cyberpunk-red-core/icons/compendium";
const DLC = "modules/cyberpunk-red-dlc/icons/dlc";
const OWN = "modules/cpr-neon-hub/assets/items";

const BIKE = {
  bicycle: `${OWN}/upgrades/bicycle.svg`,
  bottle_dynamo: `${OWN}/upgrades/bicycle.svg`,
  cycle_armor: `${CORE}/upgrades/armored_chassis.svg`,
  electric_pedal_assist: `${OWN}/upgrades/propulsion.svg`,
  enclosure: `${OWN}/upgrades/bicycle.svg`,
  extended_seat: `${CORE}/upgrades/seating_upgrade.svg`,
  folding_frame: `${OWN}/upgrades/bicycle.svg`,
  neon_lighting: `${CORE}/gear/glowstick.svg`,
  reinforced_frame: `${CORE}/upgrades/heavy_chasis.svg`,
  security_system: `${CORE}/upgrades/security_upgrade.svg`,
  trailer: `${OWN}/upgrades/vehicleUpgrade.svg`
};
const BOWS = ["armorpiercing", "basic", "biotoxin", "expansive", "incendiary", "poison", "rubber", "sleep", "smart"];

/**
 * Icons this module's items used that 0.93 dropped or moved to its DLC module, and what they use now. Also under the
 * DLC module's paths: the system's own world migration points copies there, which is a broken image without it.
 */
export const ICONS = {
  ...Object.fromEntries(BOWS.map((b) => [`${CORE}/ammo/bow_${b}.png`, `${CORE}/ammo/bow_${b}.svg`])),
  ...Object.fromEntries(Object.entries(BIKE).flatMap(([k, to]) => [
    [`${CORE}/spinning_your_wheels/${k}.svg`, to],
    [`${DLC}/${k === "bicycle" ? "vehicles" : "upgrades"}/${k}.svg`, to]
  ])),
  [`${CORE}/spinning_your_wheels/smuggling_upgrade.svg`]: `${CORE}/upgrades/smuggling_upgrade.svg`,
  [`${CORE}/gear/generic_street_drugs.svg`]: `${CORE}/drugs/generic_street_drugs.svg`,
  [`${CORE}/hornets_pharmacy/timewarp.svg`]: `${CORE}/drugs/generic_street_drugs.svg`,
  [`${DLC}/drugs/timewarp.svg`]: `${CORE}/drugs/generic_street_drugs.svg`,
  [`${CORE}/the_12_days_of_gearmas/ion_cuffs.svg`]: `${CORE}/gear/handcuffs.svg`,
  [`${DLC}/gear/ion_cuffs.svg`]: `${CORE}/gear/handcuffs.svg`,
  [`${CORE}/cyberchairs/cyberchair.svg`]: `${OWN}/gear/cyberchair.svg`,
  [`${DLC}/gear/cyberchair.svg`]: `${OWN}/gear/cyberchair.svg`
};

/** Weapons the 2070 books say can't cause a Critical Injury, or that deal no damage at all: item type, then names. */
export const NEVER_CRIT = {
  weapon: ["Air Pistol", "Budget Arms Crisp-ER", "Budget Arms Draw-N-Quarter", "Flamethrower", "Hello Cutie Pwr-Up Fisher Kitty",
    "Hello Cutie Pwr-Up Thundercat", "Microwaver", "Shrieker", "Stun Baton", "Stun Gun"],
  cyberware: ["Popup Net Launcher", "Radline Blitzkrieg Arc-Thrower Cyberarm"],
  itemUpgrade: ["Flamethrower Underbarrel", "Microwaver Underbarrel", "NET Launcher Underbarrel", "Shrieker Underbarrel", "Stun Gun Underbarrel"]
};
/** Ammo of these kinds never does: rubber by its text, the rest because they deal no damage or only poison. */
const AMMO_TYPES = new Set(["rubber", "biotoxin", "poison", "sleep", "emp", "flashbang", "smoke", "teargas"]);
const AMMO_NAMES = new Set(["Airburst Ammunition (Rocket)", "Arrow (Hypo)", "Grenade (Airburst)", "Grenade (Arachnid)", "Grenade (CO2)",
  "Grenade (Hello Cutie Chromatic Rave)", "Grenade (Recon)", "Grenade (Sonic)", "Mega Ouchie ModBall", "Net Slug", "Ouchie ModBall", "Slippy ModBall", "Splashie ModBall",
  "Goop Canister", "Paintball (Acid)"]);

/** Cyberpunk RED 0.93's crit rule for an item that can't cause a Critical Injury: { path, value }, or null for any other. */
export function neverCrit(item) {
  const name = String(item?.name ?? "").trim();
  if (item?.type === "ammo") {
    if (!AMMO_TYPES.has(item.system?.type) && !AMMO_NAMES.has(name)) return null;
    return { path: "overrides.crit", value: { override: true, threshold: 0, count: 0, bonus: 0 } };
  }
  if (!NEVER_CRIT[item?.type]?.includes(name)) return null;
  return { path: "damageCrit", value: { threshold: 0, count: 0, bonus: 5 } };
}

/** 0.92's `source: { book, page }` as 0.93's `sources` list (empty when no book is named), as the system's own migration does. */
export function toSources(source) {
  const book = source?.book ?? "";
  return typeof book === "string" && book.trim() ? [{ book, page: source.page ?? 0 }] : [];
}

/** An icon's path now (the same path when it didn't move). */
export const iconNow = (img) => ICONS[img] ?? img;
