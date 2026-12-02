import { MODULE_ID } from "../constants.js";
import { JournalStore } from "./journal-store.js";
import { gigEvents } from "./journal-data.js";

/**
 * Hooks on every client that can see the gig's entry:
 * gigChanged (entry, { from, to, gig }) when a gig's status moves ("found", "active", "completed", "failed";
 * `from` is null for a gig just made), and gigPaid (entry, gig) when its payout is recorded.
 */
export const GIG_HOOK = `${MODULE_ID}.gigChanged`;
export const GIG_PAID_HOOK = `${MODULE_ID}.gigPaid`;

/**
 * Gigs are journal pages, and more than one thing moves them (the Journal's buttons, the API other modules use,
 * a GM editing the record), so the hooks are called from what the page holds, not from a button.
 */
export const GigEvents = {
  _seen: new Map(),

  _gig(page) {
    return JournalStore.kind(page) === "gig" ? JournalStore.data(page) : null;
  },

  /** Start watching: what every gig is now is not news. */
  watch() {
    this._seen.clear();
    for (const entry of game.journal ?? []) {
      for (const page of entry.pages ?? []) {
        const gig = this._gig(page);
        if (gig) this._seen.set(page.id, { status: gig.status, paid: !!gig.payout });
      }
    }
  },

  /** A page was made or changed. */
  changed(page) {
    const gig = this._gig(page);
    if (!gig) return;
    const before = this._seen.get(page.id);
    this._seen.set(page.id, { status: gig.status, paid: !!gig.payout });
    for (const e of gigEvents(before, gig)) {
      if (e.hook === "paid") Hooks.callAll(GIG_PAID_HOOK, page.parent, gig);
      else Hooks.callAll(GIG_HOOK, page.parent, { from: e.from, to: e.to, gig });
    }
  },

  removed(page) {
    this._seen.delete(page.id);
  }
};
