import { MODULE_ID } from "../constants.js";
import { CPR } from "../cpr.js";
import { Compat, Notify } from "../compat.js";
import { CalendarStore } from "../calendar/cal-store.js";
import { dayNumber } from "../calendar/cal-dates.js";
import { LS_FLAG, normalizeLifestyle } from "../lifestyle/ls-data.js";
import { ERAS, DEFAULT_ERA } from "../lifestyle/ls-2070.js";
import { styleOf } from "../fashion/fashion-data.js";
import {
  TEAM_JOBS, DRONES, HIRING_FEE, REPLACEMENT_LOYALTY, LOYALTY_DEEDS, backupAt, backupCall, changeLoyalty, endSession, freeSlots, hireStats,
  loyaltySave, normalizeRoster, perkChange, perkItemPlan, replacement, teamworkAt, trimRoster, dronesAllowed, statRow,
  SIGNING_BONUS, clothesPlan, normalizeIssue, EARNED_ROLES
} from "./team-data.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));

/** Actor flag: an Exec's Team Members ({ members: [] }, see team-data.js). */
export const TEAM_FLAG = "team";
/**
 * Item flag on what the corp provides (a Lifestyle item, a piece of the signing bonus): { key: the perk's, faction,
 * piece: a signing-bonus piece's clothing type }. It goes back alone when the perk does.
 */
export const PERK_FLAG = "corpPerk";
/**
 * Actor flag: the signing bonus as handed out ({ faction, pieces, own: the pieces they already had }), so a piece
 * sold or lost isn't handed out twice.
 */
export const ISSUE_FLAG = "signingBonus";
/** Item flag on 2070s clothing: { style, faction? } (fashion-data.js). */
const FASHION_FLAG = "fashion";
const FASHION_PACK = `${MODULE_ID}.fashion-2070`;
/** Actor flag on a Team Member's actor: { job|drone, exec: the Exec's uuid, slot }; `returned` once they're back with HR. */
export const MEMBER_FLAG = "teamMember";
export const RETURNED_FLAG = "returnedToHR";
export const ROLE_MIGRATION_SETTING = "earnedRoleMigration";
export const ROLE_MIGRATION_VERSION = 1;
const MOOKS_PACK = `${MODULE_ID}.mooks-2070`;
/** Role items earlier versions wrote the Rank on. Nothing reads them now. */
const OLD_ROLES = ["exec", "ganger"];

const gmOnly = () => {
  if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
};
const flagOf = (doc, key) => doc?.flags?.[MODULE_ID]?.[key] ?? null;
const today = (actor) => {
  try {
    const c = CalendarStore.all().length ? CalendarStore.forActor(actor) : null;
    return c ? dayNumber(c) : null;
  } catch {
    return null;
  }
};
const lifestyleEra = () => {
  try {
    const era = String(game.settings.get(MODULE_ID, "lifestyleEra"));
    return ERAS[era] ? era : DEFAULT_ERA;
  } catch {
    return DEFAULT_ERA;
  }
};

/**
 * What an earned Role's Rank gives, kept in step with it: an Exec's corporate housing and Trauma Team cover
 * (Lifestyle items marked as the corp's), their Team Members, and the cards that say what a Rank brought or
 * took. All of it hangs off Street Cred's record (the faction they're a member of and their Standing with it):
 * CredStore calls rankChanged() when that Rank moves. The GM writes; players read and roll.
 */
export const TeamStore = {
  register() {
    game.settings.register(MODULE_ID, ROLE_MIGRATION_SETTING, { scope: "world", config: false, type: Number, default: 0 });
  },

  /* ---------------------------------------- */
  /*  Reading                                 */
  /* ---------------------------------------- */

  roster(actor) {
    return normalizeRoster(flagOf(actor, TEAM_FLAG) ?? {});
  },

  /**
   * What the corp provides to a character: [{ id, key, kind, name, piece }]. `kind`: "housing" or "health" (a
   * Lifestyle item), or "clothes" (a piece of the signing bonus, with its `piece`).
   */
  perkItems(actor) {
    return [...(actor?.items ?? [])].filter((i) => flagOf(i, PERK_FLAG)).map((i) => {
      const perk = flagOf(i, PERK_FLAG);
      const clothes = perk.key === SIGNING_BONUS.key;
      return {
        id: i.id ?? i._id, key: perk.key, name: i.name,
        kind: clothes ? "clothes" : flagOf(i, LS_FLAG)?.category === "health" ? "health" : "housing",
        piece: clothes ? perk.piece ?? i.system?.type ?? null : null
      };
    });
  },

  /** The signing bonus as it was handed out to a character ({ faction, pieces, own }), or null if it never was. */
  signingBonus(actor) {
    return normalizeIssue(flagOf(actor, ISSUE_FLAG));
  },

  /**
   * The signing bonus's pieces a character has of their own: clothing of its style and that kind, worn or just
   * owned, that the corp didn't hand out (bought, or added by hand before the corp's came off the shelf).
   */
  ownClothes(actor) {
    const mine = [...(actor?.items ?? [])].filter((i) => i.type === "clothing" && !flagOf(i, PERK_FLAG) && styleOf(i.system ?? {}, flagOf(i, FASHION_FLAG) ?? {}) === SIGNING_BONUS.style);
    return SIGNING_BONUS.pieces.filter((piece) => mine.some((i) => i.system?.type === piece));
  },

  /**
   * Where a character's signing bonus stands: the corp's clothes on the sheet (`on`), the pieces handed out and
   * since sold or gone (`gone`), the ones never handed out (`due`), and the ones that are their own (`own`:
   * never the corp's, never taken back).
   */
  clothes(actor, rank) {
    const on = this.perkItems(actor).filter((p) => p.kind === "clothes");
    const plan = clothesPlan(on, rank, this.signingBonus(actor), this.ownClothes(actor));
    return { on, gone: plan.gone, due: plan.add, own: plan.own };
  },

  /** Role items an earlier version kept the Rank on, still on this sheet. */
  oldRoleItems(actor) {
    return [...(actor?.items ?? [])].filter((i) => i.type === "role" && OLD_ROLES.includes(String(i.name ?? "").trim().toLowerCase()));
  },

  /** People (never Drones) on the rosters of these characters, for the HQ Workstation: [{ uuid, name, exec }]. */
  people(actors = []) {
    const out = [];
    for (const exec of actors) {
      for (const m of this.roster(exec).members) if (m.kind === "person" && m.actor && !m.lost) out.push({ uuid: m.actor, name: m.name || L(`NEONHUB.Role.Job.${m.job}`), exec: exec.name });
    }
    return out;
  },

  async _saveRoster(actor, roster) {
    await actor.update({ [`flags.${MODULE_ID}.${TEAM_FLAG}`]: normalizeRoster(roster) });
  },

  /* ---------------------------------------- */
  /*  A Rank moves                            */
  /* ---------------------------------------- */

  /**
   * GM: a member's Rank went from one number to another (0: not a member). An Exec's perks are handed out or
   * taken back and their team cut to its slots; a Ganger hears who answers now. One card to the player and the GM.
   */
  async rankChanged(actor, faction, from, to, { reason = "" } = {}) {
    if (!game.user.isGM || !actor || from === to) return null;
    if (faction.kind === "corp") return this._teamwork(actor, faction, from, to, reason);
    if (EARNED_ROLES[faction.kind] === "ganger") return this._backup(actor, faction, from, to, reason);
    return null;
  },

  async _teamwork(actor, faction, from, to, reason) {
    const { gained, lost } = perkChange(from, to);
    const items = await this.syncPerkItems(actor, to, faction);
    const { removed } = await this._trim(actor, to);
    const line = (perk, way) => {
      const name = L(`NEONHUB.Role.Perk.${perk.key}.Name`);
      let how = L(`NEONHUB.Role.Perk.${perk.key}.${way}`);
      if (perk.kind === "clothes") {
        // Handed out or taken back here. What they sold or lost in between is let go: there's nothing to take.
        const done = (way === "Gain" ? items.added : items.removed).filter((x) => x.key === perk.key);
        const own = way === "Gain" && items.own.length ? L("NEONHUB.Role.Card.ClothesOwn", { pieces: items.own.map((p) => L(`NEONHUB.Role.Piece.${p}`)).join(", ") }) : "";
        if (done.length) how = L(way === "Gain" ? "NEONHUB.Role.Card.ClothesHanded" : "NEONHUB.Role.Card.ClothesTaken", { items: done.map((x) => x.name).join(", ") });
        else if (way === "Lose" && items.wasIssued) how = L("NEONHUB.Role.Card.ClothesNone");
        if (own) how = done.length || !items.byHand.includes(perk) ? [done.length ? how : "", own].filter(Boolean).join(" ") : `${how} ${own}`;
      } else if (perk.kind === "housing" || perk.kind === "health") {
        const done = way === "Gain" ? items.added.find((a) => a.key === perk.key) : items.removed.find((r) => r.key === perk.key);
        // Handed out or taken back here; a perk a later one already replaced has nothing to show.
        if (done) how = L(way === "Gain" ? "NEONHUB.Role.Card.Handed" : "NEONHUB.Role.Card.TakenBack", { item: done.name });
        else if (way === "Gain" && teamworkAt(to)[perk.kind]?.key !== perk.key) how = L("NEONHUB.Role.Card.Superseded");
      }
      return `<li><strong>${esc(name)}</strong> (${esc(L("NEONHUB.Role.RankN", { rank: perk.rank }))}): ${esc(how)}</li>`;
    };
    const parts = [];
    if (gained.length) parts.push(`<p><strong>${esc(L("NEONHUB.Role.Card.Gained"))}</strong></p><ul>${gained.map((p) => line(p, "Gain")).join("")}</ul>`);
    if (lost.length) parts.push(`<p><strong>${esc(L("NEONHUB.Role.Card.Lost"))}</strong></p><ul>${lost.map((p) => line(p, "Lose")).join("")}</ul>`);
    // Losing a Rank's housing or cover puts back the one below it.
    const back = items.added.filter((a) => !gained.some((p) => p.key === a.key));
    if (back.length) parts.push(`<p>${esc(L("NEONHUB.Role.Card.BackTo", { items: back.map((a) => a.name).join(", ") }))}</p>`);
    if (removed.length) parts.push(`<p>${esc(L("NEONHUB.Role.Card.BackToHR", { names: removed.map((m) => m.name || L(m.kind === "drone" ? `NEONHUB.Role.Drone.${m.drone}` : `NEONHUB.Role.Job.${m.job}`)).join(", ") }))}</p>`);
    if (!to) parts.push(`<p>${esc(L("NEONHUB.Role.Card.Fired", { name: actor.name, faction: faction.name }))}</p>`);
    await this._card(actor, {
      icon: to > from ? "fa-solid fa-briefcase" : "fa-solid fa-box-archive",
      title: to ? L("NEONHUB.Role.Card.Teamwork", { faction: faction.name, rank: to }) : L("NEONHUB.Role.Card.TeamworkOut", { faction: faction.name }),
      html: parts.join(""),
      reason
    });
    return { gained, lost, removed, items };
  },

  async _backup(actor, faction, from, to, reason) {
    const was = backupAt(from);
    const now = backupAt(to);
    const who = (t) => L(`NEONHUB.Role.Backup.${t.key}`);
    const parts = [];
    if (now) {
      parts.push(`<p>${esc(L(now === was ? "NEONHUB.Role.Card.BackupSame" : "NEONHUB.Role.Card.BackupNow", { who: who(now) }))}</p>`);
      parts.push(`<p>${esc(L("NEONHUB.Role.BackupStats", now))}</p>`);
      if (was && now !== was) parts.push(`<p>${esc(L("NEONHUB.Role.Card.BackupWas", { who: who(was) }))}</p>`);
    } else parts.push(`<p>${esc(L("NEONHUB.Role.Card.PatchedOut", { name: actor.name, faction: faction.name }))}</p>`);
    await this._card(actor, {
      icon: "fa-solid fa-people-group",
      title: to ? L("NEONHUB.Role.Card.BackupRank", { faction: faction.name, rank: to }) : L("NEONHUB.Role.Card.BackupOut", { faction: faction.name }),
      html: parts.join(""),
      reason
    });
    return { was, now };
  },

  /* ---------------------------------------- */
  /*  Corporate housing and cover             */
  /* ---------------------------------------- */

  /** The compendium's Lifestyle item of a name, for the campaign's era (null: this world hasn't got it). */
  async _lifestyleItem(names = []) {
    const pack = game.packs?.get(`${MODULE_ID}.${ERAS[lifestyleEra()].pack}`);
    if (!pack) return null;
    const index = [...(await pack.getIndex())];
    for (const name of names) {
      const entry = index.find((e) => String(e.name).toLowerCase() === name.toLowerCase());
      const doc = entry ? await pack.getDocument(entry._id) : null;
      if (doc) return doc;
    }
    return null;
  },

  /** The corp's copy of a Lifestyle item: on, free, the corp's to take back, and never the character's to sell. */
  perkItemData(source, perk, faction, movedIn = null) {
    const data = typeof source.toObject === "function" ? source.toObject() : JSON.parse(JSON.stringify(source));
    for (const k of ["_id", "_key", "folder", "sort", "ownership"]) delete data[k];
    data.system = { ...(data.system ?? {}), equipped: "equipped", usage: "equipped", price: { ...(data.system?.price ?? {}), market: 0 } };
    const ls = normalizeLifestyle(data.flags?.[MODULE_ID]?.[LS_FLAG]);
    // Paid by the corp: no rent, no price to buy it out, and no Lifestyle asked of the plan's holder.
    Object.assign(ls, { perk: true, owned: false, upfront: 0, buyPrice: 0, minTier: 0, pending: false, template: false });
    if (ls.category === "housing") ls.movedIn = movedIn;
    data.flags = { ...(data.flags ?? {}), [MODULE_ID]: { ...(data.flags?.[MODULE_ID] ?? {}), [LS_FLAG]: ls, [PERK_FLAG]: { key: perk.key, faction: faction?.id ?? null } } };
    return data;
  },

  /**
   * GM: make a character's corporate Lifestyle items match a Teamwork Rank. Only items this put there are ever
   * removed: what the character rents or pays for themselves is left exactly as it is.
   * @param {number|null} choice - which of a perk's items to hand out (Rank 10: the McMansion or the Penthouse)
   * @returns {{ added: object[], removed: object[], byHand: object[], gone: string[], own: string[], wasIssued: boolean }}
   *   `gone`: signing-bonus pieces that were handed out and are no longer on the sheet (let go, never handed out again);
   *   `own`: pieces not handed out because the character has their own
   */
  async syncPerkItems(actor, rank, faction, { choice = 0 } = {}) {
    const have = this.perkItems(actor);
    const plan = perkItemPlan(have, rank);
    const out = { added: [], removed: have.filter((h) => plan.remove.includes(h.id)), byHand: [], gone: [], own: [], wasIssued: false };
    if (plan.remove.length) await actor.deleteEmbeddedDocuments("Item", plan.remove);
    for (const perk of plan.add) {
      const names = perk.items.length > 1 ? [perk.items[choice] ?? perk.items[0], ...perk.items] : perk.items;
      const source = await this._lifestyleItem(names);
      if (!source) {
        out.byHand.push(perk);
        continue;
      }
      const [made] = await actor.createEmbeddedDocuments("Item", [this.perkItemData(source, perk, faction, today(actor))]);
      out.added.push({ key: perk.key, kind: perk.kind, name: made?.name ?? source.name, id: made?.id ?? made?._id });
    }
    await this._syncClothes(actor, rank, faction, have.filter((h) => h.kind === "clothes"), out);
    return out;
  },

  /* ---------------------------------------- */
  /*  The signing bonus                       */
  /* ---------------------------------------- */

  /**
   * The Fashion (2070s) pack's piece of a style and kind of clothing (null: this world's pack hasn't got it).
   * Found by what it is, never by its name: its 2070 style (its flag, else its classic style's heir) and its
   * clothing type. A faction's colors or uniform of that style isn't it.
   */
  async _fashionItem(style, piece) {
    const pack = game.packs?.get(FASHION_PACK);
    if (!pack) return null;
    const index = [...(await pack.getIndex({ fields: ["system.type", "system.style", `flags.${MODULE_ID}.${FASHION_FLAG}`] }))];
    const entry = index.find((e) => {
      const f = e.flags?.[MODULE_ID]?.[FASHION_FLAG] ?? {};
      return e.type === "clothing" && !f.faction && e.system?.type === piece && styleOf(e.system ?? {}, f) === style;
    });
    return entry ? pack.getDocument(entry._id) : null;
  },

  /** The corp's copy of a piece of clothing: worn, free, and marked as the corp's so it goes back when the job does. */
  clothesItemData(source, perk, faction, piece) {
    const data = typeof source.toObject === "function" ? source.toObject() : JSON.parse(JSON.stringify(source));
    for (const k of ["_id", "_key", "folder", "sort", "ownership"]) delete data[k];
    data.system = { ...(data.system ?? {}), equipped: "equipped", price: { ...(data.system?.price ?? {}), market: 0 } };
    data.flags = { ...(data.flags ?? {}), [MODULE_ID]: { ...(data.flags?.[MODULE_ID] ?? {}), [PERK_FLAG]: { key: perk.key, faction: faction?.id ?? null, piece } } };
    return data;
  },

  /**
   * Make the signing bonus match a Rank (clothesPlan): hand out the pieces never handed out, worn and free; take
   * back what's left of it when the job ends. Only items this put there are ever removed, and a piece the
   * character sold or lost is noted (`out.gone`), never handed out again and never chased. A piece they already
   * have of their own isn't handed out (`out.own`): it stays theirs, on the record too.
   */
  async _syncClothes(actor, rank, faction, have, out) {
    const perk = SIGNING_BONUS;
    const issued = this.signingBonus(actor);
    const plan = clothesPlan(have, rank, issued, this.ownClothes(actor));
    out.wasIssued = !!issued;
    out.gone = plan.gone;
    out.own = plan.own;
    if (plan.remove.length) {
      await actor.deleteEmbeddedDocuments("Item", plan.remove);
      out.removed.push(...have.filter((h) => plan.remove.includes(h.id)));
    }
    // Out of the job: the record goes too, so being hired again brings a new set.
    if (rank < perk.rank) {
      if (issued) await actor.update({ [`flags.${MODULE_ID}.${ISSUE_FLAG}`]: null });
      return out;
    }
    const record = (pieces) => actor.update({ [`flags.${MODULE_ID}.${ISSUE_FLAG}`]: { faction: issued?.faction ?? faction?.id ?? null, pieces: [...(issued?.pieces ?? []), ...pieces], own: plan.own } });
    const ownChanged = plan.own.join() !== (issued?.own ?? []).join();
    if (!plan.add.length) {
      if (ownChanged) await record([]);
      return out;
    }
    const data = [];
    for (const piece of plan.add) {
      const source = await this._fashionItem(perk.style, piece);
      if (source) data.push({ piece, source, item: this.clothesItemData(source, perk, faction, piece) });
    }
    if (data.length < plan.add.length) out.byHand.push(perk);
    if (!data.length) {
      if (ownChanged && issued) await record([]);
      return out;
    }
    const made = await actor.createEmbeddedDocuments("Item", data.map((d) => d.item));
    data.forEach((d, i) => out.added.push({ key: perk.key, kind: perk.kind, piece: d.piece, name: made?.[i]?.name ?? d.source.name, id: made?.[i]?.id ?? made?.[i]?._id }));
    await record(data.map((d) => d.piece));
    return out;
  },

  /** GM: at Rank 10, trade the McMansion for the Penthouse or back. */
  async swapHousing(actor, role) {
    gmOnly();
    const perk = teamworkAt(role?.rank).housing;
    const mine = this.perkItems(actor).find((p) => p.key === perk?.key);
    if (!perk || perk.items.length < 2 || !mine) return null;
    const at = perk.items.findIndex((n) => n.toLowerCase() === mine.name.toLowerCase());
    await actor.deleteEmbeddedDocuments("Item", [mine.id]);
    return this.syncPerkItems(actor, role.rank, role.faction, { choice: (at + 1) % perk.items.length });
  },

  /**
   * GM: put right whatever a Rank gives that isn't there (a world from before this, a perk item deleted by hand).
   * The signing bonus is the exception: it comes once, and a piece that was handed out and is gone stays gone.
   */
  async sync(actor, role) {
    gmOnly();
    const rank = role?.role === "exec" ? role.rank : 0;
    const items = await this.syncPerkItems(actor, rank, role?.faction ?? null);
    const { removed } = await this._trim(actor, rank);
    return { ...items, back: removed };
  },

  /* ---------------------------------------- */
  /*  Team Members                            */
  /* ---------------------------------------- */

  /** Cut the roster to a Rank's slots: who's cut goes back to HR (their actor stays in the world, unlinked and marked). */
  async _trim(actor, rank) {
    const before = this.roster(actor);
    const { roster, removed } = trimRoster(before, rank);
    if (!removed.length) return { removed };
    await this._saveRoster(actor, roster);
    for (const m of removed) await this._returnToHR(m);
    return { removed };
  },

  async _returnToHR(member) {
    let doc = null;
    try {
      doc = member.actor ? await fromUuid(member.actor) : null;
    } catch { /* gone */ }
    if (!doc) return;
    await doc.update({ [`flags.${MODULE_ID}.${RETURNED_FLAG}`]: true, [`flags.${MODULE_ID}.${MEMBER_FLAG}.exec`]: null });
  },

  /** A copy of the Mook Pack's actor for a job or a company Drone, in the world. */
  async _spawn(find, name, exec, flag, update = {}) {
    const pack = game.packs?.get(MOOKS_PACK);
    if (!pack) throw new Error(L("NEONHUB.Role.Error.NoPack"));
    const index = [...(await pack.getIndex({ fields: [`flags.${MODULE_ID}`] }))];
    const entry = index.find((e) => find(e.flags?.[MODULE_ID] ?? {}));
    const doc = entry ? await pack.getDocument(entry._id) : null;
    if (!doc) throw new Error(L("NEONHUB.Role.Error.NoPack"));
    const data = doc.toObject();
    for (const k of ["_id", "_key", "folder", "sort"]) delete data[k];
    foundry.utils.mergeObject(data, update);
    data.name = name || data.name;
    if (data.prototypeToken) data.prototypeToken.name = data.name;
    // Run by the GM; the Exec's players may look.
    const ownership = { default: 0 };
    for (const u of game.users) if (!u.isGM && exec.testUserPermission(u, "OWNER")) ownership[u.id] = 2;
    data.ownership = ownership;
    data.flags = { ...(data.flags ?? {}), [MODULE_ID]: { ...(data.flags?.[MODULE_ID] ?? {}), [MEMBER_FLAG]: { ...flag, exec: exec.uuid } } };
    // createDocuments: Cyberpunk RED's own mook create() returns nothing.
    const [made] = await Actor.createDocuments([data]);
    return made;
  },

  async _roll(formula, actor, flavor) {
    const roll = await new Roll(formula).evaluate();
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor });
    return roll;
  },

  /**
   * GM: hire a person into a free slot. 1d6 for the job's STAT row and 1d6+1 for Loyalty, both rolled in chat.
   * @param {{ job: string, cover?: string, name?: string, loyalty?: number }} hire - `loyalty`: set it (a replacement's 1) instead of rolling
   */
  async hire(actor, role, { job, cover = "", name = "", loyalty = null, slot = null } = {}) {
    gmOnly();
    if (role?.role !== "exec" || !TEAM_JOBS[job]) throw new Error(L("NEONHUB.Role.Error.NotExec"));
    const roster = this.roster(actor);
    const open = slot ? roster.members.find((m) => m.id === slot && m.lost) : null;
    if (!open && !freeSlots(roster, role.rank)) throw new Error(L("NEONHUB.Role.Error.NoSlot"));
    const jobName = L(`NEONHUB.Role.Job.${job}`);
    const row = (await this._roll("1d6", actor, `<b>${esc(L("NEONHUB.Role.Roll.Stats", { job: jobName }))}</b>`)).total;
    const s = statRow(job, row);
    const loyal = loyalty ?? (await this._roll("1d6 + 1", actor, `<b>${esc(L("NEONHUB.Role.Roll.Loyalty", { job: jobName }))}</b>`)).total;
    const id = open?.id ?? foundry.utils.randomID(12);
    const label = name.trim() || L("NEONHUB.Role.MemberName", { job: jobName, exec: actor.name });
    const made = await this._spawn((f) => f[MEMBER_FLAG]?.job === job, label, actor, { job, slot: id, row }, hireStats(job, row));
    const member = { id, kind: "person", job, cover, row, loyalty: loyal, gained: false, lost: false, actor: made.uuid, name: made.name };
    await this._saveRoster(actor, { members: open ? roster.members.map((m) => (m.id === id ? member : m)) : [...roster.members, member] });
    await this._card(actor, {
      icon: "fa-solid fa-user-plus",
      title: L("NEONHUB.Role.Card.Hired", { name: made.name }),
      html: `<p>${esc(L("NEONHUB.Role.Card.HiredBody", { job: jobName, cover: cover || L("NEONHUB.Role.NoCover"), row, loyalty: loyal }))}</p>
        <p>${esc(L("NEONHUB.Role.Card.HiredStats", Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v]))))}</p>`
    });
    return member;
  },

  /** GM: put a company Drone in a free slot (Teamwork 4 and up). No Loyalty: it does what it's told and reports to the boss. */
  async hireDrone(actor, role, { drone, name = "" } = {}) {
    gmOnly();
    if (role?.role !== "exec" || !DRONES.includes(drone)) throw new Error(L("NEONHUB.Role.Error.NotExec"));
    if (!dronesAllowed(role.rank)) throw new Error(L("NEONHUB.Role.Error.NoDrones"));
    const roster = this.roster(actor);
    if (!freeSlots(roster, role.rank)) throw new Error(L("NEONHUB.Role.Error.NoSlot"));
    const id = foundry.utils.randomID(12);
    const made = await this._spawn((f) => f.companyDrone?.id === drone, name.trim(), actor, { drone, slot: id });
    const member = { id, kind: "drone", drone, actor: made.uuid, name: made.name };
    await this._saveRoster(actor, { members: [...roster.members, member] });
    await this._card(actor, { icon: "fa-solid fa-robot", title: L("NEONHUB.Role.Card.Hired", { name: made.name }), html: `<p>${esc(L("NEONHUB.Role.Card.DroneBody"))}</p>` });
    return member;
  },

  async _member(actor, id, change) {
    const roster = this.roster(actor);
    const member = roster.members.find((m) => m.id === id);
    if (!member) throw new Error(L("NEONHUB.Role.Error.NoMember"));
    const next = change(member);
    await this._saveRoster(actor, { members: roster.members.map((m) => (m.id === id ? next : m)).filter(Boolean) });
    return { member, next };
  },

  /** GM: something on the Loyalty table happened (`deed`: its key), or move it by a number. */
  async loyalty(actor, id, { deed = null, delta = 0 } = {}) {
    gmOnly();
    const d = deed ? LOYALTY_DEEDS.find((x) => x.key === deed)?.delta ?? 0 : Number(delta) || 0;
    const { member, next } = await this._member(actor, id, (m) => changeLoyalty(m, d));
    return { from: member.loyalty, to: next.loyalty };
  },

  /** GM: a task is given. 1d6 under their Loyalty and it's done; at 0 or below they turn on the Exec. Rolled in chat. */
  async save(actor, id) {
    gmOnly();
    const member = this.roster(actor).members.find((m) => m.id === id);
    if (member?.kind !== "person") throw new Error(L("NEONHUB.Role.Error.NoMember"));
    const roll = await new Roll("1d6").evaluate();
    const result = loyaltySave(member.loyalty, roll.total);
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor }),
      flavor: `<b>${esc(L("NEONHUB.Role.Roll.Save", { name: member.name, loyalty: member.loyalty }))}</b><br>${esc(L(`NEONHUB.Role.Save.${result}`, { name: member.name }))}`
    });
    return { roll: roll.total, result };
  },

  /**
   * GM: the session ends. Anyone whose Loyalty never rose loses 1, Loyalty over 10 comes down to 10, and anyone
   * below 0 transfers or quits (their slot waits for HR's replacement).
   */
  async endSession(actor) {
    gmOnly();
    const roster = this.roster(actor);
    const lines = [];
    const gone = [];
    const members = roster.members.map((m) => {
      const r = endSession(m);
      if (m.kind !== "person" || m.lost) return m;
      const notes = [r.idle ? L("NEONHUB.Role.Session.Idle") : null, r.capped ? L("NEONHUB.Role.Session.Capped") : null, r.leaves ? L("NEONHUB.Role.Session.Leaves") : null].filter(Boolean);
      lines.push(`<li><strong>${esc(m.name)}</strong>: ${esc(L("NEONHUB.Role.Session.Loyalty", { from: m.loyalty, to: r.member.loyalty }))}${notes.length ? ` (${esc(notes.join("; "))})` : ""}</li>`);
      if (r.leaves) gone.push(m);
      return r.leaves ? { ...r.member, lost: true } : r.member;
    });
    await this._saveRoster(actor, { members });
    for (const m of gone) await this._returnToHR(m);
    if (lines.length) await this._card(actor, { icon: "fa-solid fa-flag-checkered", title: L("NEONHUB.Role.Session.Title"), html: `<ul>${lines.join("")}</ul>` });
    return members;
  },

  /** GM: a person is gone (dead, turned, walked). Their slot waits for HR's replacement; their actor goes back to HR. */
  async lose(actor, id) {
    gmOnly();
    const { member } = await this._member(actor, id, (m) => (m.kind === "person" ? { ...m, lost: true } : null));
    await this._returnToHR(member);
    return member;
  },

  /** GM: take someone off the team without a replacement owed (a Drone handed back, a slot freed). */
  async dismiss(actor, id) {
    gmOnly();
    const { member } = await this._member(actor, id, () => null);
    await this._returnToHR(member);
    return member;
  },

  /** GM: HR's replacement for a lost person: the same job, new STATs rolled, Loyalty 1, for a 200eb hiring fee. */
  async replace(actor, role, id) {
    gmOnly();
    const old = this.roster(actor).members.find((m) => m.id === id && m.kind === "person" && m.lost);
    if (!old) throw new Error(L("NEONHUB.Role.Error.NoMember"));
    const paid = CPR.hasWealth(actor);
    if (paid && CPR.getWealth(actor) < HIRING_FEE) throw new Error(L("NEONHUB.Role.Error.Fee", { name: actor.name, fee: HIRING_FEE }));
    if (paid) await CPR.changeWealth(actor, -HIRING_FEE, L("NEONHUB.Role.FeeReason"));
    const blank = replacement(old, old.id);
    const member = await this.hire(actor, role, { job: blank.job, cover: blank.cover, loyalty: REPLACEMENT_LOYALTY, slot: old.id });
    if (!paid) Notify.info(L("NEONHUB.Role.FeeByHand", { fee: HIRING_FEE }));
    return member;
  },

  /* ---------------------------------------- */
  /*  Backup                                  */
  /* ---------------------------------------- */

  /** A Ganger calls Backup (anyone who owns the character may): 1d10 at or under the Rank, then 1d6 Rounds. Rolled in chat. */
  async callBackup(actor, role) {
    if (role?.role !== "ganger") throw new Error(L("NEONHUB.Role.Error.NotGanger"));
    if (!game.user.isGM && !actor.isOwner) throw new Error(L("NEONHUB.Error.NotAllowed"));
    const call = await new Roll("1d10").evaluate();
    const head = `<b>${esc(L("NEONHUB.Role.Roll.Backup", { faction: role.faction.name, rank: role.rank }))}</b>`;
    if (call.total > role.rank) {
      await call.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${head}<br>${esc(L("NEONHUB.Role.Backup.Nobody"))}` });
      return backupCall(role.rank, call.total);
    }
    await call.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${head}<br>${esc(L("NEONHUB.Role.Backup.Answered"))}` });
    const when = await new Roll("1d6").evaluate();
    const out = backupCall(role.rank, call.total, when.total);
    const who = L(`NEONHUB.Role.Backup.${out.tier.key}`);
    const lines = [
      L("NEONHUB.Role.Backup.Arrive", { who, rounds: out.rounds }),
      out.stepped ? L("NEONHUB.Role.Backup.Stepped") : out.groups > 1 ? L("NEONHUB.Role.Backup.Two") : "",
      L("NEONHUB.Role.BackupStats", out.tier),
      L(`NEONHUB.Role.BackupKit.${out.tier.key}`)
    ].filter(Boolean);
    await when.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `<b>${esc(L("NEONHUB.Role.Roll.BackupRounds"))}</b><br>${lines.map(esc).join("<br>")}` });
    return out;
  },

  /* ---------------------------------------- */
  /*  Role items from earlier versions        */
  /* ---------------------------------------- */

  /** GM: take an old Exec or Ganger Role item off a sheet. Only ever on the GM's click. */
  async removeOldRoles(actor) {
    gmOnly();
    const ids = this.oldRoleItems(actor).map((i) => i.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
    return ids.length;
  },

  /**
   * GM, once: say that Ganger and Exec no longer use a Role item, who still carries one (nothing is deleted), and
   * that members from before this version get what their Rank gives from the Role Perks window.
   */
  async ready(members = []) {
    if (!game.user.isGM || Compat.activeGM?.id !== game.user.id) return;
    if ((Number(game.settings.get(MODULE_ID, ROLE_MIGRATION_SETTING)) || 0) >= ROLE_MIGRATION_VERSION) return;
    await game.settings.set(MODULE_ID, ROLE_MIGRATION_SETTING, ROLE_MIGRATION_VERSION);
    const old = [...game.actors].filter((a) => a.type === "character" && this.oldRoleItems(a).length);
    if (!old.length && !members.length) return;
    const parts = [`<p>${esc(L("NEONHUB.Role.Migration.Body"))}</p>`];
    if (old.length) parts.push(`<p>${esc(L("NEONHUB.Role.Migration.Old", { names: old.map((a) => a.name).join(", ") }))}</p>`);
    if (members.length) parts.push(`<p>${esc(L("NEONHUB.Role.Migration.Members", { names: members.map((a) => a.name).join(", ") }))}</p>`);
    await ChatMessage.create({
      content: `<div class="nh-cal-card nh-cred-card"><div class="nh-cal-card-kicker">// ${esc(L("NEONHUB.Role.Kicker"))}</div>
        <div class="nh-cal-card-name"><i class="fa-solid fa-id-badge"></i> ${esc(L("NEONHUB.Role.Migration.Title"))}</div>${parts.join("")}</div>`,
      speaker: { alias: L("NEONHUB.Role.Title") },
      whisper: game.users.filter((u) => u.isGM).map((u) => u.id)
    });
  },

  /* ---------------------------------------- */
  /*  Chat                                    */
  /* ---------------------------------------- */

  /** A card to the character's owners and the GMs. `html` is this module's own markup. */
  async _card(actor, { icon, title, html = "", reason = "" }) {
    const to = game.users.filter((u) => u.isGM || actor.testUserPermission(u, "OWNER")).map((u) => u.id);
    const content = `<div class="nh-cal-card nh-cred-card nh-role-card">
      <div class="nh-cal-card-kicker">// ${esc(L("NEONHUB.Role.Kicker"))} &middot; ${esc(actor.name)}</div>
      <div class="nh-cal-card-name"><i class="${icon}"></i> ${esc(title)}</div>
      ${html}${reason ? `<p class="nh-cred-card-why">${esc(reason)}</p>` : ""}
    </div>`;
    await ChatMessage.create({ content, speaker: { alias: L("NEONHUB.Role.Title") }, whisper: to });
  }
};
