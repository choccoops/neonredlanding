import { MODULE_ID } from "../constants.js";
import { Compat } from "../compat.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * Guns that come apart (the Militech Stalker, Item Compendium Ch.01, HOUSE RULE). Such a gun has
 * `flags.cpr-neon-hub.modular` = { apart: boolean }.
 *
 * - In pieces it's concealable, isn't in anyone's hands and can't be: equipping it is refused.
 * - It has no 2070 type of its own. Putting it together (1 minute) fits one of the Rebuilds its
 *   owner carries (Power, Smart, Tech: an itemUpgrade named "<Type> Rebuild"): they're asked which,
 *   and it's installed by Cyberpunk RED's own install, so the gun's slots and the sheet agree.
 *   With no Rebuild carried it can't be put together.
 * - Breaking it down (1 minute) takes the Rebuild out again: it's back in their inventory.
 *
 * What reads plain data is pure (the tests import it).
 */
export const REBUILD = /\b(Power|Smart|Tech) Rebuild\b/i;

/** Is this a gun that comes apart? */
export const isModular = (item) => item?.type === "weapon" && !!item.flags?.[MODULE_ID]?.modular;

/** Is it in pieces now? */
export const isApart = (item) => isModular(item) && item.flags[MODULE_ID].modular.apart !== false;

/** A Rebuild's type ("power", "smart", "tech"), or null when the item isn't one. */
export function rebuildType(item) {
  if (item?.type !== "itemUpgrade") return null;
  const flag = item.flags?.[MODULE_ID]?.rebuild2070;
  if (flag) return String(flag);
  const m = REBUILD.exec(String(item.name ?? ""));
  return m ? m[1].toLowerCase() : null;
}

/** The Rebuilds fitted in a gun now. `items`: the owner's items as plain data ({ _id, name, type, flags }). */
export function fitted(weapon, items = []) {
  const ids = new Set(weapon?.system?.installedItems?.list ?? []);
  return items.filter((i) => ids.has(i._id) && rebuildType(i));
}

/** The Rebuilds someone carries that could go in: theirs, and not fitted in anything. */
export function spare(items = []) {
  const taken = new Set(items.flatMap((i) => i.system?.installedItems?.list ?? []));
  return items.filter((i) => rebuildType(i) && !taken.has(i._id) && !i.system?.isInstalled);
}

/** What changes on the gun itself when it's put together or broken down. */
export function stateUpdate(apart) {
  return {
    [`flags.${MODULE_ID}.modular.apart`]: !!apart,
    "system.concealable.concealable": !!apart,
    ...(apart ? { "system.concealable.isConcealed": false, "system.equipped": "carried" } : {})
  };
}

const plain = (i) => ({ _id: i.id ?? i._id, name: i.name, type: i.type, system: i.system, flags: i.flags });

export const Modular = {
  init() {
    // In pieces it can't be drawn: put it together first.
    Hooks.on("preUpdateItem", (item, changes) => {
      if (!isApart(item) || changes?.system?.equipped !== "equipped") return true;
      ui.notifications?.warn(L("NEONHUB.Modular.EquipApart", { item: item.name }));
      return false;
    });
    Hooks.on("renderActorSheet", (sheet, html) => {
      try {
        this.decorate(sheet, html);
      } catch (err) {
        console.warn(`${MODULE_ID} | modular weapons`, err);
      }
    });
  },

  /** Ask which Rebuild goes in (tests replace it). Returns the item's id, or null. */
  async pick(weapon, choices) {
    return Compat.DialogV2.wait({
      window: { title: L("NEONHUB.Modular.PickTitle", { item: weapon.name }) },
      content: `<p>${L("NEONHUB.Modular.PickHint", { item: esc(weapon.name) })}</p>`,
      buttons: choices.map((c) => ({ action: c.id ?? c._id, label: c.name })),
      rejectClose: false
    });
  },

  _card(actor, title, lines) {
    return ChatMessage.create({
      content: `<div class="neon-hub-card"><h3>${title}</h3>${lines.filter(Boolean).map((l) => `<p>${l}</p>`).join("")}</div>`,
      speaker: ChatMessage.getSpeaker({ actor })
    });
  },

  /**
   * Put a modular gun together: its owner picks one of the Rebuilds they carry, and it's fitted.
   * @returns {Promise<{ ok: boolean, reason?: string, rebuild?: string }>}
   */
  async assemble(weapon, { rebuildId = null } = {}) {
    const actor = weapon?.actor ?? weapon?.parent ?? null;
    if (!isModular(weapon) || !actor) return { ok: false, reason: "notModular" };
    if (!weapon.isOwner) return { ok: false, reason: "notYours" };
    if (!isApart(weapon)) return { ok: false, reason: "together" };
    const items = [...actor.items].map(plain);
    const choices = spare(items);
    if (!choices.length) {
      ui.notifications?.warn(L("NEONHUB.Modular.NoRebuild", { item: weapon.name }));
      return { ok: false, reason: "noRebuild" };
    }
    const id = rebuildId ?? (await this.pick(weapon, choices));
    const chosen = id ? actor.items.get(id) : null;
    if (!chosen || !choices.some((c) => c._id === id)) return { ok: false, reason: "cancelled" };
    // A Rebuild left in it some other way comes out first: one per weapon.
    const old = fitted(weapon, items).map((i) => actor.items.get(i._id)).filter(Boolean);
    if (old.length) await weapon.uninstallItems(old);
    const done = await weapon.installItems([chosen]);
    if (done === false || !(weapon.system?.installedItems?.list ?? []).includes(chosen.id)) {
      ui.notifications?.warn(L("NEONHUB.Modular.WontFit", { item: weapon.name, rebuild: chosen.name }));
      return { ok: false, reason: "wontFit" };
    }
    await weapon.update(stateUpdate(false));
    const type = rebuildType(plain(chosen));
    await this._card(actor, L("NEONHUB.Modular.Assembled", { name: esc(actor.name), item: esc(weapon.name) }), [
      L("NEONHUB.Modular.AssembledText", { rebuild: esc(chosen.name), type: L(`NEONHUB.Modular.Type.${type}`) }),
      L("NEONHUB.Modular.Minute")
    ]);
    return { ok: true, rebuild: type };
  },

  /**
   * Break a modular gun down: its Rebuild comes out and stays in the owner's inventory, and the gun
   * is concealable and out of their hands.
   */
  async disassemble(weapon) {
    const actor = weapon?.actor ?? weapon?.parent ?? null;
    if (!isModular(weapon) || !actor) return { ok: false, reason: "notModular" };
    if (!weapon.isOwner) return { ok: false, reason: "notYours" };
    if (isApart(weapon)) return { ok: false, reason: "apart" };
    const out = fitted(weapon, [...actor.items].map(plain)).map((i) => actor.items.get(i._id)).filter(Boolean);
    if (out.length) await weapon.uninstallItems(out);
    await weapon.update(stateUpdate(true));
    await this._card(actor, L("NEONHUB.Modular.Disassembled", { name: esc(actor.name), item: esc(weapon.name) }), [
      out.length ? L("NEONHUB.Modular.DisassembledText", { rebuild: esc(out.map((i) => i.name).join(", ")) }) : null,
      L("NEONHUB.Modular.Concealable"),
      L("NEONHUB.Modular.Minute")
    ]);
    return { ok: true, rebuilds: out.map((i) => i.name) };
  },

  /** Whichever it isn't. */
  toggle(weapon) {
    return isApart(weapon) ? this.assemble(weapon) : this.disassemble(weapon);
  },

  /** What a modular gun can do next, for another module's buttons: { apart, label, icon } or null. */
  state(weapon) {
    if (!isModular(weapon)) return null;
    const apart = isApart(weapon);
    return { apart, label: L(`NEONHUB.Modular.${apart ? "Assemble" : "Disassemble"}`), icon: apart ? "fa-solid fa-screwdriver-wrench" : "fa-solid fa-suitcase" };
  },

  /** A button on each modular gun's row of the sheet's Gear tab. */
  decorate(sheet, html) {
    const actor = sheet.actor ?? sheet.document;
    if (!actor?.items || !sheet.isEditable) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;
    for (const row of root.querySelectorAll("li.item[data-item-id]")) {
      const item = actor.items.get(row.dataset.itemId);
      const st = item ? this.state(item) : null;
      const actions = row.querySelector(".gear-actions");
      if (!st || !actions || row.dataset.neonHubModular) continue;
      row.dataset.neonHubModular = "1";
      const button = document.createElement("a");
      button.className = "item-action neon-hub-modular";
      button.dataset.tooltip = st.label;
      button.setAttribute("aria-label", st.label);
      button.innerHTML = `<i class="${st.icon}"></i>`;
      button.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.toggle(item).catch((err) => console.warn(`${MODULE_ID} | modular weapons`, err));
      });
      actions.prepend(button);
    }
  }
};
