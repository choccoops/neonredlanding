import { MODULE_ID, countsAs } from "../constants.js";
import { Compat, Notify } from "../compat.js";
import { listChange } from "./holders.js";
import { inBody } from "./chrome-armor.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

/**
 * Chrome that gives the deck in a Cybersuite more slots (Item Compendium, Cyberware):
 * - a Cogito Lattice on Subdermal Armor: one more Hardware slot, as a Bodyweight Suit would give (and not on
 *   top of one, nor of a second Lattice);
 * - a Memory Boost: one slot for a Booster Program per piece, and what's in it counts as loaded in the deck.
 *
 * Cyberpunk RED will install a Program in chrome whose allowed types include it, but nothing reads it from
 * there: a deck's Programs (the Fight tab's list, what can be activated and rolled) are only what's in the
 * deck's own install list. So a Memory Boost isn't given the Program to hold: the deck gets the slot, and the
 * Booster sits in the deck like any other, where every sheet and module finds it.
 *
 * A deck has one slot count (`system.installedItems.slots`), shared by Programs and Hardware. What these pieces
 * add is added to it and noted on the deck (flags.cpr-neon-hub.deckSlotsAdded), so it comes off again with the
 * piece, the Cybersuite or the deck. The slots are only for what the piece says: a notice (nothing is refused)
 * when the deck holds more of anything else than its own slots take.
 *
 * With Neon At Home active the deck's count is that module's (its rig sets it from the deck's own split, the
 * link and the suit): this adds to the number its rig gives, and puts it back when that module rewrites it.
 *
 * What reads plain data is pure (the tests import it).
 */
export const DECK_SLOTS_SETTING = "deckSlotsMigration";
export const DECK_SLOTS_VERSION = 1;
/** Chrome or Enhancement flag: { hardware?: n, asSuit?: true } or { booster?: n }. */
export const DECK_SLOTS_FLAG = "deckSlots";
/** Deck flag: how many of its slots Neon Hub added. */
export const ADDED_FLAG = "deckSlotsAdded";
/** Chrome flag: it's a Cybersuite. */
export const SUITE_FLAG = "cybersuite";
const HOME_ID = "cpr-neon-at-home";

/** The book's pieces by name, for copies made before they carried the flag (a test keeps this in step with the pack). */
export const DECK_SLOTS = {
  "cogito lattice": { hardware: 1, asSuit: true },
  "memory boost": { booster: 1 }
};
/** The Cybersuites by name: the plain one (any name that starts with it) and the branded ones (a test keeps this in step with the pack). */
export const CYBERSUITES = ["arasaka nagamasa", "kang tao circuit breaker", "militech tunneler", "netwatch data ranger", "polska watchdog", "segotari hexmage", "zetatech byteforce", "zetatech poolshark"];
const SUIT = /\bbodyweight suit\b/i;

const norm = (s) => String(s ?? "").replace(/[‘’`]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
const idOf = (i) => i?.id ?? i?._id;
const flagsOf = (doc) => doc?.flags?.[MODULE_ID] ?? {};
const listOf = (i) => i?.system?.installedItems?.list ?? [];
const sizeOf = (i) => Math.max(0, Number(i?.system?.size ?? 1) || 0);

/** What a piece adds to a Cybersuite's deck ({ hardware, asSuit } or { booster }), or null. */
export function deckSlotsOf(item) {
  if (item?.type !== "cyberware" && item?.type !== "itemUpgrade") return null;
  return flagsOf(item)[DECK_SLOTS_FLAG] ?? DECK_SLOTS[norm(countsAs(item))] ?? null;
}

/** Is this piece of chrome a Cybersuite? */
export function isCybersuite(item) {
  if (item?.type !== "cyberware") return false;
  const name = norm(item.name);
  return !!flagsOf(item)[SUITE_FLAG] || name.startsWith("cybersuite") || CYBERSUITES.includes(name);
}

/**
 * What a character's chrome adds to the deck in their Cybersuite, pure.
 * @param {Iterable<object>} items - their items ({ id, name, type, flags, system })
 * @param {string[]} body - the chrome installed in them (actor.system.installedItems.list)
 * @returns {{ hardware: number, booster: number, total: number, sources: string[], suite: boolean, suit: boolean }}
 *   `suite`: they have a Cybersuite installed (without one nothing is added); `suit`: a Bodyweight Suit is worn
 */
export function deckGrant(items = [], body = []) {
  const list = [...items];
  const out = { hardware: 0, booster: 0, total: 0, sources: [], suite: false, suit: false };
  const inside = (i) => inBody(idOf(i), list, body);
  out.suite = list.some((i) => isCybersuite(i) && inside(i));
  out.suit = list.some((i) => (i.type === "armor" || i.type === "clothing") && i.system?.equipped === "equipped" && SUIT.test(String(i.name ?? "")));
  if (!out.suite) return out;
  for (const i of list) {
    const d = deckSlotsOf(i);
    if (!d || !inside(i)) continue;
    if (d.booster) {
      out.booster += Number(d.booster) || 0;
      out.sources.push(i.name);
    }
    // As a Bodyweight Suit's: one, and not with a suit worn.
    if (d.hardware && d.asSuit) {
      if (out.suit || out.hardware) continue;
      out.hardware = Number(d.hardware) || 0;
      out.sources.push(i.name);
    } else if (d.hardware) {
      out.hardware += Number(d.hardware) || 0;
      out.sources.push(i.name);
    }
  }
  out.total = out.hardware + out.booster;
  return out;
}

/**
 * A deck's slot count with what the chrome adds, pure.
 * @param {{ slots: number, added: number, used?: number }} deck - its count now, what Neon Hub added before, its slots in use
 * @param {number} want - what the chrome adds now
 * @param {{ total: number }|null} rig - Neon At Home's own count for this deck (it sets the deck's number), or null without it
 * @returns {{ slots: number, added: number }|null} what to write, or null when it's right
 */
export function deckSlotsUpdate({ slots = 0, added = 0, used = 0 } = {}, want = 0, rig = null) {
  const had = Math.max(0, Number(added) || 0);
  const now = Math.max(0, Number(slots) || 0);
  const add = Math.max(0, Number(want) || 0);
  // Neon At Home's number is the deck's own with its link and suit; never fewer than what's in it.
  const next = rig ? Math.max((Number(rig.total) || 0) + add, Number(used) || 0) : Math.max(0, now - had + add);
  return next === now && had === add ? null : { slots: next, added: add };
}

/**
 * Does a deck hold more than the added slots are for? Hardware-only slots hold Hardware, a Memory Boost's a
 * Booster Program: everything else has to fit the deck's own slots.
 * @param {number} slots - the deck's count, the added ones included
 * @param {{ hardware: number, booster: number }} grant
 * @param {object[]} inside - what's in the deck ({ type, system: { size, class } })
 * @returns {"hardware"|"booster"|null} whose slot is being used for something else, or null
 */
export function grantMisuse(slots, grant = {}, inside = []) {
  const gh = Number(grant.hardware) || 0;
  const gb = Number(grant.booster) || 0;
  if (!gh && !gb) return null;
  let hardware = 0;
  let booster = 0;
  let other = 0;
  for (const i of inside) {
    if (i?.type === "itemUpgrade") hardware += sizeOf(i);
    // A quickhack is stored as a booster (the system has no class for it) but counts as an Attacker:
    // it doesn't belong in a slot added for a Booster Program.
    else if (i?.type === "program" && i.system?.class === "booster" && !i.flags?.["cpr-neon-hub"]?.quickhack) booster += sizeOf(i);
    else if (i?.type === "program") other += sizeOf(i);
  }
  const own = Math.max(0, (Number(slots) || 0) - gh - gb);
  const need = other + Math.max(0, hardware - gh) + Math.max(0, booster - gb);
  if (need <= own) return null;
  // Whichever added slot isn't full of its own kind is the one being borrowed.
  if (gb && booster < gb) return "booster";
  return gh && hardware < gh ? "hardware" : gb ? "booster" : "hardware";
}

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, flags: i.flags, system: i.system });
const TYPES = new Set(["cyberware", "itemUpgrade", "cyberdeck", "armor", "clothing"]);

export const DeckSlots = {
  _busy: new Map(),

  init() {
    game.settings.register(MODULE_ID, DECK_SLOTS_SETTING, { scope: "world", config: false, type: Number, default: 0 });
    const mine = (userId) => userId === game.user.id;
    const later = (actor) => this.sync(actor).catch((err) => console.warn(`${MODULE_ID} | deck slots`, err));
    Hooks.on("preUpdateItem", (item, changes) => {
      try {
        this.notice(item, changes);
      } catch (err) {
        console.warn(`${MODULE_ID} | deck slots`, err);
      }
      return true;
    });
    Hooks.on("updateActor", (actor, changes, options, userId) => mine(userId) && changes?.system?.installedItems !== undefined && later(actor));
    Hooks.on("updateItem", (item, changes, options, userId) => {
      if (!mine(userId) || !item.parent?.items || !TYPES.has(item.type) || options?.[MODULE_ID]?.deckSlots) return;
      if (changes?.system?.installedItems !== undefined || changes?.system?.equipped !== undefined) later(item.parent);
    });
    Hooks.on("createItem", (item, options, userId) => mine(userId) && item.parent?.items && item.type === "cyberdeck" && later(item.parent));
    Hooks.on("deleteItem", (item, options, userId) => mine(userId) && item.parent?.items && (!!deckSlotsOf(item) || isCybersuite(item)) && later(item.parent));
  },

  /** The deck a character's Cybersuite holds: the one they run (Cyberpunk RED's equipped cyberdeck), or null. */
  deckOf(actor) {
    return [...(actor?.items ?? [])].find((i) => i.type === "cyberdeck" && i.system?.equipped === "equipped") ?? null;
  },

  /** Neon At Home's rig for a character when that module is running: it keeps the deck's slot count. */
  _rig(actor) {
    try {
      const home = game.modules?.get?.(HOME_ID);
      return home?.active ? home.api?.rig?.(actor) ?? null : null;
    } catch {
      return null;
    }
  },

  /** What a character's chrome adds to their Cybersuite's deck: { hardware, booster, total, sources, suite, suit }. */
  of(actor) {
    const grant = deckGrant([...(actor?.items ?? [])].map(plain), actor?.system?.installedItems?.list ?? []);
    // Neon At Home knows how the deck connects: only one in the Cybersuite gets the slots.
    const rig = this._rig(actor);
    if (rig && rig.link && rig.link !== "suite") return { ...grant, hardware: 0, booster: 0, total: 0, sources: [] };
    return grant;
  },

  /** Make the running deck's slots match the chrome (whoever changed it does it). One at a time per character. */
  sync(actor) {
    if (!actor?.items || !actor.isOwner || !Array.isArray(actor.system?.installedItems?.list)) return Promise.resolve(0);
    const next = (this._busy.get(actor.id) ?? Promise.resolve()).catch(() => {}).then(() => this._sync(actor));
    this._busy.set(actor.id, next);
    return next;
  },

  async _sync(actor) {
    const grant = this.of(actor);
    const deck = this.deckOf(actor);
    const rig = this._rig(actor);
    const updates = [];
    for (const d of [...actor.items].filter((i) => i.type === "cyberdeck")) {
      const added = Number(flagsOf(d)[ADDED_FLAG]) || 0;
      const want = d.id === deck?.id ? grant.total : 0;
      if (!added && !want) continue;
      const mine = rig && rig.deck?.id === d.id && rig.cap ? { total: rig.cap.total } : null;
      // What's in it, as that module counts it when it's the one keeping the number (a Cybersuite's built-in quickhacks take no slot).
      const used = mine && Array.isArray(rig.slotted) ? rig.slotted.reduce((n, x) => n + (Number(x?.size) || 0), 0)
        : listOf(d).map((id) => actor.items.get(id)).filter(Boolean).reduce((n, i) => n + sizeOf(i), 0);
      const u = deckSlotsUpdate({ slots: d.system?.installedItems?.slots, added, used }, want, mine);
      if (u) updates.push({ _id: d.id, "system.installedItems.slots": u.slots, [`flags.${MODULE_ID}.${ADDED_FLAG}`]: u.added });
    }
    if (updates.length) await actor.updateEmbeddedDocuments("Item", updates, { [MODULE_ID]: { deckSlots: true } });
    return updates.length;
  },

  /** Something is going into the deck: a notice when a slot the chrome added ends up holding what it isn't for. */
  notice(item, changes) {
    const actor = item?.parent;
    if (item?.type !== "cyberdeck" || !actor?.items || !(Number(flagsOf(item)[ADDED_FLAG]) > 0)) return false;
    const change = listChange(changes);
    if (!change) return false;
    const had = new Set(listOf(item));
    if (!change.list.some((id) => !had.has(id))) return false;
    const grant = this.of(actor);
    const who = grantMisuse(item.system?.installedItems?.slots, grant, change.list.map((id) => actor.items.get(id)).filter(Boolean));
    if (!who) return false;
    Notify.warn(L(`NEONHUB.DeckSlots.Misuse.${who}`, { deck: item.name, names: grant.sources.join(", ") }));
    return true;
  },

  async ready() {
    if (Compat.activeGM?.id !== game.user.id) return;
    if ((Number(game.settings.get(MODULE_ID, DECK_SLOTS_SETTING)) || 0) >= DECK_SLOTS_VERSION) return;
    const n = await this.migrate();
    await game.settings.set(MODULE_ID, DECK_SLOTS_SETTING, DECK_SLOTS_VERSION);
    if (n) Notify.info(L("NEONHUB.DeckSlots.Fixed", { count: n }));
  },

  /** GM: every character with a Cogito Lattice or a Memory Boost and a Cybersuite gets the slots on their deck. Returns how many decks changed. */
  async migrate() {
    if (!game.user.isGM) return 0;
    let n = 0;
    const actors = [...(game.actors ?? [])];
    for (const scene of game.scenes ?? []) for (const tok of scene.tokens ?? []) if (!tok.actorLink && tok.actor) actors.push(tok.actor);
    for (const actor of actors) {
      if (!Array.isArray(actor.system?.installedItems?.list)) continue;
      try {
        n += await this._sync(actor);
      } catch (err) {
        console.warn(`${MODULE_ID} | deck slots: ${actor.name}`, err);
      }
    }
    return n;
  }
};
