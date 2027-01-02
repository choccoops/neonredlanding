export const MODULE_ID = "cpr-neon-full-borg";
export const HUB_ID = "cpr-neon-hub";
export const SYSTEM_ID = "cyberpunk-red-core";
export const TEMPLATE_PATH = `modules/${MODULE_ID}/templates`;

/** The 2070 bodies, one Actor each with its chrome installed. */
export const BODIES_PACK = `${MODULE_ID}.fbc-bodies-2070`;
/** Body packages (for shops), chassis parts, the Biosystem and brain food. */
export const ITEMS_PACK = `${MODULE_ID}.fbc-2070`;

/** Actor flag: { body: { id, name }, since, worn: [body ids], coreSlots: { itemId: slots },
 * maxima: { body id: the maximum Humanity they had in it }, biosystem: whether a Biosystem was ever paid for }. */
export const FBC_FLAG = "fbc";
/** Item flag on every piece a body put in: the body actor's id. */
export const BODY_FLAG = "body";

/** Notifications (Foundry escapes the message, so a name shows as it's written). */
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
