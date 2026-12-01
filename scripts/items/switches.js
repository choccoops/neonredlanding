/**
 * A weapon's own switches, as Neon Combat Manager keeps them (a stock folded, a Heavy Barrel's d10 on): on the
 * actor, at flags["cpr-neon-combat-manager"].arsenal[<weapon id>].sw[<switch id>], and said out loud on the
 * hook "cpr-neon-combat-manager.weaponSwitch" (actor, item, id, on). Neon Hub only reads them.
 *
 * What reads plain data is pure (the tests import it).
 */
export const NCM_ID = "cpr-neon-combat-manager";
/** The hook Neon Combat Manager calls when one is flipped: (actor, item, id, on). */
export const SWITCH_HOOK = `${NCM_ID}.weaponSwitch`;

/**
 * The ids of a weapon's switches that are on, from an actor's flags.
 * @param {object} flags - the actor's flags
 * @param {string} weaponId
 * @param {object|null} override - { id: on } for a switch that was just flipped (the hook's word over the flag's)
 */
export function switchIds(flags, weaponId, override = null) {
  const sw = { ...(flags?.[NCM_ID]?.arsenal?.[weaponId]?.sw ?? {}), ...(override ?? {}) };
  return Object.entries(sw).filter(([, v]) => !!v).map(([id]) => id);
}

/**
 * A weapon's switches that are on, or null when nothing keeps switches in this world (Neon Combat Manager isn't
 * active): what waits on a switch then goes by being fitted.
 */
export function switchesOn(actor, weaponId, override = null) {
  if (!globalThis.game?.modules?.get?.(NCM_ID)?.active) return null;
  return switchIds(actor?.flags, weaponId, override);
}
