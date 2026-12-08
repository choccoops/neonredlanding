import { MODULE_ID, ROLES, roleNamed } from "./constants.js";
import { cprSlug } from "./lifestyle/ls-data.js";

const { getProperty, hasProperty, deepClone } = foundry.utils;

/**
 * The few Cyberpunk RED - CORE data paths this module touches,
 * verified against the v0.92.4 source. Each checks before use so a system
 * update that renames a field degrades instead of throwing.
 */
export const CPR = {
  hasWealth(actor) {
    return !!actor
      && hasProperty(actor, "system.wealth.value")
      && Array.isArray(getProperty(actor, "system.wealth.transactions"));
  },

  getWealth(actor) {
    return Math.floor(Number(getProperty(actor, "system.wealth.value")) || 0);
  },

  /**
   * Change eurobucks and record it in the CPR wealth ledger, awaiting the update.
   * Writes the same entry CPRActor.deltaLedgerProperty writes (which does not await its own update).
   */
  async changeWealth(actor, delta, reason, userName = game.user.name) {
    delta = Math.trunc(Number(delta) || 0);
    if (!delta) return;
    if (!this.hasWealth(actor)) throw new Error(game.i18n.format("NEONHUB.Error.NoWealth", { name: actor.name }));
    await this.changeLedger(actor, "wealth", delta, reason, userName);
  },

  /** A character with a CPR ledger ("wealth", "reputation", "improvementPoints"). */
  hasLedger(actor, property) {
    return !!actor
      && hasProperty(actor, `system.${property}.value`)
      && Array.isArray(getProperty(actor, `system.${property}.transactions`));
  },

  /** Change a CPR ledger value and record it the way the system's own ledger does. */
  async changeLedger(actor, property, delta, reason, userName = game.user.name) {
    delta = Math.trunc(Number(delta) || 0);
    if (!delta) return;
    if (!this.hasLedger(actor, property)) throw new Error(game.i18n.format("NEONHUB.Error.NoLedger", { name: actor.name }));
    const total = (Math.floor(Number(getProperty(actor, `system.${property}.value`)) || 0) + delta);
    const transactions = deepClone(getProperty(actor, `system.${property}.transactions`) ?? []);
    transactions.push([this._ledgerSentence(property, delta, total), userName ? `${reason} - ${userName}` : reason]);
    await actor.update({ [`system.${property}.value`]: total, [`system.${property}.transactions`]: transactions });
  },

  _ledgerSentence(property, delta, total) {
    const key = delta > 0 ? "CPR.ledger.increaseSentence" : "CPR.ledger.decreaseSentence";
    if (game.i18n.has(key)) return game.i18n.format(key, { property, amount: Math.abs(delta), total });
    return `${property} ${delta > 0 ? "increased" : "decreased"} by ${Math.abs(delta)} to ${total}`;
  },

  /* ---------------------------------------- */
  /*  Humanity                                */
  /* ---------------------------------------- */

  hasHumanity(actor) {
    return hasProperty(actor, "system.derivedStats.humanity.value") && hasProperty(actor, "system.derivedStats.humanity.max");
  },

  getHumanity(actor) {
    const h = getProperty(actor, "system.derivedStats.humanity") ?? {};
    return { value: Number(h.value) || 0, max: Number(h.max) || 0 };
  },

  /**
   * Recalculate maximum Humanity after something that changes it switches on or off (an item whose
   * effect adds to it, like the 2070 Fresh Food). The system stores the maximum and only works it out
   * again when cyberware changes, so without this the effect shows on the item and nowhere else.
   * @returns {boolean} true when the maximum moved
   */
  async syncMaxHumanity(actor) {
    if (!this.hasHumanity(actor) || typeof actor?._calcMaxHumanity !== "function" || typeof actor.setMaxHumanity !== "function") return false;
    let want;
    try {
      want = actor._calcMaxHumanity();
    } catch {
      return false;
    }
    if (!Number.isFinite(want) || Math.max(0, want) === this.getHumanity(actor).max) return false;
    try {
      // Below zero the system's own field refuses the number: the maximum is 0 then.
      if (want < 0) await actor.update({ "system.derivedStats.humanity.max": 0 });
      else await actor.setMaxHumanity();
      // The system brings Humanity down with its maximum only when the two were equal.
      const now = this.getHumanity(actor);
      if (now.value > now.max) await actor.update({ "system.derivedStats.humanity.value": now.max, "system.stats.emp.value": Math.floor(now.max / 10) });
    } catch (err) {
      console.warn(`${MODULE_ID} | setMaxHumanity failed for ${actor.name}`, err);
      return false;
    }
    return true;
  },

  /**
   * Restore Humanity up to maximum, record it in the Humanity ledger, then let CPR
   * re-sync EMP from Humanity the way the system does after any Humanity change.
   * @returns {number} the amount actually restored
   */
  async restoreHumanity(actor, amount, reason) {
    if (!this.hasHumanity(actor)) return 0;
    const { value, max } = this.getHumanity(actor);
    const gained = Math.max(0, Math.min(Math.floor(amount), max - value));
    if (!gained) return 0;
    const total = value + gained;
    const update = { "system.derivedStats.humanity.value": total };
    const ledger = getProperty(actor, "system.derivedStats.humanity.transactions");
    if (Array.isArray(ledger)) {
      update["system.derivedStats.humanity.transactions"] = [
        ...deepClone(ledger),
        [this._ledgerSentence("humanity", gained, total), `${reason} - ${game.user.name}`]
      ];
    }
    await actor.update(update);
    if (typeof actor.setMaxHumanity === "function") {
      try {
        await actor.setMaxHumanity();
      } catch (err) {
        console.warn(`${MODULE_ID} | setMaxHumanity failed for ${actor.name}`, err);
      }
    }
    return gained;
  },

  /**
   * Take Humanity away (it can go below zero: Cyberpsychosis), record it in the Humanity
   * ledger and let CPR re-sync EMP. Maximum Humanity is untouched.
   * @returns {number} the amount lost
   */
  async loseHumanity(actor, amount, reason) {
    if (!this.hasHumanity(actor)) return 0;
    const lost = Math.max(0, Math.floor(amount));
    if (!lost) return 0;
    const total = this.getHumanity(actor).value - lost;
    const update = { "system.derivedStats.humanity.value": total };
    const ledger = getProperty(actor, "system.derivedStats.humanity.transactions");
    if (Array.isArray(ledger)) {
      update["system.derivedStats.humanity.transactions"] = [
        ...deepClone(ledger),
        [this._ledgerSentence("humanity", -lost, total), `${reason} - ${game.user.name}`]
      ];
    }
    await actor.update(update);
    if (typeof actor.setMaxHumanity === "function") {
      try {
        await actor.setMaxHumanity();
      } catch (err) {
        console.warn(`${MODULE_ID} | setMaxHumanity failed for ${actor.name}`, err);
      }
    }
    return lost;
  },

  /** A skill's roll base on an actor: STAT + level + Active Effect bonus, or null if they lack it. */
  skillBase(actor, skillName) {
    const skill = actor?.items?.find((i) => i.type === "skill" && i.name === skillName);
    if (!skill) return null;
    const stat = String(getProperty(skill, "system.stat") ?? "");
    const statValue = Number(getProperty(actor, `system.stats.${stat}.value`)) || 0;
    const level = Number(getProperty(skill, "system.level")) || 0;
    const bonus = Number(actor?.bonuses?.[cprSlug(skillName)]) || 0;
    return { stat, statValue, level, bonus, base: statValue + level + bonus };
  },

  /* ---------------------------------------- */
  /*  Roles                                   */
  /* ---------------------------------------- */

  /** Every core role this actor has, by role item name and active role (a "Rockerboy" role item is the Rocker). */
  roles(actor) {
    const names = new Set();
    const active = getProperty(actor, "system.roleInfo.activeRole");
    if (active) names.add(String(active));
    for (const item of actor?.items ?? []) if (item.type === "role") names.add(item.name);
    const has = new Set([...names].map(roleNamed));
    return ROLES.filter((r) => has.has(r));
  },

  isCharacter(actor) {
    return actor?.type === "character";
  }
};
