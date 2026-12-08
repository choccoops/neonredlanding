import { MODULE_ID, TEMPLATE_PATH } from "../constants.js";
import { Compat, Notify } from "../compat.js";
import { CredStore } from "./cred-store.js";
import { TeamStore } from "./team-store.js";
import { rankAt, signed } from "./cred-data.js";
import { BACKUP_TIERS, DRONES, HIRING_FEE, JOBS, LOYALTY_DEEDS, TEAMWORK_PERKS, backupAt, freeSlots, teamworkAt } from "./team-data.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));
const DIALOG = ["neon-hub", "nh-cal-dialog", "nh-cred-dialog"];
const warn = (err) => Notify.warn(err?.message ?? String(err));

/**
 * Role Perks: everything a Ganger's Backup Rank or an Exec's Teamwork Rank gives, in one window. The Role is the
 * gang or corp the character is a member of in Street Cred, and the Rank is their Standing with it: this window
 * reads that and never a Role item. Players see their own characters; the GM sees and runs anyone's.
 */
export class EarnedRoleApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static instance = null;

  static DEFAULT_OPTIONS = {
    id: `${MODULE_ID}-role`,
    classes: ["neon-hub", "nh-cal-app", "nh-cred-app", "nh-role-app"],
    tag: "div",
    window: { title: "NEONHUB.Role.Title", icon: "fa-solid fa-id-badge", resizable: true },
    position: { width: 860, height: 720 },
    actions: {
      pick: EarnedRoleApp.#onPick,
      openCred: EarnedRoleApp.#onOpenCred,
      callBackup: EarnedRoleApp.#onCallBackup,
      hire: EarnedRoleApp.#onHire,
      hireDrone: EarnedRoleApp.#onHireDrone,
      loyalty: EarnedRoleApp.#onLoyalty,
      save: EarnedRoleApp.#onSave,
      lose: EarnedRoleApp.#onLose,
      dismiss: EarnedRoleApp.#onDismiss,
      replace: EarnedRoleApp.#onReplace,
      endSession: EarnedRoleApp.#onEndSession,
      openMember: EarnedRoleApp.#onOpenMember,
      swapHousing: EarnedRoleApp.#onSwapHousing,
      sync: EarnedRoleApp.#onSync,
      removeOldRole: EarnedRoleApp.#onRemoveOldRole
    }
  };

  static PARTS = {
    main: { template: `${TEMPLATE_PATH}/cred/role.hbs`, scrollable: [".nh-cred-scroll", ".nh-cred-rail-list"] }
  };

  constructor(options = {}) {
    super(options);
    this.actorUuid = options.actorUuid ?? null;
    /** The Loyalty deed picked for each team member, kept while the window redraws. */
    this.deeds = {};
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    for (const select of this.element.querySelectorAll("select[data-deed-for]")) {
      const id = select.dataset.deedFor;
      if (this.deeds[id]) select.value = this.deeds[id];
      select.addEventListener("change", () => {
        this.deeds[id] = select.value;
      });
    }
  }

  /** Open Role Perks (on a character, by Actor or uuid). */
  static open(actor = null) {
    const uuid = typeof actor === "string" ? actor : actor?.uuid ?? null;
    this.instance ??= new this({ actorUuid: uuid });
    if (uuid) this.instance.actorUuid = uuid;
    this.instance.render({ force: true });
    this.instance.bringToFront?.();
    return this.instance;
  }

  static refresh() {
    if (this.instance?.rendered) this.instance.render();
  }

  get actor() {
    const list = CredStore.characters();
    return list.find((a) => a.uuid === this.actorUuid) ?? list.find((a) => a.id === game.user.character?.id) ?? list[0] ?? null;
  }

  async _prepareContext() {
    const isGM = game.user.isGM;
    const actor = this.actor;
    const context = { isGM, none: !actor };
    context.rail = CredStore.characters().map((a) => {
      const r = CredStore.earnedRole(a);
      return { uuid: a.uuid, name: a.name, img: a.img, active: a.uuid === actor?.uuid, role: r ? L(`NEONHUB.Role.Short.${r.role}`, { rank: r.rank }) : "" };
    });
    if (!actor) return context;
    const role = CredStore.earnedRole(actor);
    context.actor = { uuid: actor.uuid, name: actor.name, img: actor.img };
    context.oldRoles = isGM ? TeamStore.oldRoleItems(actor).map((i) => i.name).join(", ") : "";
    // What a character who was let go still holds (a world from before this, a perk the GM is yet to take back).
    const stray = TeamStore.perkItems(actor).length + TeamStore.roster(actor).members.length;
    if (!role) {
      context.empty = true;
      context.stray = isGM && stray > 0;
      return context;
    }
    context.role = {
      isExec: role.role === "exec",
      isGanger: role.role === "ganger",
      name: L(`NEONHUB.Role.Name.${role.role}`),
      ability: L(`NEONHUB.Role.Ability.${role.role}`),
      faction: role.faction.name,
      rank: role.rank,
      standing: signed(CredStore.standing(actor, role.faction.id)),
      rule: L(`NEONHUB.Role.Rule.${role.role}`)
    };
    // The Rank they last fell from, off Street Cred's log: what that drop took is marked on the ladder.
    const last = CredStore.person(actor).log.find((e) => e.what === "standing" && e.key === role.faction.id);
    const fell = last && last.from > last.to ? rankAt(last.from) : 0;
    if (role.role === "exec") this.#exec(context, actor, role, isGM, fell);
    else this.#ganger(context, actor, role, fell);
    context.fell = fell > role.rank ? L("NEONHUB.Role.Fell", { from: fell, to: role.rank }) : "";
    return context;
  }

  #exec(context, actor, role, isGM, fell) {
    const now = teamworkAt(role.rank);
    const items = TeamStore.perkItems(actor);
    const roster = TeamStore.roster(actor);
    const clothes = TeamStore.clothes(actor, role.rank);
    const pieces = (list) => list.map((piece) => L(`NEONHUB.Role.Piece.${piece}`)).join(", ");
    context.ladder = TEAMWORK_PERKS.map((p) => {
      const held = p.rank <= role.rank;
      const item = items.find((i) => i.key === p.key);
      const live = p.kind === "housing" || p.kind === "health";
      // A housing or cover perk a higher Rank has replaced is held, but not the one in force.
      const inForce = !live || now[p.kind]?.key === p.key;
      let state = "";
      if (held && live) state = !inForce ? L("NEONHUB.Role.State.Replaced") : item ? L("NEONHUB.Role.State.Applied", { item: item.name }) : L("NEONHUB.Role.State.ByHand");
      // The signing bonus: what's on the sheet, what was handed out and has since been sold or lost (let go,
      // only noted), what is their own (never the corp's), and what was never handed out (a world from before
      // this: the button hands it out).
      const due = held && p.kind === "clothes" && clothes.due.length > 0;
      const gone = held && p.kind === "clothes" && clothes.gone.length > 0;
      if (held && p.kind === "clothes") {
        state = [
          clothes.on.length ? L("NEONHUB.Role.State.Clothes", { items: clothes.on.map((c) => c.name).join(", ") }) : "",
          gone ? L("NEONHUB.Role.State.ClothesGone", { pieces: pieces(clothes.gone) }) : "",
          clothes.own.length ? L("NEONHUB.Role.State.ClothesOwn", { pieces: pieces(clothes.own) }) : "",
          due ? L("NEONHUB.Role.State.ClothesDue", { pieces: pieces(clothes.due) }) : ""
        ].filter(Boolean).join(" ");
      }
      return {
        rank: p.rank, name: L(`NEONHUB.Role.Perk.${p.key}.Name`), text: L(`NEONHUB.Role.Perk.${p.key}.Text`), held, next: p.rank === role.rank + 1,
        lost: !held && p.rank <= fell,
        state, missing: (held && live && inForce && !item) || due, warn: (held && live && inForce && !item) || due || gone, canSwap: isGM && held && inForce && !!item && p.items?.length > 1
      };
    });
    context.missing = isGM && context.ladder.some((p) => p.missing);
    context.team = {
      slots: now.slots,
      drones: now.drones,
      free: freeSlots(roster, role.rank),
      fee: HIRING_FEE,
      deeds: LOYALTY_DEEDS.map((d) => ({ key: d.key, label: `${signed(d.delta)} ${L(`NEONHUB.Role.Deed.${d.key}`)}` })),
      members: roster.members.map((m) => {
        let doc = null;
        try {
          doc = m.actor ? fromUuidSync(m.actor) : null;
        } catch { /* gone */ }
        const person = m.kind === "person";
        return {
          id: m.id, person, drone: !person, lost: !!m.lost,
          name: m.name || doc?.name || "?",
          img: doc?.img ?? "icons/svg/mystery-man.svg",
          actor: doc ? m.actor : "",
          what: person ? L(`NEONHUB.Role.Job.${m.job}`) : L(`NEONHUB.Role.Drone.${m.drone}`),
          cover: person ? m.cover : "",
          loyalty: person ? m.loyalty : null,
          turns: person && m.loyalty <= 0,
          gained: person && m.gained
        };
      })
    };
  }

  #ganger(context, actor, role, fell) {
    const tier = backupAt(role.rank);
    context.ladder = BACKUP_TIERS.map((t) => ({
      rank: t.from === t.to ? `${t.from}` : `${t.from}–${t.to}`,
      name: L(`NEONHUB.Role.Backup.${t.key}`),
      text: `${L("NEONHUB.Role.BackupStats", t)} ${L(`NEONHUB.Role.BackupKit.${t.key}`)}`,
      held: t === tier, past: t.to < role.rank, next: t.from === role.rank + 1, lost: t.from > role.rank && t.from <= fell, state: t === tier ? L("NEONHUB.Role.State.Answers") : ""
    }));
    context.backup = { who: L(`NEONHUB.Role.Backup.${tier.key}`), stats: L("NEONHUB.Role.BackupStats", tier), kit: L(`NEONHUB.Role.BackupKit.${tier.key}`), canCall: game.user.isGM || actor.isOwner };
  }

  get #role() {
    return CredStore.earnedRole(this.actor);
  }

  /* ---------------------------------------- */
  /*  Actions                                 */
  /* ---------------------------------------- */

  static #onPick(event, target) {
    this.actorUuid = target.dataset.uuid;
    this.render();
  }

  static #onOpenCred() {
    game.modules.get(MODULE_ID)?.api?.cred?.open?.(this.actor);
  }

  static async #onCallBackup() {
    await TeamStore.callBackup(this.actor, this.#role).catch(warn);
  }

  static async #onHire() {
    const jobs = JOBS.map((j) => `<option value="${j}">${esc(L(`NEONHUB.Role.Job.${j}`))} (${esc(L(`NEONHUB.Role.Cover.${j}`))})</option>`).join("");
    const pick = await Compat.DialogV2.prompt({
      window: { title: L("NEONHUB.Role.Hire.Title"), icon: "fa-solid fa-user-plus" },
      classes: DIALOG,
      position: { width: 460 },
      content: `<p class="hint">${esc(L("NEONHUB.Role.Hire.Hint"))}</p>
        <div class="form-group"><label>${esc(L("NEONHUB.Role.Hire.Job"))}</label><select name="job">${jobs}</select></div>
        <div class="form-group"><label>${esc(L("NEONHUB.Role.Hire.Cover"))}</label><input type="text" name="cover" maxlength="80" placeholder="${esc(L("NEONHUB.Role.Hire.CoverPlaceholder"))}"></div>
        <div class="form-group"><label>${esc(L("NEONHUB.Role.Hire.Name"))}</label><input type="text" name="name" maxlength="80"></div>`,
      rejectClose: false,
      ok: { label: L("NEONHUB.Role.Hire.Roll"), icon: "fa-solid fa-dice", callback: (ev, button) => ({ job: button.form.elements.job.value, cover: button.form.elements.cover.value.trim(), name: button.form.elements.name.value.trim() }) }
    });
    if (pick) await TeamStore.hire(this.actor, this.#role, pick).catch(warn);
  }

  static async #onHireDrone() {
    const drones = DRONES.map((d) => `<option value="${d}">${esc(L(`NEONHUB.Role.Drone.${d}`))}</option>`).join("");
    const pick = await Compat.DialogV2.prompt({
      window: { title: L("NEONHUB.Role.Hire.DroneTitle"), icon: "fa-solid fa-robot" },
      classes: DIALOG,
      position: { width: 460 },
      content: `<p class="hint">${esc(L("NEONHUB.Role.Hire.DroneHint"))}</p>
        <div class="form-group"><label>${esc(L("NEONHUB.Role.Hire.Drone"))}</label><select name="drone">${drones}</select></div>
        <div class="form-group"><label>${esc(L("NEONHUB.Role.Hire.Name"))}</label><input type="text" name="name" maxlength="80"></div>`,
      rejectClose: false,
      ok: { label: L("NEONHUB.Role.Hire.Assign"), icon: "fa-solid fa-check", callback: (ev, button) => ({ drone: button.form.elements.drone.value, name: button.form.elements.name.value.trim() }) }
    });
    if (pick) await TeamStore.hireDrone(this.actor, this.#role, pick).catch(warn);
  }

  static #id(target) {
    return target.closest("[data-member]").dataset.member;
  }

  static async #onLoyalty(event, target) {
    const row = target.closest("[data-member]");
    const step = Number(target.dataset.step);
    const deed = step ? null : row.querySelector("select[name=deed]")?.value;
    if (!step && !deed) return;
    if (deed) delete this.deeds[row.dataset.member];
    await TeamStore.loyalty(this.actor, row.dataset.member, step ? { delta: step } : { deed }).catch(warn);
  }

  static async #onSave(event, target) {
    await TeamStore.save(this.actor, EarnedRoleApp.#id(target)).catch(warn);
  }

  static async #confirm(title, body) {
    return Compat.DialogV2.confirm({ window: { title }, classes: DIALOG, content: `<p>${esc(body)}</p>`, rejectClose: false });
  }

  static async #onLose(event, target) {
    if (await EarnedRoleApp.#confirm(L("NEONHUB.Role.Lose"), L("NEONHUB.Role.LoseBody", { fee: HIRING_FEE }))) await TeamStore.lose(this.actor, EarnedRoleApp.#id(target)).catch(warn);
  }

  static async #onDismiss(event, target) {
    if (await EarnedRoleApp.#confirm(L("NEONHUB.Role.Dismiss"), L("NEONHUB.Role.DismissBody"))) await TeamStore.dismiss(this.actor, EarnedRoleApp.#id(target)).catch(warn);
  }

  static async #onReplace(event, target) {
    await TeamStore.replace(this.actor, this.#role, EarnedRoleApp.#id(target)).catch(warn);
  }

  static async #onEndSession() {
    if (await EarnedRoleApp.#confirm(L("NEONHUB.Role.Session.End"), L("NEONHUB.Role.Session.EndBody"))) await TeamStore.endSession(this.actor).catch(warn);
  }

  static async #onOpenMember(event, target) {
    const doc = await fromUuid(target.dataset.uuid);
    doc?.sheet?.render(true);
  }

  static async #onSwapHousing() {
    await TeamStore.swapHousing(this.actor, this.#role).catch(warn);
  }

  static async #onSync() {
    try {
      const out = await TeamStore.sync(this.actor, this.#role);
      Notify.info(L("NEONHUB.Role.Synced", { added: out.added.length, removed: out.removed.length + out.back.length, byHand: out.byHand.length }));
    } catch (err) {
      warn(err);
    }
  }

  static async #onRemoveOldRole() {
    const actor = this.actor;
    const names = TeamStore.oldRoleItems(actor).map((i) => i.name).join(", ");
    if (!(await EarnedRoleApp.#confirm(L("NEONHUB.Role.Old.Remove"), L("NEONHUB.Role.Old.RemoveBody", { name: actor.name, items: names })))) return;
    await TeamStore.removeOldRoles(actor).catch(warn);
    this.render();
  }
}
