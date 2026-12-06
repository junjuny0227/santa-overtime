import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTIONS, DEFAULT_KEYS, MAX_KEYS, bindable, cleanKeys, assignKey, clearKey, actionFor, keyLabel, keysText } from "../src/keymap.js";

test("DEFAULT_KEYS matches the spec", () => {
  assert.deepEqual(ACTIONS, ["up", "down", "bear", "train", "coal", "use", "pause", "mute"]);
  assert.equal(MAX_KEYS, 2);
  assert.deepEqual(DEFAULT_KEYS, {
    up: ["ArrowUp"],
    down: ["ArrowDown"],
    bear: ["KeyA"],
    train: ["KeyS"],
    coal: ["KeyD"],
    use: ["ShiftLeft", "ShiftRight"],
    pause: ["Escape", "KeyP"],
    mute: ["KeyM"],
  });
});

test("cleanKeys falls back to a copy of the defaults for non-objects", () => {
  for (const raw of [undefined, "x", null]) {
    const k = cleanKeys(raw);
    assert.deepEqual(k, DEFAULT_KEYS);
    assert.notEqual(k, DEFAULT_KEYS);
    assert.notEqual(k.up, DEFAULT_KEYS.up);
  }
});

test("cleanKeys drops keys already used by an earlier action", () => {
  const k = cleanKeys({ bear: ["ArrowUp"] });
  assert.deepEqual(k.bear, []);
  assert.deepEqual(k.up, ["ArrowUp"]);
});

test("cleanKeys filters, caps, and defaults per action", () => {
  const k = cleanKeys({ bear: ["KeyA", "KeyB", "KeyD"], train: ["Enter", "KeyF"], coal: [], zzz: ["KeyZ"], mute: "KeyM" });
  assert.deepEqual(k.bear, ["KeyA", "KeyB"]);
  assert.deepEqual(k.train, []);
  assert.deepEqual(k.coal, []);
  assert.deepEqual(k.mute, ["KeyM"]);
  assert.equal("zzz" in k, false);
});

test("assignKey moves a key between actions without mutating the input", () => {
  const k = assignKey(DEFAULT_KEYS, "bear", 0, "KeyP");
  assert.deepEqual(k.bear, ["KeyP"]);
  assert.deepEqual(k.pause, ["Escape"]);
  assert.deepEqual(DEFAULT_KEYS.bear, ["KeyA"]);
  assert.deepEqual(DEFAULT_KEYS.pause, ["Escape", "KeyP"]);
  assert.deepEqual(assignKey(DEFAULT_KEYS, "bear", 1, "Space").bear, ["KeyA", "Space"]);
  assert.deepEqual(clearKey(DEFAULT_KEYS, "pause", 1).pause, ["Escape"]);
  assert.deepEqual(DEFAULT_KEYS.pause, ["Escape", "KeyP"]);
});

test("assignKey to a slot whose code is in the same action's other slot swaps them", () => {
  const keys = { ...DEFAULT_KEYS, bear: ["KeyA", "KeyB"] };
  assert.deepEqual(assignKey(keys, "bear", 0, "KeyB").bear, ["KeyB", "KeyA"]);
  assert.deepEqual(assignKey(keys, "bear", 1, "KeyA").bear, ["KeyB", "KeyA"]);
  assert.deepEqual(assignKey(keys, "bear", 0, "KeyA").bear, ["KeyA", "KeyB"], "same slot: unchanged");
  assert.deepEqual(keys.bear, ["KeyA", "KeyB"]);
});

test("bindable rejects reserved and malformed codes", () => {
  assert.equal(bindable("Enter"), false);
  assert.equal(bindable("KeyF"), false);
  assert.equal(bindable("Escape"), true);
  assert.equal(bindable("Key J"), false);
});

test("actionFor finds the owning action", () => {
  assert.equal(actionFor(DEFAULT_KEYS, "KeyS"), "train");
  assert.equal(actionFor(DEFAULT_KEYS, "ShiftRight"), "use");
  assert.equal(actionFor(DEFAULT_KEYS, "Space"), null);
});

test("keyLabel and keysText are short and readable", () => {
  assert.equal(keyLabel("KeyJ"), "J");
  assert.equal(keyLabel("DigitN"), "N");
  assert.equal(keyLabel("ArrowLeft"), "←");
  assert.equal(keyLabel("ShiftLeft"), "왼Shift");
  assert.equal(keyLabel("ShiftRight"), "오른Shift");
  assert.equal(keyLabel("Escape"), "Esc");
  assert.equal(keyLabel("Space"), "Space");
  assert.equal(keyLabel("Numpad1"), "Numpad1");
  assert.equal(keysText(DEFAULT_KEYS, "up"), "↑");
  assert.equal(keysText(DEFAULT_KEYS, "use"), "Shift");
  assert.equal(keysText(DEFAULT_KEYS, "pause"), "Esc/P");
  assert.equal(keysText(clearKey(DEFAULT_KEYS, "mute", 0), "mute"), "없음");
});
