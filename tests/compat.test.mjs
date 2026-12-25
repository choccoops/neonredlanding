import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";

// V13: everything lives under foundry.*, and none of the old globals exist here, so a bare one would throw.
const played = [];
class Picker { static upload() { return "uploaded"; } }
class ImagePopout {}
class FormDataExtended { object = { a: 1 }; }
globalThis.foundry = {
  applications: {
    api: { DialogV2: class {} },
    apps: { FilePicker: { implementation: Picker }, ImagePopout },
    ux: { TextEditor: { implementation: { getDragEventData: () => ({ type: "Actor" }) } }, FormDataExtended },
    handlebars: { renderTemplate: (p) => `html:${p}`, loadTemplates: (p) => p.length }
  },
  canvas: { loadTexture: (src) => `texture:${src}` },
  audio: { AudioHelper: { play: (data, broadcast) => played.push([data.src, broadcast]) } }
};
const { Compat } = await import("../scripts/compat.js");

test("Compat reads Foundry's namespaced classes and functions", () => {
  assert.equal(Compat.FilePicker.upload(), "uploaded");
  assert.deepEqual(Compat.getDragEventData({}), { type: "Actor" });
  assert.deepEqual(new Compat.FormDataExtended().object, { a: 1 });
  assert.equal(Compat.ImagePopout, ImagePopout);
  assert.equal(Compat.renderTemplate("a.hbs"), "html:a.hbs");
  assert.equal(Compat.loadTexture("a.webp"), "texture:a.webp");
});

test("a picker swapped in later (a host's own) is the one used", () => {
  foundry.applications.apps.FilePicker.implementation = class { static upload() { return "forge"; } };
  assert.equal(Compat.FilePicker.upload(), "forge");
});

test("sounds play on this screen only, and a missing one is no error", () => {
  Compat.playLocal("sounds/notify.wav");
  assert.deepEqual(played, [["sounds/notify.wav", false]]);
  const audio = foundry.audio;
  delete foundry.audio;
  Compat.playLocal("x.wav");
  foundry.audio = audio;
});

test("uploads go to the Data folder, or The Forge's library when it hosts the world", () => {
  assert.equal(Compat.uploadSource, "data");
  // The Forge declares a top-level class: a global name, not a property of globalThis.
  vm.runInThisContext("class ForgeVTT { static usingTheForge = true; }");
  assert.equal(globalThis.ForgeVTT, undefined);
  assert.equal(Compat.uploadSource, "forgevtt");
});
