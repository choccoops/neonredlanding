import { MODULE_ID } from "../constants.js";

/**
 * Chrome whose penalty only bites below a threshold (Item Compendium, Cyberware): Dense Marrow's −1 REF, DEX
 * and MOVE "unless you have BODY 13+ or a full-body conversion", a Needle Leg's −1 MOVE "without Athletics
 * Skill Base 13+". The piece carries the penalty as an ordinary effect; while its owner meets the threshold the
 * effect is suppressed, the way Cyberpunk RED suppresses the effects of chrome that isn't installed. Nothing is
 * written: it's asked each time the character's numbers are worked out.
 *
 * BODY is read as the sheet will show it: the character's own, with what their other effects make of it (a
 * Grafted Muscle's +2, a Linear Frame's 14). A Skill Base is its STAT plus the Skill's level.
 *
 * What reads plain data is pure (the tests import it).
 */
/** Chrome flag: { body?: n, fbc?: true, skill?: { name, base } }: its effects are off while any of these is met. */
export const UNLESS_FLAG = "effectUnless";
const FULL_BORG = "cpr-neon-full-borg";
const WRAPPED = Symbol.for(`${MODULE_ID}.conditionalEffects`);

/** The book's pieces by name, for copies made before they carried the flag (a test keeps this in step with the pack). */
export const CONDITIONAL = {
  "dense marrow": { body: 13, fbc: true },
  "heavy subdermal plating": { body: 14, fbc: true },
  "n-tech barrage cyberarm": { body: 9 },
  "neo-soviet cyberarm": { body: 8 },
  "needle leg": { skill: { name: "Athletics", base: 13 } }
};

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** The threshold that switches a piece's effects off, or null. */
export function unlessOf(item) {
  if (item?.type !== "cyberware") return null;
  return item.flags?.[MODULE_ID]?.[UNLESS_FLAG] ?? CONDITIONAL[norm(item.name)] ?? null;
}

/**
 * A number with Active Effect changes applied, as Foundry applies them: by priority (its mode × 10 unless set),
 * ADD (2), MULTIPLY (1), DOWNGRADE (3), UPGRADE (4), OVERRIDE (5).
 * @param {number} base
 * @param {{ mode: number, value: string|number, priority?: number|null }[]} changes
 */
export function statWith(base, changes = []) {
  let v = Number(base) || 0;
  const sorted = [...changes].map((c) => ({ ...c, priority: c.priority ?? Number(c.mode) * 10 })).sort((a, b) => a.priority - b.priority);
  for (const c of sorted) {
    const n = Number(c.value);
    if (!Number.isFinite(n)) continue;
    switch (Number(c.mode)) {
      case 1: v *= n; break;
      case 2: v += n; break;
      case 3: v = Math.min(v, n); break;
      case 4: v = Math.max(v, n); break;
      case 5: v = n; break;
      default: break;
    }
  }
  return v;
}

/**
 * Is a threshold met, pure.
 * @param {object} unless - { body, fbc, skill: { name, base } }
 * @param {{ body: number, fbc: boolean, skillBase: (name: string) => number }} who
 */
export function unlessMet(unless, who) {
  if (!unless) return false;
  if (unless.fbc && who.fbc) return true;
  if (unless.body && (Number(who.body) || 0) >= unless.body) return true;
  if (unless.skill && (Number(who.skillBase?.(unless.skill.name)) || 0) >= unless.skill.base) return true;
  return false;
}

/** Is this character in a Full Body Conversion? As Neon Combat Manager reads it: the Full Borg module's marks, else the chrome's name. */
export function isBorg(actor) {
  const f = actor?.flags?.[FULL_BORG];
  if (f?.fbc?.body || f?.fbcBody) return true;
  return [...(actor?.items ?? [])].some((i) => !!i.flags?.[FULL_BORG]?.body
    || (i.type === "cyberware" && installed(i) && /\bfbc\b|full[- ]body (?:conversion|cyborg|replacement)/i.test(i.name ?? "")));
}

function installed(item) {
  try {
    return !!item.system?.isInstalled;
  } catch {
    return false;
  }
}

function suppressed(item) {
  try {
    return typeof item.areEffectsSuppressed === "function" ? !!item.areEffectsSuppressed() : false;
  } catch {
    return false;
  }
}

export const ConditionalEffects = {
  /**
   * A character's STAT with their effects, before Foundry has applied them. `skip(item)`: whose effects to leave out.
   */
  stat(actor, name, skip = () => false) {
    const base = actor?._source?.system?.stats?.[name]?.value ?? actor?.system?.stats?.[name]?.value ?? 0;
    const key = `system.stats.${name}.value`;
    const changes = [];
    for (const item of actor?.items ?? []) {
      const effects = [...(item.effects ?? [])].filter((e) => !e.disabled && e.transfer !== false && (e.changes ?? []).some((c) => c.key === key));
      if (!effects.length || skip(item) || suppressed(item)) continue;
      for (const e of effects) changes.push(...e.changes.filter((c) => c.key === key));
    }
    for (const e of actor?.effects ?? []) if (!e.disabled) changes.push(...(e.changes ?? []).filter((c) => c.key === key));
    return statWith(base, changes);
  },

  /** A Skill's Base: its STAT plus its level. Chrome whose own penalty hangs on a Skill is left out of the STAT. */
  skillBase(actor, skillName) {
    const skill = [...(actor?.items ?? [])].find((i) => i.type === "skill" && norm(i.name) === norm(skillName));
    if (!skill) return 0;
    const stat = this.stat(actor, skill.system?.stat, (item) => {
      const u = unlessOf(item);
      return !!u && (!!u.skill || this.met(item, actor));
    });
    return stat + (Number(skill.system?.level) || 0);
  },

  /** Does this piece's owner meet its threshold (so its effects are off)? */
  met(item, actor = item?.actor ?? item?.parent) {
    const unless = unlessOf(item);
    if (!unless || !actor?.items) return false;
    return unlessMet(unless, {
      fbc: unless.fbc ? isBorg(actor) : false,
      // BODY without any piece that waits on a threshold itself: none of them changes BODY.
      body: unless.body ? this.stat(actor, "body", (i) => !!unlessOf(i)) : 0,
      skillBase: (name) => this.skillBase(actor, name)
    });
  },

  /** An effect asks its item whether it's suppressed (CPR's determineSuppression): a piece whose threshold is met says yes. */
  patch(effectProto = CONFIG.ActiveEffect?.documentClass?.prototype) {
    if (!effectProto || typeof effectProto.determineSuppression !== "function" || effectProto[WRAPPED]) return false;
    effectProto[WRAPPED] = true;
    const determine = effectProto.determineSuppression;
    effectProto.determineSuppression = function (...args) {
      const out = determine.apply(this, args);
      try {
        if (this.system && !this.system.isSuppressed && !this.disabled && ConditionalEffects.met(this.parent)) this.system.isSuppressed = true;
      } catch (err) {
        console.warn(`${MODULE_ID} | conditional effects`, err);
      }
      return out;
    };
    return true;
  }
};
