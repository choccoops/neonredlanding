import { MODULE_ID, HQ_SETTING, THEMES, DEFAULT_THEME } from "../constants.js";

const { deepClone, mergeObject } = foundry.utils;

/**
 * Headquarters rules from "No Place Like Home" (R. Talsorian Games, August 2024).
 * Rule text lives in lang/en.json in summarized form; this file holds the numbers.
 *
 * - Every Improvement and Upgrade costs 40 HQ IP. The Server Room also costs 20,000eb.
 * - Each Improvement can be bought once per HQ and Upgraded once, except:
 *   Rent Reduction (Upgrade repeatable, up to double the HQ's original beds) and
 *   Morale Boost (ten numbered Upgrades).
 * - The 2070 Core Rules (ch.13) add the Server Room's Deep Dive Suite: three tiers at 40 HQ IP each, kept
 *   here as an Improvement of its own that needs the Server Room (bought = tier 1, each Upgrade the next tier).
 */
export const HQ_COST = 40;

export const IMPROVEMENTS = {
  // The 2070 book has no Lawman Role (Gangers took its place); Lawman stays listed for games that do.
  evidenceWall: { icon: "fa-solid fa-diagram-project", roles: ["Ganger", "Lawman", "Media"], upgradeRoles: ["Ganger", "Lawman", "Media"] },
  garage: { icon: "fa-solid fa-warehouse", roles: [], upgradeRoles: ["Nomad"], link: "vehicle" },
  lockup: { icon: "fa-solid fa-handcuffs", roles: [], upgradeRoles: ["Ganger", "Lawman"] },
  lounge: { icon: "fa-solid fa-martini-glass", roles: ["Fixer"], upgradeRoles: ["Fixer", "Media"] },
  medbay: { icon: "fa-solid fa-kit-medical", roles: ["Medtech"], upgradeRoles: ["Medtech"], crewWide: true },
  moraleBoost: { icon: "fa-solid fa-champagne-glasses", roles: [], upgradeRoles: [], crewWide: true, maxUpgrades: 10 },
  rentReduction: { icon: "fa-solid fa-tags", roles: [], upgradeRoles: [], crewWide: true, repeatable: true },
  serverRoom: { icon: "fa-solid fa-server", roles: ["Netrunner"], upgradeRoles: ["Netrunner"], eb: 20000, link: "netarch" },
  deepDiveSuite: { icon: "fa-solid fa-network-wired", roles: ["Netrunner"], upgradeRoles: ["Netrunner"], maxUpgrades: 2, needs: "serverRoom", tiers: true },
  studio: { icon: "fa-solid fa-microphone-lines", roles: ["Rocker"], upgradeRoles: ["Rocker"] },
  trainingArea: { icon: "fa-solid fa-dumbbell", roles: [], upgradeRoles: ["Solo"], crewWide: true },
  workshop: { icon: "fa-solid fa-screwdriver-wrench", roles: ["Tech"], upgradeRoles: ["Tech"] },
  workstation: { icon: "fa-solid fa-briefcase", roles: ["Exec"], upgradeRoles: ["Exec"], link: "teamMember" }
};

export const MORALE_LEVELS = 10;
export const DIVE_SUITE_TIERS = 3;

/**
 * The Deep Dive Suite's numbers (2070 Core Rules ch.13 and ch.10 Part 2). A rig here has the shape of an item's
 * flags["cpr-neon-hub"].diveRig: { range, safeMinutes (null: indefinite), slots, decks, special }.
 *  - bath (tier 1): the plumbed Ice Bath; setupMinutes to get in, no ice to buy.
 *  - chairs (tier 2): bays for chairs the crew buys; each gets rangeBonus (which doesn't add to a Long Distance
 *    Link's) and safeMultiplier times its own safe time.
 *  - cradle (tier 3): the Immersion Cradle; interface is its bonus to Interface Checks inside an architecture.
 */
export const DIVE_SUITE = {
  bath: { range: 1, safeMinutes: 120, slots: 0, decks: 1, special: "iceBath", setupMinutes: 1, freeIce: true },
  chairs: { bays: 2, rangeBonus: 1, safeMultiplier: 1.5, stacksWithLink: false },
  cradle: { range: 5, safeMinutes: null, slots: 3, decks: 3, special: "cradle", interface: 1 }
};

/** Which Morale Boost levels a later level replaces. */
const MORALE_REPLACES = { 4: [1], 8: [6], 9: [1, 4] };

export function newHQ(name = "") {
  return normalizeHQ({ id: foundry.utils.randomID(12), name: name || game.i18n.localize("NEONHUB.HQ.DefaultName") });
}

export function normalizeHQ(raw = {}) {
  const base = {
    id: raw.id || foundry.utils.randomID(12),
    name: game.i18n?.localize?.("NEONHUB.HQ.DefaultName") ?? "Headquarters",
    location: "",
    img: "",
    theme: DEFAULT_THEME,
    notes: "",
    crew: [],
    playersSeeAll: false,
    status: "active",
    housing: { kind: "", rent: 0, reducedRent: null, rentFree: false, beds: 1, rentPaid: true },
    /** Calendar whose rent day starts this HQ's months; blank follows its crew. */
    calendarId: "",
    ip: 0,
    improvements: Object.fromEntries(Object.keys(IMPROVEMENTS).map((k) => [k, { owned: false, upgrades: 0, notes: "", link: "" }])),
    log: [],
    month: 0
  };
  const hq = mergeObject(base, deepClone(raw), { inplace: false, insertKeys: true, insertValues: true });
  if (!THEMES[hq.theme]) hq.theme = DEFAULT_THEME;
  if (!["active", "lost", "destroyed"].includes(hq.status)) hq.status = "active";
  hq.calendarId = typeof hq.calendarId === "string" ? hq.calendarId : "";
  hq.crew = Array.isArray(hq.crew) ? [...new Set(hq.crew.filter((u) => typeof u === "string" && u))] : [];
  hq.ip = Math.max(0, Math.floor(Number(hq.ip) || 0));
  hq.housing.rent = Math.max(0, Math.floor(Number(hq.housing.rent) || 0));
  hq.housing.beds = Math.max(1, Math.floor(Number(hq.housing.beds) || 1));
  const rr = hq.housing.reducedRent;
  hq.housing.reducedRent = rr === null || rr === "" || rr === undefined || Number.isNaN(Number(rr)) ? null : Math.max(0, Math.floor(Number(rr)));
  for (const key of Object.keys(IMPROVEMENTS)) {
    const imp = hq.improvements[key] ?? {};
    imp.owned = !!imp.owned;
    imp.upgrades = imp.owned ? Math.max(0, Math.min(maxUpgrades(key, hq), Math.floor(Number(imp.upgrades) || 0))) : 0;
    imp.notes ??= "";
    imp.link ??= "";
    hq.improvements[key] = imp;
  }
  for (const key of Object.keys(hq.improvements)) if (!IMPROVEMENTS[key]) delete hq.improvements[key];
  hq.log = Array.isArray(hq.log) ? hq.log.slice(-200) : [];
  hq.month = Math.max(0, Math.floor(Number(hq.month) || 0));
  return hq;
}

/* ------------------------------------------ */
/*  Rules                                     */
/* ------------------------------------------ */

export function maxUpgrades(key, hq) {
  const def = IMPROVEMENTS[key];
  if (!def) return 0;
  if (def.maxUpgrades) return def.maxUpgrades;
  // Rent Reduction adds one bed per Upgrade, never past double the original beds.
  if (def.repeatable) return Math.max(1, Math.floor(Number(hq?.housing?.beds) || 1));
  return 1;
}

export function isActive(hq) {
  return hq.status === "active";
}

/** Why a purchase can't happen, or null if it can. */
export function purchaseBlocker(hq, key) {
  const def = IMPROVEMENTS[key];
  const imp = hq.improvements[key];
  if (!def || !imp) return "NEONHUB.HQ.Block.Unknown";
  if (!isActive(hq)) return "NEONHUB.HQ.Block.NoAccess";
  if (imp.owned) return "NEONHUB.HQ.Block.Owned";
  if (key === "rentReduction" && hq.housing.rentFree) return "NEONHUB.HQ.Block.RentFree";
  if (def.needs && !hq.improvements[def.needs]?.owned) return `NEONHUB.HQ.Block.Needs.${def.needs}`;
  if (hq.ip < HQ_COST) return "NEONHUB.HQ.Block.NoIP";
  return null;
}

export function upgradeBlocker(hq, key) {
  const imp = hq.improvements[key];
  if (!IMPROVEMENTS[key] || !imp) return "NEONHUB.HQ.Block.Unknown";
  if (!isActive(hq)) return "NEONHUB.HQ.Block.NoAccess";
  if (!imp.owned) return "NEONHUB.HQ.Block.NotOwned";
  if (IMPROVEMENTS[key].needs && !hq.improvements[IMPROVEMENTS[key].needs]?.owned) return `NEONHUB.HQ.Block.Needs.${IMPROVEMENTS[key].needs}`;
  if (imp.upgrades >= maxUpgrades(key, hq)) return "NEONHUB.HQ.Block.MaxUpgrades";
  if (hq.ip < HQ_COST) return "NEONHUB.HQ.Block.NoIP";
  return null;
}

export function beds(hq) {
  const rr = hq.improvements.rentReduction;
  return hq.housing.beds + (rr.owned ? rr.upgrades : 0);
}

export function monthlyRent(hq) {
  if (hq.housing.rentFree) return 0;
  const rr = hq.improvements.rentReduction;
  if (rr.owned && hq.housing.reducedRent !== null) return hq.housing.reducedRent;
  return hq.housing.rent;
}

/** True when this month's rent is already in, so paying again would charge the crew twice. */
export function rentSettled(hq) {
  return monthlyRent(hq) > 0 && hq.housing.rentPaid === true && hq.status !== "lost";
}

export function moraleLevel(hq) {
  const mb = hq.improvements.moraleBoost;
  return mb.owned ? mb.upgrades : 0;
}

/** Morale Boost levels whose benefit currently applies (later levels replace earlier ones). */
export function activeMoraleLevels(hq) {
  const level = moraleLevel(hq);
  const owned = Array.from({ length: level }, (_, i) => i + 1);
  const replaced = new Set(owned.flatMap((l) => MORALE_REPLACES[l] ?? []));
  return owned.filter((l) => !replaced.has(l));
}

/** Dice formula for monthly Humanity restoration, or null if none. Cyberpunk RED rounds down. */
export function humanityFormula(hq) {
  if (!isActive(hq)) return null;
  const levels = activeMoraleLevels(hq);
  if (levels.includes(9)) return "2d6kh";
  if (levels.includes(4)) return "1d6";
  if (levels.includes(1)) return "floor(1d6/2)";
  return null;
}

export function luckBonus(hq) {
  if (!isActive(hq)) return 0;
  const level = moraleLevel(hq);
  return (level >= 3 ? 1 : 0) + (level >= 7 ? 1 : 0);
}

/** Points added to BODY for natural healing (Medbay +2, Morale Boost level 2 +1; they stack). */
export function healingBodyBonus(hq) {
  if (!isActive(hq)) return 0;
  return (hq.improvements.medbay.owned ? 2 : 0) + (moraleLevel(hq) >= 2 ? 1 : 0);
}

/** The Deep Dive Suite's tier, 0 to 3: it needs the Server Room, and access to the HQ. */
export function diveSuiteTier(hq) {
  if (!hq || !isActive(hq)) return 0;
  const suite = hq.improvements.deepDiveSuite;
  if (!suite?.owned || !hq.improvements.serverRoom?.owned) return 0;
  return Math.min(DIVE_SUITE_TIERS, 1 + suite.upgrades);
}

/**
 * What an HQ's Deep Dive Suite gives a dive, or null without one.
 * @returns {null|{ hq: {id, name}, tier: number, bath: object, chairs: object|null, cradle: object|null }}
 */
export function diveSuite(hq) {
  const tier = diveSuiteTier(hq);
  if (!tier) return null;
  return {
    hq: { id: hq.id, name: hq.name },
    tier,
    bath: { ...DIVE_SUITE.bath },
    chairs: tier >= 2 ? { ...DIVE_SUITE.chairs } : null,
    cradle: tier >= 3 ? { ...DIVE_SUITE.cradle } : null
  };
}

/**
 * A chair standing in a tier 2 suite's bay: its diveRig numbers with the suite's Range and safe time.
 * `link`: the deck plugged in has a Long Distance Link, whose +1 Range the hardwired line doesn't add to.
 */
export function chairInSuite(rig, suite, { link = false } = {}) {
  if (!rig || !suite?.chairs) return rig ? { ...rig } : null;
  const { rangeBonus, safeMultiplier } = suite.chairs;
  return {
    ...rig,
    range: (Number(rig.range) || 0) + (link ? 0 : rangeBonus),
    safeMinutes: rig.safeMinutes === null || rig.safeMinutes === undefined ? null : Math.round(rig.safeMinutes * safeMultiplier)
  };
}

/**
 * The rooms where a Role's Maker work gets its Skill or Rank as Expertise, and where it can be done below the
 * Rank that opens it (4 points in Pharmaceuticals, Interface 5): the upgraded Medbay and the upgraded Server Room.
 * @returns {{ medtech: boolean, netrunner: boolean }}
 */
export function makerRooms(hq) {
  const up = (key) => !!hq && isActive(hq) && !!hq.improvements[key]?.owned && hq.improvements[key].upgrades > 0;
  return { medtech: up("medbay"), netrunner: up("serverRoom") };
}

export function lifestyleDiscount(hq) {
  return isActive(hq) && hq.improvements.moraleBoost.owned ? 50 : 0;
}

/* ------------------------------------------ */
/*  Storage (world setting, GM writes only)   */
/* ------------------------------------------ */

export const HQStore = {
  register() {
    game.settings.register(MODULE_ID, HQ_SETTING, {
      scope: "world",
      config: false,
      type: Object,
      default: {},
      onChange: () => Hooks.callAll(`${MODULE_ID}.hqChanged`)
    });
  },

  raw() {
    try {
      return game.settings.get(MODULE_ID, HQ_SETTING) ?? {};
    } catch {
      return {};
    }
  },

  all() {
    return Object.values(this.raw()).map((h) => normalizeHQ(h)).sort((a, b) => a.name.localeCompare(b.name));
  },

  get(id) {
    const raw = this.raw()[id];
    return raw ? normalizeHQ(raw) : null;
  },

  /** HQs this user may open: GM sees all; players see HQs whose crew includes a character they own. */
  visibleTo(user = game.user) {
    return this.all().filter((hq) => canView(hq, user));
  },

  async save(hq) {
    if (!game.user.isGM) throw new Error(game.i18n.localize("NEONHUB.Error.GMOnly"));
    const all = deepClone(this.raw());
    all[hq.id] = normalizeHQ(hq);
    await game.settings.set(MODULE_ID, HQ_SETTING, all);
    return all[hq.id];
  },

  async delete(id) {
    if (!game.user.isGM) throw new Error(game.i18n.localize("NEONHUB.Error.GMOnly"));
    const all = deepClone(this.raw());
    delete all[id];
    await game.settings.set(MODULE_ID, HQ_SETTING, all);
  }
};

/** The HQs a character is crew of (an Actor or its uuid), the ones with access first. */
export function hqsOf(actor) {
  const uuid = typeof actor === "string" ? actor : actor?.uuid;
  if (!uuid) return [];
  return HQStore.all().filter((hq) => hq.crew.includes(uuid)).sort((a, b) => Number(isActive(b)) - Number(isActive(a)));
}

/** The best Deep Dive Suite a character's HQs give them (see diveSuite), or null. */
export function diveSuiteFor(actor) {
  return hqsOf(actor).map(diveSuite).filter(Boolean).sort((a, b) => b.tier - a.tier)[0] ?? null;
}

/** Whether one of a character's HQs has the upgraded Medbay / Server Room for Maker work (see makerRooms). */
export function makerRoomsFor(actor) {
  const rooms = hqsOf(actor).map(makerRooms);
  return { medtech: rooms.some((r) => r.medtech), netrunner: rooms.some((r) => r.netrunner) };
}

export function canView(hq, user = game.user) {
  return hq.playersSeeAll || isCrew(hq, user);
}

/** May this user ask for things in the crew's name? The GM, and whoever owns a character on the crew; seeing the HQ isn't enough. */
export function isCrew(hq, user = game.user) {
  if (user.isGM) return true;
  return hq.crew.some((uuid) => {
    try {
      return fromUuidSync(uuid)?.testUserPermission?.(user, "OWNER");
    } catch {
      return false;
    }
  });
}

/** `user`: who did it, when that isn't whoever's client is writing (a player's request runs on the GM's). */
export function logEntry(hq, text, delta = 0, user = game.user) {
  hq.log.push({ t: Date.now(), text, delta, user: user?.name ?? game.user.name });
  if (hq.log.length > 200) hq.log = hq.log.slice(-200);
}
