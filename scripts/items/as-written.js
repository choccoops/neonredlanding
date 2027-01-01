import { MODULE_ID } from "../constants.js";
import { addDice, hostFits, hostModOf } from "./host-mods.js";

/**
 * Two things a 2070 card says that Cyberpunk RED's item data has no field for:
 *
 * - What a gun's Shotgun Shell deals. The shells themselves deal 3d6 in place of the gun's damage (the ammo's damage
 *   override); a card that names its shell's dice ("Shotgun Shell (4d6)") keeps them in the weapon flag `shellDamage`,
 *   and a Shotgun Rechamber adds its die to either.
 * - A penalty to every attack (the system's attackmod can't go below 0): the flag `attackPenalty`, a negative number, on
 *   the weapon or on what it's loaded with (Explosive Ammunition's −2). It counts once: a weapon that has the flag, 0
 *   included, goes by its own.
 *
 * Both sit on the methods the system itself asks (getWeaponDamage, _createAttackRoll), so the damage roll, the sheet and
 * Neon Combat Manager, which reads getWeaponDamage, all see the same. What reads plain data is pure (the tests import it).
 */
export const SHELL_FLAG = "shellDamage";
export const PENALTY_FLAG = "attackPenalty";
const SHELL = "shotgunShell";
/** What a Shotgun Shell deals from any gun whose card names no dice of its own. */
export const SHELL_DAMAGE = "3d6";
const COMBAT_MANAGER = "cpr-neon-combat-manager";
const WRAPPED = Symbol.for(`${MODULE_ID}.asWritten`);

/** The guns whose cards name their shell's dice, for copies made before the flag (tests keep it in step with the pack). */
export const SHELL_BY_NAME = {
  "Amstaff": "4d6", "Ba Xing Chong (Smasher’s Shotgun)": "5d6", "Bloody Maria": "4d6", "Budget Arms Carnage": "4d6", "Dezerter": "4d6",
  "Guts (Rebecca’s Shotgun)": "4d6", "Hansen Armory M2070 Soldier": "4d6", "Hansen Armory Mauler": "4d6", "Kang Tao L-69 Zhuo": "4d6",
  "Militech M-120 Hydra": "4d6", "Mox": "4d6", "Order": "4d6", "Radline Blitzkrieg Arc-Thrower Cyberarm": "4d6", "Sovereign": "4d6",
  "Techronika ST-53 Grom": "4d6"
};

const flagsOf = (doc) => doc?.flags?.[MODULE_ID] ?? {};
const ours = (doc) => !!doc?.flags?.[MODULE_ID];

/**
 * The dice of a Shotgun Shell fired from this weapon, or null when the system's own answer stands: no shell is loaded,
 * the round has other dice of its own, or neither the gun nor the round is one of this module's.
 * @param {object} weapon - { name, flags, system }
 * @param {object|null} ammo - what's loaded
 * @param {object[]} upgrades - what's fitted to the weapon
 */
export function shellDamage(weapon, ammo, upgrades = []) {
  if (ammo?.system?.variety !== SHELL) return null;
  const own = flagsOf(weapon)[SHELL_FLAG] ?? SHELL_BY_NAME[weapon?.name] ?? null;
  if (!own && !ours(weapon) && !ours(ammo)) return null;
  const over = ammo.system.overrides?.damage;
  // A round that deals nothing, or something else, or changes the gun's dice, goes by its own text.
  if (over?.mode === "set" ? over.value !== SHELL_DAMAGE : over?.mode === "modify") return null;
  // A copy of a round from before they had their 3d6, in a gun that only takes shells: the gun's damage is its shell's.
  const only = ![...(weapon?.system?.ammoVariety ?? [])].some((v) => v !== SHELL);
  if (!own && only && over?.mode !== "set") return null;
  let dice = own ?? SHELL_DAMAGE;
  for (const mod of upgrades.map(hostModOf)) if (mod?.dice && mod.fits === "shells" && hostFits(weapon, mod)) dice = addDice(dice, mod.dice);
  return dice;
}

/** The penalty this weapon's attacks take, with what's loaded: { value, from } (a negative number, and whose it is), or null. */
export function attackPenalty(weapon, ammo = null) {
  const from = [weapon, ammo].find((i) => flagsOf(i)[PENALTY_FLAG] !== undefined);
  const value = Number(flagsOf(from)[PENALTY_FLAG]) || 0;
  return value < 0 ? { value, from } : null;
}

/** What's in an item's installed list: { ammo, upgrades }. */
function fitted(item) {
  const actor = item.actor ?? null;
  const list = (item.system?.installedItems?.list ?? []).map((id) => actor?.items?.get(id)).filter(Boolean);
  return { ammo: list.find((i) => i.type === "ammo") ?? null, upgrades: list.filter((i) => i.type === "itemUpgrade") };
}

export const AsWritten = {
  /**
   * Does Neon Combat Manager already see to this weapon? It has no shell dice of its own today; one that says it does
   * (arsenal.shellDamage(item) in its API) is left to it, and so is the "−2 to every attack" it reads off a card.
   */
  handled(item, what) {
    const other = globalThis.game?.modules?.get(COMBAT_MANAGER);
    if (!other?.active) return false;
    if (what === SHELL_FLAG) return !!other.api?.arsenal?.shellDamage?.(item);
    return /[−-]\d+ to every attack/i.test(String(item?.system?.description?.value ?? ""));
  },

  /** The system hands each item its methods afresh whenever its data is prepared (loadMixins), so the wraps go there. */
  patch(proto = CONFIG.Item?.documentClass?.prototype) {
    if (!proto || typeof proto.loadMixins !== "function" || proto[WRAPPED]) return false;
    proto[WRAPPED] = true;
    const load = proto.loadMixins;
    proto.loadMixins = function (...args) {
      const out = load.apply(this, args);
      AsWritten.wrap(this);
      return out;
    };
    return true;
  },

  wrap(item) {
    const damage = item.getWeaponDamage;
    if (typeof damage === "function" && !damage[WRAPPED]) {
      item.getWeaponDamage = function (...args) {
        const own = damage.apply(this, args);
        try {
          const { ammo, upgrades } = fitted(this);
          return (ammo && !AsWritten.handled(this, SHELL_FLAG) ? shellDamage(this, ammo, upgrades) : null) ?? own;
        } catch (err) {
          console.warn(`${MODULE_ID} | shell damage`, err);
          return own;
        }
      };
      item.getWeaponDamage[WRAPPED] = true;
    }
    const attack = item._createAttackRoll;
    if (typeof attack === "function" && !attack[WRAPPED]) {
      item._createAttackRoll = function (...args) {
        const roll = attack.apply(this, args);
        try {
          const penalty = attackPenalty(this, fitted(this).ammo);
          if (penalty && roll && !AsWritten.handled(penalty.from, PENALTY_FLAG)) {
            // With an id: the system skips a mod it already has, and Neon Combat Manager takes one without for the weapon's own bonus.
            roll.addMod([{ id: `${MODULE_ID}-${PENALTY_FLAG}`, value: penalty.value, source: penalty.from.name, key: "bonuses.universalAttack", category: "combat" }]);
          }
        } catch (err) {
          console.warn(`${MODULE_ID} | attack penalty`, err);
        }
        return roll;
      };
      item._createAttackRoll[WRAPPED] = true;
    }
  }
};
