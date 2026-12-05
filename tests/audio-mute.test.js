import { test } from "node:test";
import assert from "node:assert/strict";
import { loadMuted, saveMuted } from "../src/audio/mute.js";

const fake = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const broken = {
  getItem() { throw new Error("blocked"); },
  setItem() { throw new Error("blocked"); },
};

test("sound starts on; a saved mute is remembered", () => {
  const s = fake();
  assert.equal(loadMuted(s), false);
  saveMuted(s, true);
  assert.equal(loadMuted(s), true);
  saveMuted(s, false);
  assert.equal(loadMuted(s), false);
});

test("blocked or missing storage never throws and means sound on", () => {
  assert.equal(loadMuted(broken), false);
  assert.equal(loadMuted(null), false);
  assert.doesNotThrow(() => saveMuted(broken, true));
  assert.doesNotThrow(() => saveMuted(null, true));
});
