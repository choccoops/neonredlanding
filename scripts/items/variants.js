import { MODULE_ID } from "../constants.js";
import { Compat } from "../compat.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * Upgrades that are several in one entry (Item Compendium): Burst Mod Internals is Fixed, Bimodal or Selective, a
 * Bladesmith's edge one of five, Modified Plating Electric, Thermal or Toxic, Weapon Tuning one choice in each of
 * four rows. Once one is fitted its owner is asked which, and the answer is kept on the upgrade as
 * flags.cpr-neon-hub.variant (Neon Combat Manager reads the same flag): one lowercase word, or for Weapon Tuning
 * its four words in row order with a space between.
 *
 * What the choice changes that Cyberpunk RED can hold is written with it:
 * - Burst Mod Internals, Fixed or Bimodal: no Autofire or Suppressive Fire (the Autofire plan's "none");
 * - Weapon Tuning: +1 slot and +3 damage as the upgrade's own modifiers.
 * The rest (a penalty, a reload, a rule on the hit) is the table's, or Neon Combat Manager's.
 *
 * What reads plain data is pure (the tests import it).
 */
/** Upgrade flag: the choice made. */
export const VARIANT_FLAG = "variant";

/**
 * The entries with a choice, by how their name starts. `options`: one of these; `rows`: one of each row's.
 * (A test keeps the names in step with the pack.)
 */
export const VARIANTS = [
  { key: "burstMod", name: "burst mod internals", options: ["fixed", "bimodal", "selective"] },
  { key: "bladesmith", name: "bladesmith", options: ["barbed", "guided", "serrated", "sharpened", "volatile"] },
  { key: "modifiedPlating", name: "modified plating", options: ["electric", "thermal", "toxic"] },
  { key: "nanoweave", name: "nanoweave rebuild", options: ["insulated", "multilayered", "padded"] },
  { key: "monoblade", name: "monoblade rebuild", options: ["basic", "tuned", "perfected"] },
  { key: "tires", name: "racing/offroad tires", options: ["racing", "offroad"] },
  {
    key: "weaponTuning", name: "weapon tuning",
    rows: { accuracy: ["dmgminus", "hitminus"], ergonomics: ["slot", "hitplus"], power: ["dmgplus", "ablation"], weight: ["reload", "heavy"] }
  }
];

const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const flagsOf = (doc) => doc?.flags?.[MODULE_ID] ?? {};

/** The choice an upgrade offers ({ key, name, options } or { key, name, rows }), or null. */
export function variantSpec(item) {
  if (item?.type !== "itemUpgrade") return null;
  const n = norm(item.name);
  return VARIANTS.find((v) => n === v.name || n.startsWith(`${v.name} `) || n.startsWith(`${v.name}(`)) ?? null;
}

/** Is this a whole answer for that entry? */
export function validVariant(spec, value) {
  const v = String(value ?? "").trim().toLowerCase();
  if (!spec || !v) return false;
  if (spec.options) return spec.options.includes(v);
  const words = v.split(/\s+/);
  const rows = Object.values(spec.rows);
  return words.length === rows.length && rows.every((r, i) => r.includes(words[i]));
}

/**
 * The choice made on an upgrade: its flag, else the one option its name still carries (a copy renamed
 * "Bladesmith (Barbed)"); null while nothing was chosen.
 */
export function variantOf(item) {
  const spec = variantSpec(item);
  if (!spec) return null;
  const flag = String(flagsOf(item)[VARIANT_FLAG] ?? "").trim().toLowerCase();
  if (validVariant(spec, flag)) return flag;
  if (!spec.options) return null;
  const named = spec.options.filter((o) => new RegExp(`\\b${o}\\b`, "i").test(String(item.name ?? "")));
  return named.length === 1 ? named[0] : null;
}

/** A Weapon Tuning's choice by row ({ accuracy, ergonomics, power, weight }), or null. */
export function tuningOf(item) {
  const spec = variantSpec(item);
  const v = spec?.rows ? variantOf(item) : null;
  if (!v) return null;
  const words = v.split(/\s+/);
  return Object.fromEntries(Object.keys(spec.rows).map((row, i) => [row, words[i]]));
}

const modifier = (value) => ({ type: "modifier", value, isSituational: false, onByDefault: false });

/**
 * What a choice writes on the upgrade itself, as an update ({ path: value }); `-=` removes a flag.
 * @param {object} item - the upgrade
 * @param {string} value - a valid answer
 */
export function variantUpdate(item, value) {
  const spec = variantSpec(item);
  const v = String(value ?? "").trim().toLowerCase();
  if (!validVariant(spec, v)) return null;
  const out = { [`flags.${MODULE_ID}.${VARIANT_FLAG}`]: v };
  if (spec.key === "burstMod") {
    // Fixed fires bursts only, Bimodal single shots or bursts: neither has Autofire or Suppressive Fire.
    if (v === "selective") {
      if (flagsOf(item).autofireMod !== undefined) out[`flags.${MODULE_ID}.-=autofireMod`] = null;
    } else out[`flags.${MODULE_ID}.autofireMod`] = { none: true };
  }
  if (spec.key === "weaponTuning") {
    const words = v.split(/\s+/);
    out["system.modifiers.slots"] = modifier(words.includes("slot") ? 1 : 0);
    out["system.modifiers.damage"] = modifier(words.includes("dmgplus") ? 3 : 0);
  }
  return out;
}

/** The upgrades in a host's install list that still wait for their choice. `resolve`: id -> item. */
export function unpicked(host, resolve) {
  return (host?.system?.installedItems?.list ?? []).map(resolve).filter((u) => variantSpec(u) && !variantOf(u));
}

export const Variants = {
  /** Called after a choice changed what a weapon's attachments make of it (weapon-mods.js sets it: no import cycle). */
  reapply: null,

  init() {
    Hooks.on("updateItem", (item, changes, options, userId) => {
      if (userId !== game.user.id || !item.parent?.items) return;
      const refit = changes?.system?.installedItems !== undefined || Object.keys(changes ?? {}).some((k) => k.startsWith("system.installedItems"));
      if (refit) this.after(item).catch((err) => console.warn(`${MODULE_ID} | upgrade options`, err));
    });
  },

  /** Something was fitted: ask for the choice of each upgrade in it that has none yet. */
  async after(host) {
    const actor = host?.parent;
    if (!actor?.items || !actor.isOwner) return;
    for (const up of unpicked(host, (id) => actor.items.get(id))) await this.pick(up);
  },

  /**
   * Ask which option a fitted upgrade is (or take the one named), keep it, and write what it changes.
   * @param {Item} upgrade
   * @param {string|null} value - an option id, or for Weapon Tuning four ids in row order ("dmgminus slot dmgplus reload")
   * @returns {Promise<string|null>} the choice, or null when it has none to make or nothing was picked
   */
  async pick(upgrade, value = null) {
    const spec = variantSpec(upgrade);
    if (!spec) return null;
    const picked = value ?? (await (spec.rows ? this.askRows(upgrade, spec) : this.askOption(upgrade, spec)));
    const update = variantUpdate(upgrade, picked);
    if (!update) return null;
    await upgrade.update(update);
    const actor = upgrade.parent;
    const host = actor?.items ? [...actor.items].find((i) => (i.system?.installedItems?.list ?? []).includes(upgrade.id)) : null;
    if (host?.type === "weapon" && typeof this.reapply === "function") await this.reapply(host);
    return String(picked).trim().toLowerCase();
  },

  askOption(upgrade, spec) {
    return Compat.DialogV2.wait({
      window: { title: L("NEONHUB.Variants.Title", { mod: upgrade.name }) },
      content: `<p>${L(`NEONHUB.Variants.Hint.${spec.key}`, { mod: esc(upgrade.name) })}</p>`,
      buttons: spec.options.map((o) => ({ action: o, label: L(`NEONHUB.Variants.Option.${spec.key}.${o}`) })),
      rejectClose: false
    });
  },

  async askRows(upgrade, spec) {
    const rows = Object.entries(spec.rows).map(([row, options]) => `<div class="form-group"><label>${L(`NEONHUB.Variants.Row.${row}`)}</label><select name="${row}">${
      options.map((o) => `<option value="${o}">${L(`NEONHUB.Variants.Option.${spec.key}.${o}`)}</option>`).join("")}</select></div>`).join("");
    const out = await Compat.DialogV2.wait({
      window: { title: L("NEONHUB.Variants.Title", { mod: upgrade.name }) },
      content: `<p>${L(`NEONHUB.Variants.Hint.${spec.key}`, { mod: esc(upgrade.name) })}</p>${rows}`,
      buttons: [{
        action: "ok", label: L("NEONHUB.Variants.Confirm"), default: true,
        callback: (event, button) => Object.keys(spec.rows).map((row) => button.form?.elements?.[row]?.value ?? "").join(" ")
      }],
      rejectClose: false
    });
    return typeof out === "string" ? out : null;
  }
};
