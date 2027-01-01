import { MODULE_ID, SOCKET_NAME } from "./constants.js";
import { Compat, Notify } from "./compat.js";

/** How long a player waits for the GM's answer. */
export const REQUEST_TIMEOUT = 180_000;
/** A request stops counting this long before the player's own timer runs out, to cover the trip back. */
const EXPIRY_MARGIN = 2_000;

/**
 * Request/response channel to the active GM, plus broadcast events.
 * GM-side handlers run one at a time so two players can't spend the same HQ IP twice.
 *
 * A handler can come with an `ask` step: the part that waits for the GM to answer a dialog. It runs
 * before the queue, so an unanswered dialog doesn't hold up everyone else's requests. A request the
 * player has already given up on is dropped instead of running late, so asking again can't do it twice.
 */
export class HubSocket {
  static #pending = new Map();
  static #handlers = new Map();
  static #events = new Map();
  static #queue = Promise.resolve();

  static init() {
    game.socket.on(SOCKET_NAME, (msg, userId) => this.#onMessage(msg, userId));
  }

  static register(op, handler, { ask = null } = {}) {
    this.#handlers.set(op, { handler, ask });
  }

  static on(event, handler) {
    this.#events.set(event, handler);
  }

  /**
   * An event that opens a window on this screen: the GM's to send (a hub button's click runs on the GM's client), this
   * user's own, or anyone's while no GM is on and Monk's Active Tile Triggers runs the click on the player's client.
   */
  static onOpen(event, handler) {
    this.on(event, (payload, sender) => (sender?.isGM || sender?.id === game.user.id || (sender && !Compat.activeGM) ? handler(payload, sender) : null));
  }

  /** Send an event to the listed users (or everyone). Runs locally too when this user is listed. */
  static emit(event, payload = {}, userIds = null) {
    const targets = Array.isArray(userIds) ? userIds : null;
    if (!targets || targets.includes(game.user.id)) this.#runEvent(event, payload, game.user);
    const others = targets ? targets.filter((id) => id !== game.user.id) : null;
    if (others && !others.length) return;
    game.socket.emit(SOCKET_NAME, { kind: "event", event, payload, userIds: others });
  }

  static async request(op, payload, { timeout = REQUEST_TIMEOUT } = {}) {
    const gm = Compat.activeGM;
    if (!gm) throw new Error(game.i18n.localize("NEONHUB.Error.NoGM"));
    if (gm.isSelf) return this.#run(op, payload, game.user);
    const requestId = foundry.utils.randomID(16);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(requestId);
        reject(new Error(game.i18n.localize("NEONHUB.Error.Timeout")));
      }, timeout);
      this.#pending.set(requestId, { resolve, reject, timer });
      game.socket.emit(SOCKET_NAME, { kind: "request", requestId, op, payload, timeout, gmId: gm.id });
    });
  }

  /** When a request that arrived now stops counting (null: never, for the GM's own). */
  static expiry(timeout, now = Date.now()) {
    const ms = Number(timeout);
    return now + Math.max(0, (Number.isFinite(ms) && ms > 0 ? ms : REQUEST_TIMEOUT) - EXPIRY_MARGIN);
  }

  static async #run(op, payload, user, expires = null) {
    const entry = this.#handlers.get(op);
    if (!entry) throw new Error(`Unknown operation: ${op}`);
    const late = () => expires !== null && Date.now() > expires;
    const timedOut = () => new Error(game.i18n.localize("NEONHUB.Error.Timeout"));
    if (entry.ask) {
      await entry.ask(payload, user);
      if (late()) {
        Notify.warn(game.i18n.format("NEONHUB.Error.Expired", { user: user?.name ?? "?" }));
        throw timedOut();
      }
    }
    const job = this.#queue.then(() => {
      if (late()) throw timedOut();
      return entry.handler(payload, user);
    });
    this.#queue = job.catch(() => null);
    return job;
  }

  static async #runEvent(event, payload, sender) {
    const handler = this.#events.get(event);
    if (!handler) return;
    try {
      await handler(payload, sender);
    } catch (err) {
      console.error(`${MODULE_ID} | event "${event}" failed`, err);
    }
  }

  /**
   * @param {object} msg
   * @param {string} userId - who sent it, as Foundry's server stamps it on every module message. A sender named in the
   *   message itself could be anyone: a player's console could have signed a request as the GM.
   */
  static async #onMessage(msg, userId) {
    if (!msg || typeof msg !== "object") return;
    if (msg.kind === "request") {
      if (msg.gmId !== game.user.id) return;
      const user = game.users.get(userId);
      let reply;
      try {
        if (!user) throw new Error("Unknown user");
        reply = { ok: true, result: await this.#run(msg.op, msg.payload, user, this.expiry(msg.timeout)) };
      } catch (err) {
        console.warn(`${MODULE_ID} | request "${msg.op}" from ${user?.name} failed:`, err);
        reply = { ok: false, error: err?.message ?? String(err) };
      }
      game.socket.emit(SOCKET_NAME, { kind: "response", requestId: msg.requestId, targetId: userId, ...reply });
      return;
    }
    if (msg.kind === "response") {
      if (msg.targetId !== game.user.id || !game.users.get(userId)?.isGM) return;
      const pending = this.#pending.get(msg.requestId);
      if (!pending) return;
      clearTimeout(pending.timer);
      this.#pending.delete(msg.requestId);
      if (msg.ok) pending.resolve(msg.result);
      else pending.reject(new Error(msg.error));
      return;
    }
    if (msg.kind === "event") {
      if (Array.isArray(msg.userIds) && !msg.userIds.includes(game.user.id)) return;
      await this.#runEvent(msg.event, msg.payload, game.users.get(userId));
    }
  }
}
