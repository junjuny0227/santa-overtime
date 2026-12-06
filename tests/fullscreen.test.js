import { test } from "node:test";
import assert from "node:assert/strict";
import { canFullscreen, toggleFullscreen, fullscreenKey } from "../src/ui/fullscreen.js";
import { titleKeysText } from "../src/ui/overlay.js";
import { DEFAULT_KEYS } from "../src/keymap.js";
import { howtoSections } from "../src/ui/howto.js";

// a document stand-in: records the calls, and goes full screen on request
function fakeDoc({ enabled = true } = {}) {
  const calls = [];
  const doc = {
    fullscreenEnabled: enabled,
    fullscreenElement: null,
    documentElement: {
      requestFullscreen() {
        calls.push("request");
        doc.fullscreenElement = doc.documentElement;
        return Promise.resolve();
      },
    },
    exitFullscreen() {
      calls.push("exit");
      doc.fullscreenElement = null;
      return Promise.resolve();
    },
  };
  return { doc, calls };
}

test("F toggles full screen: in when windowed, out when full", async () => {
  const { doc, calls } = fakeDoc();
  await toggleFullscreen(doc);
  assert.ok(doc.fullscreenElement);
  await toggleFullscreen(doc);
  assert.equal(doc.fullscreenElement, null);
  assert.deepEqual(calls, ["request", "exit"]);
});

test("no full screen support (iPhone Safari): no button, and F does nothing", async () => {
  const { doc, calls } = fakeDoc({ enabled: false });
  assert.equal(canFullscreen(doc), false);
  assert.equal(canFullscreen(fakeDoc().doc), true);
  await toggleFullscreen(doc);
  assert.deepEqual(calls, []);
});

test("a refused request never throws", async () => {
  const { doc } = fakeDoc();
  doc.documentElement.requestFullscreen = () => Promise.reject(new Error("denied"));
  await assert.doesNotReject(toggleFullscreen(doc));
});

test("F is the full screen key, and the key hints say so", () => {
  const key = (over) => ({ code: "KeyF", repeat: false, ctrlKey: false, metaKey: false, altKey: false, target: null, ...over });
  assert.equal(fullscreenKey(key()), true);
  assert.equal(fullscreenKey(key({ repeat: true })), false);
  assert.equal(fullscreenKey(key({ metaKey: true })), false); // Cmd+F is the browser's find
  assert.equal(fullscreenKey(key({ target: { closest: () => ({}) } })), false); // typing an F in the nickname
  assert.ok(titleKeysText(DEFAULT_KEYS).includes("F 전체화면"));
  const controls = howtoSections().find((s) => s.id === "controls").items;
  assert.ok(controls.some((line) => line.includes("F 전체화면")));
});
