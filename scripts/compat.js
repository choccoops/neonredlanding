/**
 * Foundry's own classes and functions, looked up in one place. They live under `foundry.*` (V13), and are read when
 * they're used, not when the script loads, so a host that swaps one out (The Forge's file picker) is picked up.
 */

/** Notifications. Every toast in the module goes through here; Foundry cleans the message's HTML. */
function toast(type, message, options) {
  const notes = typeof ui === "undefined" ? null : ui.notifications;
  return notes?.[type] ? notes[type](message, options) : null;
}

export const Notify = {
  info: (message, options) => toast("info", message, options),
  warn: (message, options) => toast("warn", message, options),
  error: (message, options) => toast("error", message, options)
};

/**
 * Open a window, or bring it forward when it's open already. Foundry draws a window in its own time and can only bring
 * forward one that has been drawn (bringToFront throws before that), so that waits for the drawing.
 * @returns {Promise} settles once the window is up; callers that hand back the window don't have to wait for it
 */
export async function showWindow(app) {
  await app.render({ force: true });
  if (app.rendered) app.bringToFront();
  return app;
}

export const Compat = {
  get DialogV2() {
    return foundry.applications.api.DialogV2;
  },

  get FilePicker() {
    return foundry.applications.apps.FilePicker.implementation;
  },

  get TextEditor() {
    return foundry.applications.ux.TextEditor.implementation;
  },

  get ImagePopout() {
    return foundry.applications.apps.ImagePopout;
  },

  get FormDataExtended() {
    return foundry.applications.ux.FormDataExtended;
  },

  renderTemplate(path, data) {
    return foundry.applications.handlebars.renderTemplate(path, data);
  },

  loadTemplates(paths) {
    return foundry.applications.handlebars.loadTemplates(paths);
  },

  /** Load (or reuse) a canvas texture. */
  loadTexture(src) {
    return foundry.canvas.loadTexture(src);
  },

  /** Play a sound on this screen only. No sound is never worth an error. */
  playLocal(src, volume = 0.6) {
    try {
      foundry.audio.AudioHelper.play({ src, volume, autoplay: true, loop: false }, false);
    } catch { /* no sound, no matter */ }
  },

  getDragEventData(event) {
    return this.TextEditor.getDragEventData(event);
  },

  /** The element a hook handed over: an HTMLElement, or the first of a list (another module's jQuery). */
  element(html) {
    if (!html) return null;
    if (html instanceof HTMLElement) return html;
    return html[0] ?? null;
  },

  /** First active GM, the one who runs requests. */
  get activeGM() {
    return game.users.activeGM ?? game.users.find((u) => u.isGM && u.active) ?? null;
  },

  /**
   * The character someone at this keyboard means when they name none: the one assigned to them, else the only one they
   * own (a player is often made an owner and never given the character in their user settings).
   */
  ownCharacter() {
    if (game.user.character) return game.user.character;
    if (game.user.isGM) return null;
    const mine = (game.actors?.filter?.((a) => a.type === "character" && a.isOwner)) ?? [];
    return mine.length === 1 ? mine[0] : null;
  },

  /** Where generated images are uploaded: The Forge's asset library when hosted there, else the Data folder. */
  get uploadSource() {
    // The Forge declares its class at the top level of a script: a name to use, not a property of globalThis.
    const forge = globalThis.ForgeVTT ?? (typeof ForgeVTT === "undefined" ? null : ForgeVTT);
    return forge?.usingTheForge ? "forgevtt" : "data";
  }
};
