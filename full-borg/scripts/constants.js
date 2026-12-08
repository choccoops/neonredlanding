export const MODULE_ID = "cpr-neon-full-borg";
export const HUB_ID = "cpr-neon-hub";
export const SYSTEM_ID = "cyberpunk-red-core";
export const TEMPLATE_PATH = `modules/${MODULE_ID}/templates`;

/** The 2070 bodies, one Actor each with its chrome installed. */
export const BODIES_PACK = `${MODULE_ID}.fbc-bodies-2070`;
/** Body packages (for shops), chassis parts, the Biosystem and brain food. */
export const ITEMS_PACK = `${MODULE_ID}.fbc-2070`;

/** Actor flag: { body: { id, name }, since, worn: [body ids], coreSlots: { itemId: slots } }. */
export const FBC_FLAG = "fbc";
/** Item flag on every piece a body put in: the body actor's id. */
export const BODY_FLAG = "body";

/**
 * Notifications that show a name as it's written: Foundry v12 inserts the message as HTML (v13 escapes it
 * itself), so a body or character called "<b>Rex</b>" would be read as markup.
 */
function toast(type, message, options) {
  const notes = typeof ui === "undefined" ? null : ui.notifications;
  if (!notes?.[type]) return null;
  let generation = 12;
  try {
    generation = Number(game.release?.generation ?? 12);
  } catch {
    // no game yet: treated as v12
  }
  const plain = String(message ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  return notes[type](generation >= 13 ? message : plain, options);
}

export const Notify = {
  info: (message, options) => toast("info", message, options),
  warn: (message, options) => toast("warn", message, options),
  error: (message, options) => toast("error", message, options)
};
