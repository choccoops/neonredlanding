import { MODULE_ID } from "../constants.js";
import { Compat } from "../compat.js";
import { CPR } from "../cpr.js";
import { cprSlug } from "../lifestyle/ls-data.js";
import { CredStore } from "../cred/cred-store.js";
import { LS_ERA_SETTING } from "../lifestyle/ls-store.js";
import { STYLES, CLASSIC, FOLD, DISTRICTS, styleOf, analyze, fitIn, reads, district, placeOf } from "./fashion-data.js";
import { SOA_ID, SOA_SCENE_FLAG, FASHION_RULES_SETTING, soaActive, soaDistrict, soaFit } from "./soa.js";

const { getProperty } = foundry.utils;
const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));

export const FASHION_FLAG = "fashion";
export const FASHION_PACK = `${MODULE_ID}.fashion-2070`;
/** Scene flag: the district the scene is in. Actor flag: the faction an NPC is known to belong to. */
export const SCENE_DISTRICT_FLAG = "district";
export const ACTOR_FACTION_FLAG = "faction";

/** Chrome you can see at a glance: limbs, borgware and external chrome (cybereyes count once). */
const VISIBLE_CHROME = ["cyberArm", "cyberLeg", "borgware"];
const FRAMES = /linear frame|grafted muscle/i;
/** Where a piece's Style Over All slot is kept. Read as plain data: getFlag refuses the flags of a module that's off. */
const SLOT_PATH = `flags.${SOA_ID}.styleData.scSlot`;
const slotOf = (item) => getProperty(item, SLOT_PATH) ?? null;

const skillLevel = (actor, name) => {
  const skill = actor.items.find((i) => i.type === "skill" && i.name === name);
  if (!skill) return 0;
  return (Number(getProperty(skill, "system.level")) || 0) + (Number(actor.bonuses?.[cprSlug(name)]) || 0);
};
const installed = (item) => {
  try {
    return !!item.system?.isInstalled;
  } catch {
    return false;
  }
};

/** The NCPD, read like a faction (it's Heat in Street Cred, not a Standing). */
const NCPD = { id: "ncpd", name: "NCPD", kind: "other" };

export const FashionOps = {
  register() {
    game.settings.register(MODULE_ID, FASHION_RULES_SETTING, {
      name: "NEONHUB.Fashion.Settings.Rules",
      hint: "NEONHUB.Fashion.Settings.RulesHint",
      scope: "world",
      config: true,
      type: String,
      choices: { auto: "NEONHUB.Fashion.Settings.RulesAuto", hub: "NEONHUB.Fashion.Settings.RulesHub" },
      default: "auto",
      onChange: () => Hooks.callAll(`${MODULE_ID}.fashionRulesChanged`)
    });
  },

  init() {
    // In the 2070s, the sheet's classic style names show their 2070 heir: "Kitsch (Asia Pop)".
    Hooks.once("setup", () => this.relabel());
  },

  relabel() {
    let era = null;
    try {
      era = game.settings.get(MODULE_ID, LS_ERA_SETTING);
    } catch { /* not registered yet */ }
    if (String(era) !== "2070") return;
    for (const [classic, style] of Object.entries(FOLD)) {
      const key = `CPR.global.clothing.style.${{ businesswear: "businessWear", leisurewear: "leisureWear" }[classic] ?? classic}`;
      const old = getProperty(game.i18n.translations, key);
      if (typeof old !== "string") continue;
      const label = L(`NEONHUB.Fashion.Style.${style}`);
      foundry.utils.setProperty(game.i18n.translations, key, CLASSIC[style] === classic ? label : `${label} (${old})`);
    }
  },

  /** What a character has on, as a plain kit for fashion-data.js. */
  kitOf(actor) {
    const items = actor?.items ?? [];
    const clothing = items.filter((i) => i.type === "clothing" && i.system?.equipped === "equipped").map((i) => ({
      name: i.name,
      type: i.system.type,
      slot: slotOf(i),
      style: styleOf(i.system, i.getFlag?.(MODULE_ID, FASHION_FLAG)),
      faction: i.getFlag?.(MODULE_ID, FASHION_FLAG)?.faction ?? null,
      price: Number(getProperty(i, "system.price.market")) || 0,
      uuid: i.uuid
    }));
    let visible = 0;
    let hidden = 0;
    let fashionware = 0;
    let frames = 0;
    let eyes = false;
    for (const c of items.filter((i) => i.type === "cyberware" && installed(i))) {
      const type = c.system?.type;
      if (FRAMES.test(c.name)) frames++;
      if (type === "fashionware") fashionware++;
      else if (type === "cyberEye") eyes ||= c.system?.isFoundational !== false;
      else if (type === "cyberwareExternal" || (VISIBLE_CHROME.includes(type) && c.system?.isFoundational !== false)) visible++;
      else hidden++;
    }
    if (eyes) visible++;
    let shown = 0;
    let tucked = 0;
    for (const w of items.filter((i) => i.type === "weapon")) {
      const eq = w.system?.equipped;
      const can = !!w.system?.concealable?.concealable;
      const concealed = can && !!w.system?.concealable?.isConcealed;
      if (eq === "equipped") (concealed ? tucked++ : shown++);
      else if (eq === "carried") (can ? tucked++ : shown++);
    }
    const armor = items.filter((i) => i.type === "armor" && i.system?.equipped === "equipped" && i.system?.isBodyLocation && Number(i.system?.bodyLocation?.sp) >= 11).length;
    return {
      clothing,
      chrome: { visible, hidden, fashionware, frames },
      weapons: { visible: shown, hidden: tucked },
      armor: { visible: armor },
      skills: {
        ws: skillLevel(actor, "Wardrobe & Style"),
        pg: skillLevel(actor, "Personal Grooming"),
        hp: skillLevel(actor, "Human Perception"),
        cool: Number(getProperty(actor, "system.stats.cool.value")) || 0,
        int: Number(getProperty(actor, "system.stats.int.value")) || 0
      }
    };
  },

  analyze(actor) {
    return analyze(this.kitOf(actor));
  },

  /** Street Cred's view of a character, for district fit. */
  credContext(actor) {
    const isPC = actor?.type === "character" && actor.hasPlayerOwner;
    return {
      rivals: (id) => CredStore.rivalsOf(id).map((f) => f.id),
      standing: isPC ? (id) => CredStore.standing(actor, id) : null,
      heat: isPC ? CredStore.heat(actor) : 0
    };
  },

  /** How a look fits a district. With Style Over All's rules in use, the modifier is theirs (rules: "soa"). */
  fit(actor, districtId, analysis = this.analyze(actor)) {
    const d = district(districtId);
    if (!d) return null;
    const fit = fitIn(analysis, d, this.credContext(actor));
    const soa = soaFit(actor, d.id);
    return soa ? { ...fit, ...soa, rules: "soa" } : fit;
  },

  /** Every district, best fit first. */
  fits(actor, analysis = this.analyze(actor)) {
    return DISTRICTS.map((d) => this.fit(actor, d.id, analysis)).sort((a, b) => b.fit - a.fit);
  },

  /** Factions a look can read as: Street Cred's (the GM's hidden ones only for the GM) and the NCPD. */
  readableFactions() {
    return [...CredStore.factions().filter((f) => game.user.isGM || !f.hidden), NCPD];
  },

  faction(id) {
    return this.readableFactions().find((f) => f.id === id) ?? null;
  },

  reads(actor, analysis = this.analyze(actor)) {
    return reads(analysis, this.readableFactions());
  },

  /** The faction an NPC is known to belong to (the GM's tag), else the one their look reads as most, if it's clear. */
  knownFaction(actor, analysis = this.analyze(actor)) {
    const tag = actor?.getFlag?.(MODULE_ID, ACTOR_FACTION_FLAG);
    if (tag) return { id: tag, tagged: true };
    const top = this.reads(actor, analysis)[0];
    return top && top.score >= 60 ? { id: top.id, tagged: false } : null;
  },

  async tagFaction(actor, id) {
    if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
    return id ? actor.setFlag(MODULE_ID, ACTOR_FACTION_FLAG, id) : actor.unsetFlag(MODULE_ID, ACTOR_FACTION_FLAG);
  },

  sceneDistrict(scene = canvas?.scene) {
    const id = scene?.getFlag?.(MODULE_ID, SCENE_DISTRICT_FLAG);
    return district(id) ? id : null;
  },

  async setSceneDistrict(scene, id) {
    if (!game.user.isGM) throw new Error(L("NEONHUB.Error.GMOnly"));
    return id ? scene.setFlag(MODULE_ID, SCENE_DISTRICT_FLAG, id) : scene.unsetFlag(MODULE_ID, SCENE_DISTRICT_FLAG);
  },

  /**
   * Keep the scene's district the same here and in Style Over All, whichever window it was set in. The active GM's
   * client does it, and writes only where the two differ, so the update it causes changes nothing more.
   * @param {Scene} scene
   * @param {object} changes - from updateScene
   */
  async syncDistrict(scene, changes) {
    if (!soaActive() || Compat.activeGM?.id !== game.user.id) return;
    const mine = this.sceneDistrict(scene);
    const own = changes?.flags?.[MODULE_ID] ?? {};
    const theirs = scene.getFlag(SOA_ID, SOA_SCENE_FLAG) ?? {};
    if (SCENE_DISTRICT_FLAG in own || `-=${SCENE_DISTRICT_FLAG}` in own) {
      const key = soaDistrict(mine);
      // Its venue belonged to the old district.
      if ((theirs.district ?? null) !== key) await scene.setFlag(SOA_ID, SOA_SCENE_FLAG, { ...theirs, district: key, gate: null });
    } else if (changes?.flags?.[SOA_ID]?.[SOA_SCENE_FLAG]) {
      // A place Neon Hub doesn't have (Laguna Bend), or none: keep the district set here.
      const id = DISTRICTS.find((d) => soaDistrict(d.id) === theirs.district)?.id;
      if (id && id !== mine) await this.setSceneDistrict(scene, id);
    }
  },

  /**
   * Clothing for sale: the 2070 fashion compendium and the world's own clothing items.
   * @returns {Promise<{ name, type, slot, style, faction, price, uuid, img }[]>}
   */
  async catalog() {
    const out = [];
    const pack = game.packs.get(FASHION_PACK);
    if (pack) {
      const index = await pack.getIndex({ fields: ["system.type", "system.style", "system.price.market", `flags.${MODULE_ID}.${FASHION_FLAG}`, SLOT_PATH] });
      for (const e of index) {
        if (e.type !== "clothing") continue;
        const flag = getProperty(e, `flags.${MODULE_ID}.${FASHION_FLAG}`);
        out.push({ name: e.name, type: e.system?.type, slot: slotOf(e), style: styleOf(e.system, flag), faction: flag?.faction ?? null, price: Number(e.system?.price?.market) || 0, uuid: e.uuid, img: e.img });
      }
    }
    for (const i of game.items.filter((x) => x.type === "clothing" && x.testUserPermission(game.user, "LIMITED"))) {
      const flag = i.getFlag(MODULE_ID, FASHION_FLAG);
      out.push({ name: i.name, type: i.system.type, slot: slotOf(i), style: styleOf(i.system, flag), faction: flag?.faction ?? null, price: Number(i.system.price?.market) || 0, uuid: i.uuid, img: i.img });
    }
    return out.filter((c) => c.type);
  },

  /**
   * Buy pieces for a character: pay through the wealth ledger, then add them, worn, taking off
   * whatever they had on in those places (gloves don't take a hat off). Owners and the GM.
   */
  async buy(actor, uuids) {
    if (!actor?.isOwner) throw new Error(L("NEONHUB.Error.NotAllowed"));
    const docs = (await Promise.all(uuids.map((u) => fromUuid(u)))).filter((d) => d?.type === "clothing");
    if (!docs.length) return [];
    const total = docs.reduce((s, d) => s + (Number(d.system.price?.market) || 0), 0);
    if (total > CPR.getWealth(actor)) throw new Error(L("NEONHUB.Fashion.Shop.TooPoor", { total }));
    if (total) await CPR.changeWealth(actor, -total, L("NEONHUB.Fashion.Shop.Reason", { items: docs.map((d) => d.name).join(", ") }));
    const place = (i) => placeOf({ type: i.system.type, slot: slotOf(i) });
    const places = new Set(docs.map(place));
    const off = actor.items.filter((i) => i.type === "clothing" && i.system.equipped === "equipped" && places.has(place(i))).map((i) => ({ _id: i.id, "system.equipped": "carried" }));
    if (off.length) await actor.updateEmbeddedDocuments("Item", off);
    const data = docs.map((d) => {
      const o = d.toObject();
      delete o._id;
      o.system.equipped = "equipped";
      return o;
    });
    return actor.createEmbeddedDocuments("Item", data);
  },

  STYLES
};
