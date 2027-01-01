import { MODULE_ID } from "../constants.js";
import { HubSocket } from "../socket.js";
import { CPR } from "../cpr.js";
import { CalendarStore } from "../calendar/cal-store.js";
import {
  normalizeState, normalizePerson, normalizeFaction, normalizeBond, changeStanding, changeHeat, joinProblem, coolingDue,
  rivalsOf, upsertBond, removeBond, logged, clamp, signed, standingBand, heatBand, capOf, JOIN_AT, rankAt, credEvents, entryMark, bookFactions
} from "./cred-data.js";
import { earnedRole, sameRole } from "./team-data.js";
import { TeamStore } from "./team-store.js";

const { deepClone } = foundry.utils;
const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));

export const CRED_SETTING = "streetCred";
export const CRED_CREW_SETTING = "credShowCrew";
export const CRED_BONDS_SETTING = "credPlayersBonds";
export const CRED_ANNOUNCE_SETTING = "credAnnounce";
/** Which of the books' corrections this world's saved factions have had (see syncBooks). */
const CRED_BOOKS_SETTING = "credBooks";

/** Hook on every client when a character's earned Role changes: (actor, role|null, before|null). */
export const ROLE_HOOK = `${MODULE_ID}.earnedRoleChanged`;

/**
 * Hooks on every client when a character's Standing with a faction, or their NCPD Heat, changes:
 * standingChanged (actor, { faction: { id, name }, from, to, band: { from, to }, reason, date }) and
 * heatChanged (actor, { from, to, band: { from, to }, reason, date }). `band` holds the band keys either side
 * (STANDING_BANDS / HEAT_BANDS), so a listener can tell a step from a threshold crossed.
 */
export const STANDING_HOOK = `${MODULE_ID}.standingChanged`;
export const HEAT_HOOK = `${MODULE_ID}.heatChanged`;

/** World actor for a uuid. */
export function actorOf(uuid) {
  const id = /^Actor\.([^.]+)$/.exec(uuid ?? "")?.[1];
  return id ? game.actors.get(id) ?? null : null;
}

/** A character's calendar date today, or null with no calendar. */
function today(actor) {
  const c = CalendarStore.all().length ? CalendarStore.forActor(actor) : null;
  return c ? { year: c.year, month: c.month, day: c.day } : null;
}

/**
 * Street Cred: who knows you, who likes you and how hot the badge runs. Kept in a world setting the
 * GM writes; players read their own characters' (and everyone's when the GM shares the crew's) and
 * ask the GM to save relationship edits when allowed.
 *
 * Hook on every client: cpr-neon-hub.credChanged().
 */
export const CredStore = {
  _ops: Promise.resolve(),

  serial(fn) {
    const job = this._ops.then(fn);
    this._ops = job.catch(() => null);
    return job;
  },

  register() {
    game.settings.register(MODULE_ID, CRED_BOOKS_SETTING, { scope: "world", config: false, type: Number, default: 0 });
    game.settings.register(MODULE_ID, CRED_SETTING, {
      scope: "world",
      config: false,
      type: Object,
      default: {},
      onChange: () => {
        this._rolesChanged();
        this._credEvents();
        Hooks.callAll(`${MODULE_ID}.credChanged`);
      }
    });
    game.settings.register(MODULE_ID, CRED_CREW_SETTING, {
      name: "NEONHUB.Cred.Settings.Crew",
      hint: "NEONHUB.Cred.Settings.CrewHint",
      scope: "world",
      config: true,
      type: Boolean,
      default: false,
      onChange: () => Hooks.callAll(`${MODULE_ID}.credChanged`)
    });
    game.settings.register(MODULE_ID, CRED_BONDS_SETTING, {
      name: "NEONHUB.Cred.Settings.Bonds",
      hint: "NEONHUB.Cred.Settings.BondsHint",
      scope: "world",
      config: true,
      type: Boolean,
      default: false,
      onChange: () => Hooks.callAll(`${MODULE_ID}.credChanged`)
    });
    game.settings.register(MODULE_ID, CRED_ANNOUNCE_SETTING, {
      name: "NEONHUB.Cred.Settings.Announce",
      hint: "NEONHUB.Cred.Settings.AnnounceHint",
      scope: "world",
      config: true,
      type: Boolean,
      default: true
    });
  },

  /**
   * Active GM, once per world: bring the saved factions in line with the books (see bookFactions). A world
   * that never saved its own list already reads the corrected defaults.
   */
  async syncBooks() {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return false;
    if (game.settings.get(MODULE_ID, CRED_BOOKS_SETTING) >= 1) return false;
    const raw = game.settings.get(MODULE_ID, CRED_SETTING) ?? {};
    const factions = bookFactions(raw.factions, raw.people);
    if (factions) await game.settings.set(MODULE_ID, CRED_SETTING, { ...raw, factions });
    await game.settings.set(MODULE_ID, CRED_BOOKS_SETTING, 1);
    return !!factions;
  },

  init() {
    this.serial(() => this.syncBooks()).catch((err) => console.warn(`${MODULE_ID} | Street Cred book update failed`, err));
    HubSocket.register("cred.bond", (payload, user) => this.serial(() => this._bond(payload, user)));
    HubSocket.register("cred.unbond", (payload, user) => this.serial(() => this._unbond(payload, user)));
  },

  state() {
    try {
      return normalizeState(game.settings.get(MODULE_ID, CRED_SETTING) ?? {});
    } catch {
      return normalizeState({});
    }
  },

  factions() {
    return this.state().factions;
  },

  faction(id) {
    return this.factions().find((f) => f.id === id) ?? null;
  },

  person(actor) {
    const uuid = typeof actor === "string" ? actor : actor?.uuid;
    return this.state().people[uuid] ?? normalizePerson({});
  },

  /**
   * A character's earned Role, from this record alone: the gang or corp they're a member of makes them a Ganger
   * or an Exec, and the Rank is their Standing with it. No Role item is read or written.
   * @returns {{ role: "ganger"|"exec", faction: { id, name, kind }, rank: number }|null}
   */
  earnedRole(actor) {
    const s = this.state();
    const uuid = typeof actor === "string" ? actor : actor?.uuid;
    return earnedRole(s.people[uuid] ?? normalizePerson({}), s.factions);
  },

  /**
   * The Roles a character counts as having: their starting Roles from the Cyberpunk RED sheet, and the earned one
   * from here. A Role item named Exec or Ganger left on a sheet by an earlier version counts for nothing.
   * A Ganger also answers to "Lawman" (the Core Role theirs replaces, which the HQ's rooms were first written for).
   */
  roles(actor) {
    const own = CPR.roles(actor).filter((r) => r !== "Exec");
    const earned = this.earnedRole(actor);
    if (earned?.role === "exec") own.push("Exec");
    if (earned?.role === "ganger") own.push("Ganger");
    return own;
  },

  /** Every character's earned Role as it was last seen here, to tell what changed. */
  _roles: null,

  _roleMap() {
    const s = this.state();
    const map = new Map();
    for (const [uuid, p] of Object.entries(s.people)) {
      const r = earnedRole(p, s.factions);
      if (r) map.set(uuid, r);
    }
    return map;
  },

  /** Start watching (once the world's data is readable). */
  watchRoles() {
    this._roles = this._roleMap();
    this._seen = this._marks();
  },

  /** The newest log entry seen for each character, to tell which Standing and Heat changes are new. */
  _seen: null,

  _marks() {
    const map = new Map();
    for (const [uuid, p] of Object.entries(this.state().people)) map.set(uuid, entryMark(p.log?.[0]));
    return map;
  },

  /** The record changed: call standingChanged and heatChanged for each change logged since the last look. */
  _credEvents() {
    const before = this._seen;
    this._seen = this._marks();
    if (!before) return;
    for (const [uuid, p] of Object.entries(this.state().people)) {
      for (const e of credEvents(p.log, before.get(uuid) ?? "")) {
        const { what, at, faction, ...change } = e;
        if (what === "heat") Hooks.callAll(HEAT_HOOK, actorOf(uuid), change);
        else Hooks.callAll(STANDING_HOOK, actorOf(uuid), { faction, ...change });
      }
    }
  },

  /** The record changed: call the hook for every character whose earned Role did. */
  _rolesChanged() {
    const before = this._roles ?? new Map();
    const now = this._roleMap();
    this._roles = now;
    for (const uuid of new Set([...before.keys(), ...now.keys()])) {
      if (sameRole(before.get(uuid) ?? null, now.get(uuid) ?? null)) continue;
      Hooks.callAll(ROLE_HOOK, actorOf(uuid), now.get(uuid) ?? null, before.get(uuid) ?? null);
    }
  },

  /** Standing with a faction (0 if never met). */
  standing(actor, factionId) {
    return this.person(actor).standing[factionId]?.value ?? 0;
  },

  heat(actor) {
    return this.person(actor).heat;
  },

  /** CPR Reputation from the character's own ledger. */
  reputation(actor) {
    return Math.floor(Number(foundry.utils.getProperty(actor, "system.reputation.value")) || 0);
  },

  /** Characters this user can see in Street Cred. */
  characters(user = game.user) {
    const all = game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner).sort((a, b) => a.name.localeCompare(b.name));
    if (user.isGM || game.settings.get(MODULE_ID, CRED_CREW_SETTING)) return all;
    return all.filter((a) => a.testUserPermission(user, "OWNER"));
  },

  canEditBonds(actor, user = game.user) {
    return user.isGM || (game.settings.get(MODULE_ID, CRED_BONDS_SETTING) && !!actor?.testUserPermission(user, "OWNER"));
  },

  /** The world's Worldbook entry for a faction, if there is one. */
  entryFor(faction) {
    const names = [faction.entry, faction.name].filter(Boolean).map((n) => n.toLowerCase());
    return game.journal.find((j) => names.includes(j.name.toLowerCase()) && j.testUserPermission(game.user, "LIMITED")) ?? null;
  },

  async _write(change) {
    if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
    const next = change(deepClone(this.state()));
    await game.settings.set(MODULE_ID, CRED_SETTING, next);
    return next;
  },

  async _writePerson(actor, change) {
    let result;
    await this._write((s) => {
      result = change(s.people[actor.uuid] ?? normalizePerson({}), s);
      s.people[actor.uuid] = result.person ?? result;
      return s;
    });
    return result;
  },

  /* ---------------------------------------- */
  /*  Standing and Heat (GM)                  */
  /* ---------------------------------------- */

  /**
   * GM: move a character's Standing with a faction.
   * @param {Actor|string} actor
   * @param {string} factionId
   * @param {number} delta - ignored when `set` is given
   * @param {{ reason?: string, set?: number, rivals?: string[], tell?: boolean }} options - rivals: faction ids that drop by 1
   */
  adjust(actor, factionId, delta, { reason = "", set = null, rivals = [], tell = true } = {}) {
    return this.serial(async () => {
      actor = typeof actor === "string" ? actorOf(actor) ?? (await fromUuid(actor)) : actor;
      if (!actor) throw new Error(L("NEONHUB.Lifestyle.Error.NoActor"));
      const faction = this.faction(factionId);
      if (!faction) throw new Error(L("NEONHUB.Cred.Error.NoFaction"));
      const opts = { reason, by: game.user.name, at: Date.now(), today: today(actor) };
      const results = [];
      await this._writePerson(actor, (person, s) => {
        const r = changeStanding(person, faction, delta, { ...opts, set });
        results.push({ faction, ...r });
        let p = r.person;
        for (const id of rivals) {
          const rival = s.factions.find((f) => f.id === id);
          if (!rival || rival.id === faction.id) continue;
          const rr = changeStanding(p, rival, -1, { ...opts, reason: faction.hidden ? "" : L("NEONHUB.Cred.EnemyReason", { name: faction.name }) });
          results.push({ faction: rival, ...rr });
          p = rr.person;
        }
        return p;
      });
      for (const r of results) await this._afterStanding(actor, r, { reason, tell });
      return results.map(({ faction: f, from, to }) => ({ faction: f.id, from, to }));
    });
  },

  async _afterStanding(actor, { faction, from, to, crossed, patchedOut, canJoin }, { reason, tell }) {
    // The earned Role's Rank is the Standing: what the Rank gives moves with it (out: everything goes).
    if (patchedOut || this.person(actor).member === faction.id) await this._rank(actor, faction, rankAt(from), patchedOut ? 0 : rankAt(to), reason);
    if (patchedOut) {
      await this._card(actor, {
        icon: "fa-solid fa-user-slash",
        title: L(`NEONHUB.Cred.Card.Out.${faction.kind}`, { name: faction.name }),
        body: L("NEONHUB.Cred.Card.OutBody", { name: actor.name, faction: faction.name, value: signed(to) }),
        reason
      }, !faction.hidden);
      return;
    }
    if (!crossed && !canJoin) return;
    const key = standingBand(to);
    await this._card(actor, {
      icon: to >= from ? "fa-solid fa-arrow-trend-up" : "fa-solid fa-arrow-trend-down",
      title: `${faction.name}: ${L(`NEONHUB.Cred.Standing.${key}`)} (${signed(to)})`,
      body: L(`NEONHUB.Cred.StandingGets.${key}`),
      extra: canJoin ? L(`NEONHUB.Cred.Card.CanJoin.${faction.kind}`, { name: faction.name }) : "",
      reason
      // A hidden faction's news goes to the GM only.
    }, tell && !faction.hidden);
  },

  /** GM: move a character's Heat with the NCPD. */
  adjustHeat(actor, delta, { reason = "", set = null, tell = true } = {}) {
    return this.serial(async () => {
      actor = typeof actor === "string" ? actorOf(actor) ?? (await fromUuid(actor)) : actor;
      if (!actor) throw new Error(L("NEONHUB.Lifestyle.Error.NoActor"));
      const r = await this._writePerson(actor, (person) => changeHeat(person, delta, { reason, set, by: game.user.name, at: Date.now(), today: today(actor) }));
      if (r.crossed) {
        const key = heatBand(r.to);
        await this._card(actor, {
          icon: "fa-solid fa-handcuffs",
          title: `${L("NEONHUB.Cred.Heat.Title")}: ${L(`NEONHUB.Cred.Heat.${key}`)} (${signed(r.to)})`,
          body: L(`NEONHUB.Cred.HeatDoes.${key}`),
          reason
        }, tell);
      }
      return { from: r.from, to: r.to };
    });
  },

  /** GM: change Reputation (0–10) on the character's CPR ledger. */
  async adjustReputation(actor, delta, reason = "") {
    if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
    const from = this.reputation(actor);
    const to = clamp(from + Number(delta || 0), 0, 10);
    if (to === from) return to;
    await CPR.changeLedger(actor, "reputation", to - from, reason || L("NEONHUB.Cred.Title"));
    return to;
  },

  /** GM: a character joins a gang or corp (Standing +1 or better). */
  join(actor, factionId) {
    return this.serial(async () => {
      const faction = this.faction(factionId);
      const problem = joinProblem(this.person(actor), faction);
      if (problem) throw new Error(L(`NEONHUB.Cred.Error.${problem}`, { name: faction?.name ?? "", at: signed(JOIN_AT) }));
      const value = this.standing(actor, factionId);
      await this._writePerson(actor, (p) => logged({ ...p, member: faction.id }, { what: "join", key: faction.id, name: faction.name, from: value, to: value, by: game.user.name, at: Date.now(), date: today(actor) }));
      await this._card(actor, {
        icon: "fa-solid fa-user-plus",
        title: L(`NEONHUB.Cred.Card.In.${faction.kind}`, { name: faction.name }),
        body: L(`NEONHUB.Cred.Card.InBody.${faction.kind}`, { name: actor.name, rank: value })
      }, true);
      await this._rank(actor, faction, 0, rankAt(value));
    });
  },

  /** GM: a character leaves (or is thrown out of) their gang or corp. Standing stays. */
  leave(actor) {
    return this.serial(async () => {
      const person = this.person(actor);
      const faction = this.faction(person.member);
      if (!person.member) return;
      const value = this.standing(actor, person.member);
      await this._writePerson(actor, (p) => logged({ ...p, member: null }, { what: "leave", key: person.member, name: faction?.name ?? person.member, from: value, to: value, by: game.user.name, at: Date.now(), date: today(actor) }));
      if (faction) await this._rank(actor, faction, rankAt(value), 0);
    });
  },

  /** GM: Standing cools by 1 after three months out of touch (or now marks contact made). */
  coolOff(actor, factionId) {
    return this.adjust(actor, factionId, -1, { reason: L("NEONHUB.Cred.CoolReason") });
  },

  /** GM: they've been in touch; the three months start again. */
  touch(actor, factionId) {
    return this.serial(() => this._writePerson(actor, (p) => {
      const s = p.standing[factionId] ?? { value: 0, contact: null };
      return { ...p, standing: { ...p.standing, [factionId]: { ...s, contact: today(actor) } } };
    }));
  },

  /** Standings due to cool off for a character, as factions. */
  cooling(actor) {
    const due = coolingDue(this.person(actor), today(actor));
    return this.factions().filter((f) => due.includes(f.id));
  },

  rivalsOf(factionId) {
    return rivalsOf(this.state(), this.faction(factionId));
  },

  /** A member's Rank moved (0: not a member): what it gives is handed out or taken back, with a card. Never fails the Standing change. */
  async _rank(actor, faction, from, to, reason = "") {
    if (from === to) return;
    try {
      await TeamStore.rankChanged(actor, faction, from, to, { reason });
    } catch (err) {
      console.warn(`${MODULE_ID} | ${actor.name}: what Rank ${to} with ${faction.name} gives wasn't applied`, err);
    }
  },

  /* ---------------------------------------- */
  /*  Factions (GM)                           */
  /* ---------------------------------------- */

  saveFaction(raw) {
    return this.serial(() => this._write((s) => {
      const f = normalizeFaction(raw);
      if (!f) throw new Error(L("NEONHUB.Cred.Error.NoName"));
      const at = s.factions.findIndex((x) => x.id === (raw.originalId || f.id));
      if (at >= 0) s.factions[at] = f;
      else s.factions.push(f);
      // Standing above a new cap comes down to it.
      for (const p of Object.values(s.people)) if (p.standing[f.id]?.value > capOf(f)) p.standing[f.id].value = capOf(f);
      return s;
    }));
  },

  removeFaction(id) {
    return this.serial(async () => {
      const gone = this.faction(id);
      const members = Object.entries(this.state().people).filter(([, p]) => p.member === id).map(([uuid, p]) => [uuid, rankAt(p.standing[id]?.value ?? 0)]);
      await this._write((s) => {
        s.factions = s.factions.filter((f) => f.id !== id);
        for (const f of s.factions) f.rivals = f.rivals.filter((r) => r !== id);
        for (const p of Object.values(s.people)) {
          delete p.standing[id];
          if (p.member === id) p.member = null;
        }
        return s;
      });
      // Its members are out with it: what their Rank gave goes back.
      for (const [uuid, rank] of members) {
        const actor = actorOf(uuid);
        if (actor && gone) await this._rank(actor, gone, rank, 0);
      }
    });
  },

  /** GM: bring back the Players' Board's factions (keeping every Standing for the ones that stay). */
  resetFactions() {
    return this.serial(() => this._write((s) => ({ ...s, factions: normalizeState({}).factions })));
  },

  /* ---------------------------------------- */
  /*  Relationships                           */
  /* ---------------------------------------- */

  /** Save a relationship (GM, or the owner when players may). Mutual ones are mirrored onto the other character. */
  async saveBond(actor, bond) {
    const payload = { actor: actor.uuid, bond };
    if (game.user.isGM) return this.serial(() => this._bond(payload, game.user));
    return HubSocket.request("cred.bond", payload);
  },

  async removeBond(actor, id) {
    const payload = { actor: actor.uuid, id };
    if (game.user.isGM) return this.serial(() => this._unbond(payload, game.user));
    return HubSocket.request("cred.unbond", payload);
  },

  async _bond({ actor: uuid, bond }, user) {
    const actor = actorOf(uuid);
    if (!actor) throw new Error(L("NEONHUB.Lifestyle.Error.NoActor"));
    if (!this.canEditBonds(actor, user)) throw new Error(L("NEONHUB.Error.NotAllowed"));
    const before = this.person(actor).bonds.find((b) => b.id === bond.id);
    const b = normalizeBond({ ...bond, id: bond.id || foundry.utils.randomID(12) });
    if (!b) throw new Error(L("NEONHUB.Cred.Error.NoName"));
    // Players never see, set or change what the GM keeps hidden.
    if (!user.isGM && before?.hidden) throw new Error(L("NEONHUB.Error.NotAllowed"));
    if (!user.isGM) b.hidden = false;
    const other = b.mutual ? actorOf(b.target) : null;
    await this._write((s) => {
      s.people[actor.uuid] = upsertBond(s.people[actor.uuid] ?? normalizePerson({}), b);
      if (other?.type === "character" && other.id !== actor.id) {
        const theirs = s.people[other.uuid] ?? normalizePerson({});
        const mirror = theirs.bonds.find((x) => x.target === actor.uuid);
        // The other side of a hidden bond is hidden too, and a player's save leaves a hidden one alone.
        if (mirror?.hidden && !user.isGM) return s;
        // Nor can one player rewrite how another's character feels: only a bond both already share moves with theirs.
        if (mirror && !mirror.mutual && !user.isGM && !other.testUserPermission(user, "OWNER")) return s;
        s.people[other.uuid] = upsertBond(theirs, mirror
          ? { ...mirror, value: b.value, romance: b.romance, mutual: true, hidden: user.isGM ? b.hidden : mirror.hidden }
          : { id: foundry.utils.randomID(12), target: actor.uuid, name: actor.name, img: actor.img, value: b.value, romance: b.romance, mutual: true, hidden: b.hidden });
      }
      return s;
    });
    return b;
  },

  async _unbond({ actor: uuid, id }, user) {
    const actor = actorOf(uuid);
    if (!actor) throw new Error(L("NEONHUB.Lifestyle.Error.NoActor"));
    if (!this.canEditBonds(actor, user)) throw new Error(L("NEONHUB.Error.NotAllowed"));
    const bond = this.person(actor).bonds.find((b) => b.id === id);
    if (!user.isGM && bond?.hidden) throw new Error(L("NEONHUB.Error.NotAllowed"));
    await this._writePerson(actor, (p) => removeBond(p, id));
  },

  /* ---------------------------------------- */
  /*  Chat                                    */
  /* ---------------------------------------- */

  /** A card to the character's owners and the GMs (only the GMs when `tell` is off or announcing is). */
  async _card(actor, { icon, title, body, extra = "", reason = "" }, tell = true) {
    const owners = game.users.filter((u) => !u.isGM && actor.testUserPermission(u, "OWNER")).map((u) => u.id);
    const gms = game.users.filter((u) => u.isGM).map((u) => u.id);
    const toPlayers = tell && game.settings.get(MODULE_ID, CRED_ANNOUNCE_SETTING);
    const content = `<div class="nh-cal-card nh-cred-card">
      <div class="nh-cal-card-kicker">// ${esc(L("NEONHUB.Cred.Kicker"))} &middot; ${esc(actor.name)}</div>
      <div class="nh-cal-card-name"><i class="${icon}"></i> ${esc(title)}</div>
      ${body ? `<p>${esc(body)}</p>` : ""}${extra ? `<p><strong>${esc(extra)}</strong></p>` : ""}${reason ? `<p class="nh-cred-card-why">${esc(reason)}</p>` : ""}
    </div>`;
    await ChatMessage.create({ content, speaker: { alias: L("NEONHUB.Cred.Title") }, whisper: [...new Set([...gms, ...(toPlayers ? owners : [])])] });
  }
};
