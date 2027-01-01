import { MODULE_ID } from "../constants.js";
import { Compat } from "../compat.js";
import { CPR } from "../cpr.js";
import { HubSocket } from "../socket.js";
import {
  HQStore, HQ_COST, IMPROVEMENTS, purchaseBlocker, upgradeBlocker, humanityFormula, monthlyRent, rentSettled,
  lifestyleDiscount, logEntry, maxUpgrades, isCrew
} from "./hq-data.js";
import { humanityBonus } from "../lifestyle/ls-data.js";
import { LifestyleStore } from "../lifestyle/ls-store.js";

const L =(k, d) => (d ? game.i18n.format(k, d) : game.i18n.localize(k));
const esc = (s) => Handlebars.escapeExpression(String(s ?? ""));
const eb = (n) => `${Math.round(Number(n) || 0).toLocaleString(game.i18n.lang)}eb`;

/**
 * Everything that changes a Headquarters runs here, on the active GM's client.
 * Players send requests; the GM confirms them (the DLC makes HQ spending a crew decision).
 */
export class HQOps {
  static init() {
    HubSocket.register("hq.request", (payload, user) => this.#run(payload.op, payload, user), { ask: (payload, user) => this.#ask(payload, user) });
  }

  /** Called from the HQ window. GMs act directly; players send a request to the GM. */
  static async perform(op, payload) {
    if (game.user.isGM) return this.#run(op, payload, game.user);
    return HubSocket.request("hq.request", { op, ...payload });
  }

  /** A player's request: check it's theirs to make, then ask the GM. Throws when it's refused. */
  static async #ask(payload, user) {
    const { op } = payload;
    if (!["purchase", "upgrade", "payRent"].includes(op)) throw new Error(L("NEONHUB.Error.NotAllowed"));
    const hq = HQStore.get(payload.id);
    if (!hq) throw new Error(L("NEONHUB.Error.NoHQ"));
    // "Players see every HQ" is for looking: only its crew spends its HQ IP and its money.
    if (!isCrew(hq, user)) throw new Error(L("NEONHUB.Error.NotOnCrew"));
    if (op !== "payRent") {
      const blocker = (op === "purchase" ? purchaseBlocker : upgradeBlocker)(hq, payload.key);
      if (blocker) throw new Error(L(blocker));
    }
    // One wallet paying for everyone has to be the asking player's own.
    let payer = null;
    if (payload.payment?.mode === "one") {
      payer = await fromUuid(payload.payment.uuid);
      if (!payer?.testUserPermission(user, "OWNER")) throw new Error(L("NEONHUB.Error.NotAllowed"));
      if (!hq.crew.includes(payer.uuid)) throw new Error(L("NEONHUB.Error.PayerNotCrew"));
    }
    if (op === "payRent" && rentSettled(hq)) throw new Error(L("NEONHUB.Error.RentPaid"));
    const what = op === "payRent"
      ? L("NEONHUB.HQ.Request.PayRent", { rent: eb(monthlyRent(hq)) })
      : L(`NEONHUB.HQ.Request.${op}`, { name: L(`NEONHUB.Improvement.${payload.key}.Name`), cost: HQ_COST });
    // What it costs in eurobucks and whose they are: an even split charges characters the asking player doesn't own.
    const cost = op === "payRent" ? monthlyRent(hq) : op === "purchase" ? IMPROVEMENTS[payload.key].eb ?? 0 : 0;
    const money = cost > 0 ? `<p>${esc(payer ? L("NEONHUB.HQ.Request.PaidBy", { amount: eb(cost), name: payer.name }) : L("NEONHUB.HQ.Request.PaidSplit", { amount: eb(cost) }))}</p>` : "";
    const ok = await Compat.DialogV2.confirm({
      classes: ["neon-hub", "nh-cal-dialog"],
      window: { title: L("NEONHUB.HQ.Request.Title") },
      content: `<p>${L("NEONHUB.HQ.Request.Body", { user: esc(user.name), what: esc(what), hq: esc(hq.name) })}</p>${money}`,
      rejectClose: false
    });
    if (!ok) throw new Error(L("NEONHUB.Error.Declined"));
  }

  static async #run(op, payload, user) {
    switch (op) {
      case "purchase": return this.purchase(payload.id, payload.key, payload.payment, user);
      case "upgrade": return this.upgrade(payload.id, payload.key, user);
      case "payRent": return this.payRent(payload.id, payload.payment, user);
      case "awardIP": return this.awardIP(payload.id, payload.amount, payload.reason, user);
      case "newMonth": return this.newMonth(payload.id, user);
      case "setStatus": return this.setStatus(payload.id, payload.status, user);
      default: throw new Error(`Unknown HQ operation: ${op}`);
    }
  }

  static #load(id) {
    const hq = HQStore.get(id);
    if (!hq) throw new Error(L("NEONHUB.Error.NoHQ"));
    return hq;
  }

  /* ---------------------------------------- */

  static async awardIP(id, amount, reason, user = game.user) {
    const hq = this.#load(id);
    const delta = Math.trunc(Number(amount) || 0);
    if (!delta) return hq;
    if (hq.ip + delta < 0) throw new Error(L("NEONHUB.Error.IPBelowZero"));
    hq.ip += delta;
    logEntry(hq, reason?.trim() || L(delta > 0 ? "NEONHUB.HQ.Log.Awarded" : "NEONHUB.HQ.Log.Removed"), delta, user);
    return HQStore.save(hq);
  }

  static async purchase(id, key, payment, user = game.user) {
    const hq = this.#load(id);
    const blocker = purchaseBlocker(hq, key);
    if (blocker) throw new Error(L(blocker));
    const def = IMPROVEMENTS[key];
    const name = L(`NEONHUB.Improvement.${key}.Name`);
    let undo = async () => {};
    if (def.eb) undo = await this.#collect(hq, def.eb, payment, L("NEONHUB.Ledger.Improvement", { name, hq: hq.name }), user);
    try {
      hq.ip -= HQ_COST;
      hq.improvements[key].owned = true;
      hq.improvements[key].upgrades = 0;
      logEntry(hq, L("NEONHUB.HQ.Log.Bought", { name }) + (def.eb ? ` (+${eb(def.eb)})` : ""), -HQ_COST, user);
      const saved = await HQStore.save(hq);
      await this.#announce(saved, L("NEONHUB.HQ.Chat.Bought", { name, hq: saved.name }));
      return saved;
    } catch (err) {
      await undo();
      throw err;
    }
  }

  static async upgrade(id, key, user = game.user) {
    const hq = this.#load(id);
    const blocker = upgradeBlocker(hq, key);
    if (blocker) throw new Error(L(blocker));
    const imp = hq.improvements[key];
    imp.upgrades += 1;
    hq.ip -= HQ_COST;
    const name = L(`NEONHUB.Improvement.${key}.Name`);
    // "Morale Boost 3" is its third Upgrade; a tiered Improvement (the Deep Dive Suite) was tier 1 when bought.
    const label = maxUpgrades(key, hq) > 1 ? `${name} ${imp.upgrades + (IMPROVEMENTS[key].tiers ? 1 : 0)}` : name;
    logEntry(hq, L("NEONHUB.HQ.Log.Upgraded", { name: label }), -HQ_COST, user);
    const saved = await HQStore.save(hq);
    await this.#announce(saved, L("NEONHUB.HQ.Chat.Upgraded", { name: label, hq: saved.name }));
    return saved;
  }

  static async setStatus(id, status, user = game.user) {
    const hq = this.#load(id);
    if (!["active", "lost", "destroyed"].includes(status)) return hq;
    hq.status = status;
    if (status === "destroyed") {
      // The DLC: a destroyed HQ means starting over; every benefit is gone.
      for (const imp of Object.values(hq.improvements)) Object.assign(imp, { owned: false, upgrades: 0 });
    }
    logEntry(hq, L(`NEONHUB.HQ.Log.Status.${status}`), 0, user);
    return HQStore.save(hq);
  }

  static async payRent(id, payment, user = game.user) {
    const hq = this.#load(id);
    const rent = monthlyRent(hq);
    // Rent already in for this month: taking it again would charge the crew twice.
    if (rentSettled(hq)) throw new Error(L("NEONHUB.Error.RentPaid"));
    if (rent > 0) await this.#collect(hq, rent, payment, L("NEONHUB.Ledger.Rent", { hq: hq.name }), user);
    hq.housing.rentPaid = true;
    if (hq.status === "lost") hq.status = "active";
    logEntry(hq, L("NEONHUB.HQ.Log.RentPaid", { rent: eb(rent) }), 0, user);
    return HQStore.save(hq);
  }

  /**
   * Start a new month: roll Morale Boost Humanity restoration for every crew member,
   * mark rent as due, and post a summary to chat.
   */
  static async newMonth(id, user = game.user) {
    const hq = this.#load(id);
    const formula = humanityFormula(hq);
    const rows = [];
    if (formula) {
      for (const uuid of hq.crew) {
        const actor = await fromUuid(uuid);
        if (!actor || !CPR.hasHumanity(actor)) continue;
        // Lifestyle: a character's best home furnishings add to Humanity recovery.
        const bonus = humanityBonus(LifestyleStore.items(actor));
        const roll = await new Roll(bonus ? `${formula} + ${bonus}` : formula).evaluate();
        const gained = await CPR.restoreHumanity(actor, roll.total, L("NEONHUB.Ledger.Morale", { hq: hq.name }));
        const { value, max } = CPR.getHumanity(actor);
        rows.push({ name: actor.name, rolled: roll.total, bonus, gained, value, max });
      }
    }
    hq.month += 1;
    const rent = monthlyRent(hq);
    hq.housing.rentPaid = rent <= 0;
    logEntry(hq, L("NEONHUB.HQ.Log.NewMonth", { n: hq.month }), 0, user);
    const saved = await HQStore.save(hq);

    const content = await Compat.renderTemplate(`modules/${MODULE_ID}/templates/hq/month-card.hbs`, {
      hq: saved,
      month: saved.month,
      formula: formula ? L(`NEONHUB.HQ.Formula.${formula.replace(/[^a-z0-9]/gi, "")}`) : null,
      rows,
      rent: rent > 0 ? eb(rent) : null,
      discount: lifestyleDiscount(saved) ? eb(lifestyleDiscount(saved)) : null,
      lost: saved.status !== "active"
    });
    await ChatMessage.create({ content, speaker: { alias: saved.name }, whisper: this.#crewUsers(saved) });
    return saved;
  }

  /* ---------------------------------------- */

  /**
   * Take eurobucks from the crew through the CPR wealth ledger.
   * payment: { mode: "one", uuid } or { mode: "split" } (split evenly across crew wallets).
   * @returns {Function} undo
   */
  static async #collect(hq, amount, payment = {}, reason, user) {
    const payers = [];
    if (payment.mode === "one") {
      const actor = await fromUuid(payment.uuid);
      if (!actor || !hq.crew.includes(actor.uuid)) throw new Error(L("NEONHUB.Error.PayerNotCrew"));
      payers.push({ actor, share: amount });
    } else {
      const wallets = [];
      for (const uuid of hq.crew) {
        const a = await fromUuid(uuid);
        if (CPR.hasWealth(a)) wallets.push(a);
      }
      if (!wallets.length) throw new Error(L("NEONHUB.Error.NoCrewWallets"));
      const base = Math.floor(amount / wallets.length);
      let rest = amount - base * wallets.length;
      for (const actor of wallets) {
        payers.push({ actor, share: base + (rest > 0 ? 1 : 0) });
        rest -= 1;
      }
    }
    const short = payers.filter((p) => CPR.getWealth(p.actor) < p.share);
    if (short.length) {
      throw new Error(L("NEONHUB.Error.ShortFunds", { names: short.map((p) => `${p.actor.name} (${eb(CPR.getWealth(p.actor))}/${eb(p.share)})`).join(", ") }));
    }
    const done = [];
    try {
      for (const p of payers) {
        if (!p.share) continue;
        await CPR.changeWealth(p.actor, -p.share, reason, user.name);
        done.push(p);
      }
    } catch (err) {
      for (const p of done.reverse()) await CPR.changeWealth(p.actor, p.share, L("NEONHUB.Ledger.Refund"), user.name).catch(() => null);
      throw err;
    }
    return async () => {
      for (const p of done.reverse()) await CPR.changeWealth(p.actor, p.share, L("NEONHUB.Ledger.Refund"), user.name).catch(() => null);
    };
  }

  static #crewUsers(hq) {
    const ids = new Set(game.users.filter((u) => u.isGM).map((u) => u.id));
    for (const uuid of hq.crew) {
      let actor = null;
      try { actor = fromUuidSync(uuid); } catch { /* ignore */ }
      if (!actor) continue;
      for (const u of game.users) if (actor.testUserPermission(u, "OWNER")) ids.add(u.id);
    }
    return [...ids];
  }

  static async #announce(hq, text) {
    await ChatMessage.create({
      content: `<div class="neon-hub-chat"><i class="fa-solid fa-house-signal"></i> ${esc(text)}<br><small>${esc(L("NEONHUB.HQ.Chat.IPLeft", { ip: hq.ip }))}</small></div>`,
      speaker: { alias: hq.name },
      whisper: this.#crewUsers(hq)
    });
  }
}
