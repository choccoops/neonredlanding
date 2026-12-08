import { JOIN_AT, rankAt } from "./cred-data.js";

/**
 * The two earned Roles (2070 Core Rules ch.04 and ch.14, "Joining Up"): what a Ganger's Backup Rank and an
 * Exec's Teamwork Rank give, and an Exec's Team Members. The Role and its Rank are Neon Hub's own: the faction
 * a character is a member of in Street Cred and their Standing with it. Nothing here reads a Role item.
 *
 * Pure data and helpers (no Foundry calls), so the tests run them.
 */

/** The earned Role a faction's kind makes its members. */
/** A Nomad family counts as a gang (Core Rules ch.04, What Your Gang Sends: "Aldecaldos, Nomad family, as a gang"). */
export const EARNED_ROLES = { gang: "ganger", corp: "exec", nomad: "ganger" };

/**
 * A character's earned Role, from their Street Cred record.
 * @param {{ member: string|null, standing: object }} person
 * @param {{ id: string, name: string, kind: string }[]} factions
 * @returns {{ role: "ganger"|"exec", faction: { id, name, kind }, rank: number }|null}
 */
export function earnedRole(person, factions = []) {
  const faction = person?.member ? factions.find((f) => f.id === person.member) : null;
  const role = faction ? EARNED_ROLES[faction.kind] : null;
  if (!role) return null;
  const rank = rankAt(person.standing?.[faction.id]?.value ?? 0);
  return rank >= JOIN_AT ? { role, faction: { id: faction.id, name: faction.name, kind: faction.kind }, rank } : null;
}

/** Are two earned Roles the same (for the change hook)? */
export const sameRole = (a, b) => (!a && !b) || (!!a && !!b && a.role === b.role && a.faction.id === b.faction.id && a.rank === b.rank);

/* ------------------------------------------ */
/*  Exec: Teamwork perks                       */
/* ------------------------------------------ */

/**
 * The Teamwork Perks table, by Rank. `kind`: "clothes" (the signing bonus: one clothing item of `style` for each
 * of `pieces`, from the Fashion (2070s) pack, handed out once), "housing" and "health" (a Lifestyle
 * item, in `items`, handed out as a corporate perk; a later one of the same kind replaces it), "member" (a Team
 * Member slot), "drones" (Team Members may be Drones).
 *
 * The signing bonus's pieces are CPR's clothing types: the book's "top, bottom and footwear" are the Fashion
 * grid's Top, Bottoms and Footwear.
 */
export const TEAMWORK_PERKS = [
  { rank: 1, key: "clothes", kind: "clothes", style: "neoMilitarism", pieces: ["jacket", "top", "bottoms", "footwear"] },
  { rank: 2, key: "conapt", kind: "housing", items: ["Corporate Conapt"] },
  { rank: 3, key: "member1", kind: "member" },
  { rank: 4, key: "drones", kind: "drones" },
  { rank: 5, key: "member2", kind: "member" },
  { rank: 6, key: "silver", kind: "health", items: ["Trauma Team Silver"] },
  { rank: 7, key: "estate", kind: "housing", items: ["North Oak Estate House"] },
  { rank: 8, key: "executive", kind: "health", items: ["Trauma Team Executive"] },
  { rank: 9, key: "member3", kind: "member" },
  { rank: 10, key: "mansion", kind: "housing", items: ["North Oak Estate McMansion", "Luxury Penthouse"] }
];

/** The perks a Rank holds, lowest first. */
export const perksHeld = (rank) => TEAMWORK_PERKS.filter((p) => p.rank <= (Number(rank) || 0));

/** Team Member slots at a Rank: 1 at 3, 2 at 5, 3 at 9. */
export const teamSlots = (rank) => perksHeld(rank).filter((p) => p.kind === "member").length;

/** May a Team Member be a company Drone at this Rank? */
export const dronesAllowed = (rank) => perksHeld(rank).some((p) => p.kind === "drones");

/**
 * What a Teamwork Rank gives right now.
 * @returns {{ rank, perks: object[], slots: number, drones: boolean, housing: object|null, health: object|null }}
 *   `housing` and `health`: the one perk of that kind in force (the highest), or null
 */
export function teamworkAt(rank) {
  const perks = perksHeld(rank);
  const top = (kind) => perks.filter((p) => p.kind === kind).pop() ?? null;
  return { rank: Math.max(0, Number(rank) || 0), perks, slots: teamSlots(rank), drones: dronesAllowed(rank), housing: top("housing"), health: top("health") };
}

/** The perks gained and lost going from one Rank to another (0: not an Exec). */
export function perkChange(from, to) {
  const a = Number(from) || 0;
  const b = Number(to) || 0;
  return {
    gained: TEAMWORK_PERKS.filter((p) => p.rank > a && p.rank <= b),
    lost: TEAMWORK_PERKS.filter((p) => p.rank > b && p.rank <= a).reverse()
  };
}

/**
 * What to do to the corporate Lifestyle items a character holds so they match a Rank, pure.
 * @param {{ id: string, key: string, kind: string }[]} have - their corp-provided items ({ id, key: the perk's, kind })
 * @param {number} rank
 * @returns {{ add: object[], remove: string[] }} perks whose item is to be handed out, ids of items to take back
 */
export function perkItemPlan(have = [], rank = 0) {
  have = have.filter((h) => h.key !== SIGNING_BONUS.key); // the clothes have their own plan
  const now = teamworkAt(rank);
  const want = [now.housing, now.health].filter(Boolean);
  const keep = new Set();
  const add = [];
  for (const perk of want) {
    const mine = have.find((h) => h.key === perk.key && !keep.has(h.id));
    if (mine) keep.add(mine.id);
    else add.push(perk);
  }
  return { add, remove: have.filter((h) => !keep.has(h.id)).map((h) => h.id) };
}

/** The Rank 1 perk: the clothes the corp puts its new hire in. */
export const SIGNING_BONUS = TEAMWORK_PERKS.find((p) => p.kind === "clothes");

/**
 * What a character's record says of their signing bonus ({ faction, pieces: the ones handed out, own: the ones
 * they already had and so were never handed }), or null if it never was. Anything unreadable is null.
 */
export function normalizeIssue(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.pieces)) return null;
  const pieces = SIGNING_BONUS.pieces.filter((p) => raw.pieces.includes(p));
  const own = SIGNING_BONUS.pieces.filter((p) => Array.isArray(raw.own) && raw.own.includes(p) && !pieces.includes(p));
  return { faction: typeof raw.faction === "string" ? raw.faction : null, pieces, own };
}

/**
 * What to do about the signing bonus so it matches a Rank, pure. It is handed out once: a piece that was handed
 * out and is no longer on the sheet (sold, given away, deleted) is `gone`, and isn't handed out again. A piece
 * the character already has of their own (the same style and kind of clothing) isn't handed out at all: it is
 * `own`, theirs, and stays so on the record whatever they do with it later. When the job ends, whatever is left
 * of the corp's goes back.
 * @param {{ id: string, piece: string }[]} have - the corp's clothes on the sheet
 * @param {number} rank
 * @param {{ pieces: string[], own?: string[] }|null} issued - their record (normalizeIssue)
 * @param {string[]} owned - pieces they have of their own right now
 * @returns {{ add: string[], remove: string[], gone: string[], own: string[] }} pieces to hand out, ids to take
 *   back, pieces let go, pieces that are their own
 */
export function clothesPlan(have = [], rank = 0, issued = null, owned = []) {
  if ((Number(rank) || 0) < SIGNING_BONUS.rank) return { add: [], remove: have.map((h) => h.id), gone: [], own: [] };
  const on = new Set(have.map((h) => h.piece));
  const given = new Set(issued?.pieces ?? []);
  const theirs = new Set([...(issued?.own ?? []), ...owned]);
  const open = SIGNING_BONUS.pieces.filter((p) => !on.has(p) && !given.has(p));
  return {
    add: open.filter((p) => !theirs.has(p)),
    remove: [],
    gone: SIGNING_BONUS.pieces.filter((p) => !on.has(p) && given.has(p)),
    own: open.filter((p) => theirs.has(p))
  };
}

/* ------------------------------------------ */
/*  Ganger: Backup                             */
/* ------------------------------------------ */

/** The Gang Backup table: who comes at a Rank. `count`: how many; CN, SP, HP, MOVE/BODY as printed. */
export const BACKUP_TIERS = [
  { key: "kids", from: 1, to: 3, count: 4, cn: 8, sp: 4, hp: 20, mb: 4 },
  { key: "soldiers", from: 4, to: 4, count: 4, cn: 10, sp: 7, hp: 25, mb: 5 },
  { key: "enforcers", from: 5, to: 6, count: 3, cn: 12, sp: 11, hp: 30, mb: 5 },
  { key: "heavies", from: 7, to: 8, count: 2, cn: 14, sp: 13, hp: 40, mb: 6 },
  { key: "lieutenant", from: 9, to: 9, count: 3, cn: 15, sp: 13, hp: 45, mb: 6 },
  { key: "elite", from: 10, to: 10, count: 2, cn: 16, sp: 15, hp: 50, mb: 7 }
];

/** The Backup tier a Rank calls, or null below Rank 1. */
export const backupAt = (rank) => BACKUP_TIERS.find((t) => rank >= t.from && rank <= t.to) ?? null;

/**
 * A call for Backup, from its dice: 1d10 equal to or under the Rank brings them in 1d6 Rounds; on a 6 the next
 * tier up comes instead (at Rank 10, two groups do).
 * @returns {{ success: boolean, rounds: number|null, tier: object|null, stepped: boolean, groups: number }}
 */
export function backupCall(rank, d10, d6 = null) {
  const own = backupAt(rank);
  if (!own || d10 > rank) return { success: false, rounds: null, tier: own, stepped: false, groups: 0 };
  const six = d6 === 6;
  const at = BACKUP_TIERS.indexOf(own);
  const up = six && at < BACKUP_TIERS.length - 1;
  return { success: true, rounds: d6, tier: up ? BACKUP_TIERS[at + 1] : own, stepped: up, groups: six && !up ? 2 : 1 };
}

/* ------------------------------------------ */
/*  Team Members                               */
/* ------------------------------------------ */

export const STATS = ["int", "ref", "dex", "tech", "cool", "will", "move", "body", "emp"];
const BASIC = 2;

/**
 * The Team Member jobs: the six STAT rows (INT, REF, DEX, TECH, COOL, WILL, MOVE, BODY, EMP), the Skill levels
 * of the company-issue package (every Basic Skill at +2 besides), and the Interface Rank a Netrunner comes with.
 * The chrome and gear are on the job's actor in the Mook Pack (tools/gen/data/team.json builds it).
 */
export const TEAM_JOBS = {
  bodyguard: {
    rows: [[3, 7, 7, 4, 7, 6, 4, 8, 4], [5, 8, 6, 2, 7, 8, 4, 8, 2], [4, 8, 5, 3, 7, 8, 6, 6, 3], [4, 7, 8, 4, 7, 7, 4, 7, 2], [3, 8, 5, 2, 8, 7, 4, 6, 7], [5, 7, 7, 2, 7, 6, 5, 7, 4]],
    skills: { Athletics: 4, Evasion: 4, Interrogation: 4, Perception: 4, "Resist Torture/Drugs": 4, Tactics: 4, Handgun: 6, Brawling: 6 }
  },
  covertOp: {
    rows: [[4, 8, 5, 4, 6, 8, 5, 7, 3], [3, 8, 6, 2, 8, 6, 6, 6, 5], [6, 7, 5, 5, 7, 6, 3, 7, 4], [5, 6, 5, 3, 6, 8, 7, 6, 4], [3, 8, 4, 4, 8, 7, 4, 8, 4], [5, 8, 3, 7, 7, 8, 3, 6, 3]],
    skills: { Bribery: 4, Bureaucracy: 4, Business: 4, Evasion: 4, "Human Perception": 4, "Pick Lock": 4, Streetwise: 4, Trading: 4, "Wardrobe & Style": 4, Handgun: 6, Stealth: 6 }
  },
  driver: {
    rows: [[5, 8, 6, 4, 6, 5, 6, 5, 5], [5, 7, 7, 5, 5, 7, 4, 7, 3], [6, 8, 8, 4, 7, 4, 5, 6, 2], [8, 7, 4, 5, 4, 7, 5, 6, 4], [7, 8, 3, 5, 7, 6, 4, 6, 4], [6, 8, 6, 6, 8, 5, 3, 5, 3]],
    skills: { Brawling: 4, Endurance: 4, Evasion: 4, "Land Vehicle Tech": 4, "Sea Vehicle Tech": 4, "Pilot Air Vehicle": 4, "Pilot Sea Vehicle": 4, Stealth: 4, Tracking: 4, "Drive Land Vehicle": 6, Handgun: 6 }
  },
  netrunner: {
    rows: [[6, 7, 8, 7, 5, 4, 5, 5, 3], [7, 8, 4, 6, 8, 3, 4, 6, 4], [5, 6, 8, 8, 6, 6, 4, 4, 3], [7, 8, 5, 6, 4, 4, 6, 5, 5], [5, 8, 8, 5, 5, 3, 6, 4, 6], [8, 7, 6, 6, 4, 7, 4, 4, 4]],
    skills: { "Basic Tech": 4, Cryptography: 4, Cybertech: 4, Education: 4, "Electronics/Security Tech": 4, Forgery: 4, "Library Search": 4, Handgun: 4, Stealth: 4 },
    interface: 2
  },
  technician: {
    rows: [[8, 8, 5, 7, 3, 4, 4, 5, 6], [8, 7, 6, 8, 3, 5, 5, 4, 4], [8, 6, 5, 8, 4, 3, 3, 7, 6], [8, 8, 5, 7, 4, 4, 4, 5, 5], [7, 7, 3, 7, 5, 3, 6, 6, 3], [7, 8, 5, 8, 6, 3, 3, 5, 5]],
    skills: { Education: 4, Handgun: 4, Weaponstech: 4, "Basic Tech": 6, Cybertech: 6, "Electronics/Security Tech": 6 }
  }
};
export const JOBS = Object.keys(TEAM_JOBS);
export const DRONES = ["stealth", "auditor", "combat", "support"];

/** A job's STATs for a d6 roll (1 to 6), by name. */
export function statRow(job, d6) {
  const row = TEAM_JOBS[job]?.rows[Math.max(1, Math.min(6, Math.round(Number(d6) || 1))) - 1];
  return row ? Object.fromEntries(STATS.map((s, i) => [s, row[i]])) : null;
}

/** Hit Points from WILL and BODY, as Cyberpunk RED works them out. */
export const hpOf = (stats) => 10 + 5 * Math.ceil(((Number(stats?.will) || 0) + (Number(stats?.body) || 0)) / 2);

/** A job's Skill level: the package's, else +2 for a Basic Skill, else 0. */
export const skillLevel = (job, name, basic = false) => TEAM_JOBS[job]?.skills[name] ?? (basic ? BASIC : 0);

/**
 * The update that makes a job's actor (as the Mook Pack ships it, on its first STAT row) the person hired, pure.
 * @param {string} job
 * @param {number} d6 - the STAT row rolled
 * @returns {object|null} actor update data (system.stats, system.derivedStats.hp)
 */
export function hireStats(job, d6) {
  const s = statRow(job, d6);
  if (!s) return null;
  const hp = hpOf(s);
  const stats = Object.fromEntries(STATS.filter((k) => k !== "emp").map((k) => [k, { value: s[k] }]));
  stats.emp = { value: s.emp, max: s.emp };
  return { system: { stats, derivedStats: { hp: { value: hp, max: hp } } } };
}

/* ------------------------------------------ */
/*  Loyalty                                    */
/* ------------------------------------------ */

/** The Loyalty table: what moves it and by how much. `session`: the GM's end-of-session call, not a button. */
export const LOYALTY_DEEDS = [
  { key: "compliment", delta: 1 }, { key: "bonus", delta: 4 }, { key: "backThem", delta: 4 }, { key: "cut", delta: 6 }, { key: "timeOff", delta: 6 },
  { key: "riskHarm", delta: 8 },
  { key: "chewOut", delta: -2 }, { key: "ignore", delta: -4 }, { key: "brokenBonus", delta: -6 }, { key: "underBus", delta: -6 }, { key: "abandon", delta: -8 }
];
/** A whole session without gaining Loyalty. */
export const IDLE_SESSION = -1;
/** Loyalty's cap between sessions (none during one). */
export const LOYALTY_CAP = 10;
/** What HR's replacement comes with, and what it costs. */
export const REPLACEMENT_LOYALTY = 1;
export const HIRING_FEE = 200;

const int = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : d);
const str = (v, max = 80) => String(v ?? "").trim().slice(0, max);

/**
 * One Team Member slot. `kind`: "person" or "drone". `actor`: their actor's uuid. A person has a `job`, an
 * optional `cover`, `loyalty`, and `gained` (Loyalty went up this session). `lost`: they're gone and HR owes a
 * replacement next session.
 */
export function normalizeMember(raw = {}) {
  const kind = raw.kind === "drone" ? "drone" : raw.kind === "person" ? "person" : null;
  if (!kind) return null;
  const base = { id: str(raw.id, 32), kind, actor: typeof raw.actor === "string" ? raw.actor : "", name: str(raw.name) };
  if (!base.id) return null;
  if (kind === "drone") return { ...base, drone: DRONES.includes(raw.drone) ? raw.drone : DRONES[0] };
  return {
    ...base,
    job: JOBS.includes(raw.job) ? raw.job : JOBS[0],
    cover: str(raw.cover),
    row: Math.max(0, Math.min(6, int(raw.row))),
    loyalty: Math.max(-99, Math.min(99, int(raw.loyalty, REPLACEMENT_LOYALTY))),
    gained: !!raw.gained,
    lost: !!raw.lost
  };
}

/** A character's Team Members ({ members: [] }), from their flag. Anything unreadable is dropped. */
export function normalizeRoster(raw = {}) {
  const seen = new Set();
  const members = (Array.isArray(raw?.members) ? raw.members : []).map(normalizeMember).filter((m) => m && !seen.has(m.id) && seen.add(m.id));
  return { members };
}

/**
 * A roster cut to what a Rank allows: the newest members past the slot count go, and below Teamwork 4 so do
 * the Drones.
 * @returns {{ roster: { members: object[] }, removed: object[] }}
 */
export function trimRoster(roster, rank) {
  const members = normalizeRoster(roster).members;
  const droneOk = dronesAllowed(rank);
  const kept = members.filter((m) => m.kind !== "drone" || droneOk).slice(0, teamSlots(rank));
  return { roster: { members: kept }, removed: members.filter((m) => !kept.includes(m)) };
}

/** Is there a free slot at this Rank? */
export const freeSlots = (roster, rank) => Math.max(0, teamSlots(rank) - normalizeRoster(roster).members.length);

/** Move a person's Loyalty: no cap during a session; a gain is remembered for the session's end. */
export function changeLoyalty(member, delta) {
  const d = int(delta);
  if (member?.kind !== "person" || !d) return member;
  return normalizeMember({ ...member, loyalty: member.loyalty + d, gained: member.gained || d > 0 });
}

/**
 * The end of a session for one person: −1 if their Loyalty never rose, then the cap of 10; below 0 they
 * transfer or quit.
 * @returns {{ member: object, idle: boolean, capped: boolean, leaves: boolean }}
 */
export function endSession(member) {
  if (member?.kind !== "person" || member.lost) return { member, idle: false, capped: false, leaves: false };
  const idle = !member.gained;
  const raw = member.loyalty + (idle ? IDLE_SESSION : 0);
  const loyalty = Math.min(LOYALTY_CAP, raw);
  return { member: normalizeMember({ ...member, loyalty, gained: false }), idle, capped: raw > LOYALTY_CAP, leaves: loyalty < 0 };
}

/**
 * A Loyalty Save: 1d6 under their Loyalty does the task. At 0 or below they don't just refuse, they turn on you.
 * @returns {"done"|"fails"|"betrays"}
 */
export function loyaltySave(loyalty, d6) {
  if (int(loyalty) <= 0) return "betrays";
  return int(d6) < int(loyalty) ? "done" : "fails";
}

/** The slot HR fills for a lost member: the same job, new STATs to roll, Loyalty 1. */
export function replacement(member, id) {
  return normalizeMember({ id, kind: "person", job: member.job, cover: member.cover, loyalty: REPLACEMENT_LOYALTY, gained: false, lost: false, actor: "", name: "", row: 0 });
}
