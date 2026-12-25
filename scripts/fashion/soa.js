/**
 * Night City: Style Over All, when it's in the world. It reads the same clothes with the Core Rules' numbers: +1
 * (complementary) for fitting in, and Acting to pass as someone. Two modules shouldn't both give a modifier for one
 * outfit, so Style Check hands those two over and keeps the rest: the score, the reasons, Street Cred and the shopping.
 */
import { MODULE_ID } from "../constants.js";

export const SOA_ID = "night-city-style-over-all";
/** World setting: "auto" (Style Over All's rules when it's active) or "hub" (always Neon Hub's own). */
export const FASHION_RULES_SETTING = "fashionRules";
/** Style Over All's scene flag: { district, gate }, by its own keys. */
export const SOA_SCENE_FLAG = "sceneStyle";

export const soaActive = () => !!game.modules?.get(SOA_ID)?.active;

/** Style Over All's api while its rules are the ones in use; null: Neon Hub's own. */
export function soaRules() {
  const mod = game.modules?.get(SOA_ID);
  if (!mod?.active || typeof mod.api?.getStyleSummary !== "function") return null;
  return game.settings.get(MODULE_ID, FASHION_RULES_SETTING) === "hub" ? null : mod.api;
}

/** A Neon Hub district's key in Style Over All: "west-wind" is WEST_WIND. */
export const soaDistrict = (id) => (id ? id.toUpperCase().replace(/-/g, "_") : null);

/**
 * What a look is worth in a district by Style Over All's rules; null when Neon Hub's own apply. A district it doesn't
 * know (the 2070 ones come with Neon Style 2070) is worth nothing.
 * @returns {{ modifier: number, dvUp: number }|null} dvUp: the GM has it raise the DV instead of taking a penalty
 */
export function soaFit(actor, districtId) {
  const api = soaRules();
  if (!api) return null;
  try {
    // No venue: Style Check asks about the district, not the door of the scene that happens to be open.
    const fit = api.getStyleSummary(actor, { district: soaDistrict(districtId), gate: null })?.fit;
    return fit ? { modifier: (Number(fit.plus) || 0) - (Number(fit.minus) || 0), dvUp: Number(fit.dvUp) || 0 } : null;
  } catch (err) {
    console.warn(`${MODULE_ID} | Style Over All couldn't read ${actor?.name}`, err);
    return { modifier: 0, dvUp: 0 };
  }
}
