import { MODULE_ID, BODIES_PACK, ITEMS_PACK, FBC_FLAG, BODY_FLAG, Notify } from "./constants.js";
import { planBody, oldChrome, coreBoxes, boxUpdate, hlFormula, isBiosystem, planMove, capHumanity } from "./fbc-plan.js";

const L = (k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));
const itemClass = () => CONFIG.Item.documentClass;

/**
 * Going metal on a CPR actor: the old chrome comes out, a Biosystem goes in (if there isn't one), the body's chassis
 * and chrome are created installed where the body has them, the core Internal and External boxes are doubled, and the
 * package's Humanity Loss is rolled once, the first time they wear that body (CPR's own roller only reads a formula's first die, and the book's
 * "[1d6/2] + 17d6" needs both). Items are created and deleted through the Item class with the actor as parent, past
 * CPR's sheet-drop handling (stacking, mook auto-install prompts), and every installed list is written in one update,
 * so nothing races.
 */
export const FBCOps = {
  /** The actor's FBC record, or null for meat. */
  state(actor) {
    return actor?.getFlag(MODULE_ID, FBC_FLAG) ?? null;
  },

  isFBC(actor) {
    return !!this.state(actor)?.body;
  },

  /** Every body in the pack: { id, name, img, maker, info } sorted by maker, then name. */
  async bodies() {
    const pack = game.packs.get(BODIES_PACK);
    if (!pack) return [];
    const index = await pack.getIndex({ fields: ["img", "folder", `flags.${MODULE_ID}.fbcBody`] });
    return [...index]
      .map((e) => ({ id: e._id, name: e.name, img: e.img, maker: pack.folders?.get(e.folder)?.name ?? "", info: e.flags?.[MODULE_ID]?.fbcBody ?? {} }))
      .sort((a, b) => a.maker.localeCompare(b.maker) || a.name.localeCompare(b.name));
  },

  async body(id) {
    return id ? (await game.packs.get(BODIES_PACK)?.getDocument(id)) ?? null : null;
  },

  hasBiosystem(actor) {
    return actor.items.some((i) => isBiosystem(i) && i.system.isInstalled);
  },

  /** What moving this actor into a body costs in Humanity (see planMove). */
  move(actor, bodyId) {
    const max = actor.system.derivedStats?.humanity?.max;
    return planMove(this.state(actor) ?? {}, bodyId, Number.isFinite(max) ? max : null);
  },

  /**
   * Put a body on an actor (or switch bodies). A body they've used before costs no Humanity, whatever `hl` says.
   * @param {Actor} actor
   * @param {string} bodyId      an Actor id in the bodies pack
   * @param {object} [options]
   * @param {"roll"|"static"|"none"} [options.hl="roll"]  roll the Humanity Loss, take the average, or none
   * @param {boolean} [options.biosystem=true]  install a Biosystem if the actor has none
   * @param {boolean} [options.stripOld=true]   uninstall the meat body's chrome (it stays on the sheet as gear)
   */
  async goMetal(actor, bodyId, { hl = "roll", biosystem = true, stripOld = true } = {}) {
    if (!game.user.isGM) throw new Error(L("FULLBORG.Error.GMOnly"));
    const body = await this.body(bodyId);
    if (!body) throw new Error(L("FULLBORG.Error.NoBody"));
    const info = body.getFlag(MODULE_ID, "fbcBody") ?? {};
    const before = this.state(actor) ?? {};
    const switching = !!before.body;
    const move = this.move(actor, body.id); // before the old body, and its maximum, go
    if (switching) await removeBody(actor);
    else if (stripOld) await uninstallOld(actor);

    const own = actor.items.map((i) => i.toObject());
    const core = coreBoxes(own);
    const plan = planBody(body.items.map((i) => i.toObject()), body.system.installedItems?.list ?? [], core, () => foundry.utils.randomID(), body.id);
    const create = [...plan.create];
    const top = [...plan.top];
    const bio = biosystem && !this.hasBiosystem(actor) ? await biosystemData() : null;
    if (bio) {
      create.push(bio);
      top.push(bio._id);
    }
    await itemClass().createDocuments(create, { parent: actor, keepId: true });

    const sizes = Object.fromEntries(create.map((d) => [d._id, d.system?.size ?? 0]));
    const coreSlots = { ...(before.coreSlots ?? {}) };
    const boxes = Object.values(core).map((box) => {
      coreSlots[box._id] ??= box.system.installedItems.slots;
      return boxUpdate(box, plan.intoCore[box._id] ?? [], sizes);
    });
    if (boxes.length) await actor.updateEmbeddedDocuments("Item", boxes);
    await actor.update({
      "system.installedItems.list": [...(actor.system.installedItems?.list ?? []), ...top],
      [`flags.${MODULE_ID}.${FBC_FLAG}`]: { body: { id: body.id, name: body.name }, since: game.time.worldTime, coreSlots }
    });

    const losses = move.first ? [{ name: body.name, hl: info.hl }] : [];
    if (bio && !move.biosystemPaid) losses.push({ name: bio.name, hl: bio.system.humanityLoss });
    const lost = await loseHumanity(actor, losses, hl);
    const held = move.first ? null : capHumanity(actor.system.derivedStats?.humanity ?? {}, move.cap ?? actor.system.derivedStats?.humanity?.max);
    if (held) {
      await actor.update({
        "system.derivedStats.humanity.max": held.max,
        "system.derivedStats.humanity.value": held.value,
        "system.stats.emp.value": held.emp
      });
    }
    // Remembered only now it's paid for: this body is used, at this maximum.
    const max = actor.system.derivedStats?.humanity?.max;
    const maxima = { ...move.maxima };
    if (!Number.isFinite(maxima[body.id]) && Number.isFinite(max)) maxima[body.id] = max;
    await actor.update({
      [`flags.${MODULE_ID}.${FBC_FLAG}`]: {
        worn: [...new Set([...(before.worn ?? []), ...(before.body ? [before.body.id] : []), body.id])],
        maxima,
        biosystem: move.biosystemPaid || this.hasBiosystem(actor)
      }
    });
    await report(actor, L(switching ? "FULLBORG.Chat.Switched" : "FULLBORG.Chat.WentMetal", { name: esc(actor.name), body: esc(body.name) }), [
      L("FULLBORG.Chat.Body", { body: info.body ?? "?", frame: info.frame ?? "" }),
      !move.first ? L("FULLBORG.Chat.UsedBody", { max: maxima[body.id] ?? "?" }) : hl === "none" ? L("FULLBORG.Chat.NoHL") : L("FULLBORG.Chat.FirstTime", { n: lost }),
      !move.first && lost ? L("FULLBORG.Chat.BiosystemHL", { n: lost }) : null,
      switching ? L("FULLBORG.Chat.Check") : null,
      bio ? L("FULLBORG.Chat.Biosystem") : null,
      !switching && stripOld ? L("FULLBORG.Chat.OldChrome") : null
    ]);
    return { body, lost, biosystem: !!bio, first: move.first, cap: move.cap };
  },

  /** Take the body off: its chrome goes, the Biosystem stays, the core boxes get their old slots back. */
  async leaveBody(actor) {
    if (!game.user.isGM) throw new Error(L("FULLBORG.Error.GMOnly"));
    const state = this.state(actor);
    if (!state?.body) return;
    const { maxima } = this.move(actor, state.body.id); // going back into it is going back into a used body
    await removeBody(actor);
    const restore = Object.entries(state.coreSlots ?? {})
      .map(([id, slots]) => actor.items.get(id) && { _id: id, name: actor.items.get(id).name.replace(/\(\d+ Option Slots\)/, `(${slots} Option Slots)`), "system.installedItems.slots": slots })
      .filter(Boolean);
    if (restore.length) await actor.updateEmbeddedDocuments("Item", restore);
    await actor.update({ [`flags.${MODULE_ID}.${FBC_FLAG}`]: { body: null, coreSlots: null, maxima, worn: [...new Set([...(state.worn ?? []), state.body.id])] } });
    if (typeof actor.setMaxHumanity === "function") await actor.setMaxHumanity();
    await report(actor, L("FULLBORG.Chat.Left", { name: esc(actor.name), body: esc(state.body.name) }), [L("FULLBORG.Chat.LeftHint")]);
  }
};

/** The meat's chrome comes out (CPR's own uninstall), one container at a time. */
async function uninstallOld(actor) {
  const out = oldChrome(actor.items.map((i) => i.toObject()), actor.system.installedItems?.list ?? []);
  const byTarget = new Map();
  for (const { id, from } of out) byTarget.set(from, [...(byTarget.get(from) ?? []), id]);
  for (const [from, ids] of byTarget) {
    const target = from === "actor" ? actor : actor.items.get(from);
    const items = ids.map((id) => actor.items.get(id)).filter(Boolean);
    if (target && items.length) await target.uninstallItems(items);
  }
}

/** Delete everything a body put in. Lists that point at those items are cleaned in one update first. */
async function removeBody(actor) {
  const gone = new Set(actor.items.filter((i) => i.getFlag(MODULE_ID, BODY_FLAG)).map((i) => i.id));
  if (!gone.size) return;
  // The fixed options Neon Hub fitted to the body's pieces (a Cyberarm's Standard Hand) go with them.
  for (let more = true; more;) {
    more = false;
    for (const i of actor.items) {
      if (!gone.has(i.id) && gone.has(i.flags?.["cpr-neon-hub"]?.builtInOf)) {
        gone.add(i.id);
        more = true;
      }
    }
  }
  const lists = actor.items
    .filter((i) => !gone.has(i.id) && i.system.installedItems?.list?.some((id) => gone.has(id)))
    .map((i) => {
      const list = i.system.installedItems.list.filter((id) => !gone.has(id));
      const used = list.reduce((n, id) => n + (actor.items.get(id)?.system.size ?? 0), 0);
      return { _id: i.id, "system.installedItems.list": list, "system.installedItems.usedSlots": used };
    });
  if (lists.length) await actor.updateEmbeddedDocuments("Item", lists);
  await actor.update({ "system.installedItems.list": (actor.system.installedItems?.list ?? []).filter((id) => !gone.has(id)) });
  await itemClass().deleteDocuments([...gone], { parent: actor });
}

/** The Biosystem from the module's own pack, ready to create. */
async function biosystemData() {
  const pack = game.packs.get(ITEMS_PACK);
  const index = await pack?.getIndex({ fields: [`flags.${MODULE_ID}.biosystem`] });
  const entry = index && [...index].find((e) => e.flags?.[MODULE_ID]?.biosystem);
  const doc = entry ? await pack.getDocument(entry._id) : null;
  if (!doc) return null;
  const data = doc.toObject();
  data._id = foundry.utils.randomID();
  delete data.folder;
  return data;
}

/**
 * Let CPR set the new maximum Humanity. A heavy body on a low-EMP character takes CPR's sum below zero, which its
 * own field refuses (the update fails and the old maximum stays): then the maximum is written as 0 here.
 */
async function setMaxHumanity(actor) {
  if (typeof actor.setMaxHumanity !== "function") return;
  const want = typeof actor._calcMaxHumanity === "function" ? Number(actor._calcMaxHumanity()) : 0;
  if (!(want < 0)) return actor.setMaxHumanity();
  const value = Math.min(Number(actor.system.derivedStats?.humanity?.value) || 0, 0);
  await actor.update({
    "system.derivedStats.humanity.max": 0,
    "system.derivedStats.humanity.value": value,
    "system.stats.emp.value": Math.floor(value / 10)
  });
}

/** Roll (or take) each Humanity Loss, post it, lower Humanity and let CPR set the new maximum. Returns the total. */
async function loseHumanity(actor, losses, mode) {
  let total = 0;
  for (const { name, hl } of losses) {
    const formula = hlFormula(hl, mode);
    if (formula === "0") continue;
    const roll = await new Roll(formula).evaluate();
    total += roll.total;
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: L("FULLBORG.Chat.HLRoll", { name: esc(name) }) });
  }
  const h = actor.system.derivedStats?.humanity;
  if (h && total) {
    const value = (Number.isInteger(h.value) ? h.value : h.max) - total;
    await actor.update({ "system.derivedStats.humanity.value": value });
    if (value <= 0) Notify.warn(L("FULLBORG.Warn.Cyberpsycho", { name: actor.name }));
  }
  await setMaxHumanity(actor);
  return total;
}

async function report(actor, title, lines) {
  const owners = game.users.filter((u) => u.isGM || actor.testUserPermission(u, "OWNER")).map((u) => u.id);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    whisper: owners,
    content: `<div class="fbc-chat"><h3><i class="fa-solid fa-robot"></i> ${title}</h3>${lines
      .filter(Boolean)
      .map((l) => `<p>${l}</p>`)
      .join("")}</div>`
  });
}
