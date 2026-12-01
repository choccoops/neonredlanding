import { MODULE_ID } from "../constants.js";

/**
 * Underbarrels that are a weapon of their own (Item Compendium, Underbarrel Equipment): Cyberpunk RED fires one
 * as its gun's secondary weapon, with the Skill the underbarrel itself names. A Microwaver, Shrieker or Stun Gun
 * Underbarrel is "fired with the gun's own Skill": once it's in a gun, that gun's Skill is written on it.
 *
 * What reads plain data is pure (the tests import it).
 */
/** Upgrade flag: { hostSkill: true } for an underbarrel fired with its gun's own Skill. */
export const UNDER_FLAG = "underbarrel";

/** The book's, by name, for copies made before they carried the flag (a test keeps this in step with the pack). */
export const HOST_SKILL = ["microwaver underbarrel", "shrieker underbarrel", "stun gun underbarrel"];

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** Is this an underbarrel fired with its gun's own Skill? */
export function hostSkillOf(item) {
  if (item?.type !== "itemUpgrade") return false;
  const flag = item.flags?.[MODULE_ID]?.[UNDER_FLAG];
  return flag ? !!flag.hostSkill : HOST_SKILL.includes(norm(item.name));
}

/**
 * What to write so each such underbarrel in a weapon fires with that weapon's Skill. One that's loose keeps the
 * Skill it has. `items`: an owner's items as plain data ({ id, type, name, flags, system }).
 * @returns {object[]} item updates ({ _id, "system.weaponSkill" })
 */
export function hostSkillUpdates(items = []) {
  const byId = new Map(items.map((i) => [i.id ?? i._id, i]));
  const updates = [];
  for (const w of items.filter((i) => i.type === "weapon")) {
    const skill = w.system?.weaponSkill;
    if (!skill) continue;
    for (const id of w.system?.installedItems?.list ?? []) {
      const u = byId.get(id);
      if (hostSkillOf(u) && u.system?.weaponSkill !== skill) updates.push({ _id: id, "system.weaponSkill": skill });
    }
  }
  return updates;
}

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, flags: i.flags, system: i.system });

export const Underbarrels = {
  /** Bring an owner's underbarrels to their guns' Skills. Returns how many changed. */
  async sync(actor) {
    if (!actor?.items || !actor.isOwner) return 0;
    const updates = hostSkillUpdates([...actor.items].map(plain));
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
    return updates.length;
  }
};
