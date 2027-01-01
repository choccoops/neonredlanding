// Hooks fired with Hooks.call: the first listener that returns false stops them, for every module listening and for
// Foundry itself. An arrow function without braces returns whatever its one expression gives, so a false by accident
// (`(doc) => doc.isOwner && refresh()`) cancels someone's update. Used by check.mjs.

/** Foundry 13.351's own, then Monk's Active Tile Triggers 13.06's. */
const NAMES = new Set([
  "hotReload", "hotbarDrop", "dropRollTableSheetData", "dropActorSheetData", "dropCanvasData", "chatInput", "chatMessage", "chatBubble", "chatBubbleHTML",
  "applyActiveEffect", "modifyTokenAttribute", "preImportAdventure", "dealCards", "passCards", "returnCards", "preMoveToken", "canvasReady",
  "configureCanvasEnvironment", "activateNote",
  "getActiveTileConfigContext", "setupTileGroups", "setupTileActions", "preTriggerTile", "triggerTile"
]);

export const isStoppable = (name) => NAMES.has(name) || /^(preCreate|preUpdate|preDelete|paste)[A-Z]/.test(name);

/** Put on the line, or the one above, when the value is meant: `// may-cancel: why`. */
const ALLOW = /\/\/\s*may-cancel\b/;
const LISTENER = /Hooks\.(?:on|once)\(\s*(?:["'`]([^"'`]+)["'`]|([A-Za-z_$][\w$]*))\s*,\s*(async\b)?\s*(?:\([^()]*(?:\([^()]*\)[^()]*)*\)|[A-Za-z_$][\w$]*)\s*=>\s*(\{)?/g;

/** The listeners in a script that can cancel a hook by accident: [{ line, hook }]. */
export function accidentalCancels(text) {
  const lines = text.split("\n");
  const out = [];
  for (const m of text.matchAll(LISTENER)) {
    const [, name, variable, isAsync, braces] = m;
    if (isAsync || braces) continue;
    const line = text.slice(0, m.index).split("\n").length;
    if (/^\s*(\/\/|\*|\/\*)/.test(lines[line - 1])) continue;
    if (ALLOW.test(lines[line - 1]) || ALLOW.test(lines[line - 2] ?? "")) continue;
    let names = [name];
    if (!name) {
      // for (const hook of ["a", "b"]) Hooks.on(hook, ...): the nearest list above with that name.
      const loops = [...text.slice(0, m.index).matchAll(new RegExp(`\\bof\\s*\\[([^\\]]*)\\]`, "g"))].filter((l) => text.slice(0, l.index).trimEnd().endsWith(`const ${variable}`));
      names = [...(loops.at(-1)?.[1] ?? "").matchAll(/["'`]([^"'`]+)["'`]/g)].map((x) => x[1]);
    }
    const hook = names.find(isStoppable);
    if (hook) out.push({ line, hook });
  }
  return out;
}
