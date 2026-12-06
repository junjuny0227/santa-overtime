import { test } from "node:test";
import assert from "node:assert/strict";
import { startsRun, pauseAllowed, versusExitAllowed, leavesVersus, nameplateVisible } from "../src/ui/overlay.js";

const key = (code, extra = {}) => ({ code, repeat: false, ctrlKey: false, metaKey: false, isComposing: false, target: null, ...extra });
const inField = { closest: (sel) => (sel.includes("input") ? {} : null) };

test("P and Esc pause a solo run but never a versus run", () => {
  for (const mode of ["countdown", "play", "transition", "finale"]) {
    assert.equal(pauseAllowed(mode, false), true, mode);
    assert.equal(pauseAllowed(mode, true), false, mode);
  }
  for (const mode of ["title", "result"]) assert.equal(pauseAllowed(mode, false), false);
});

test("in versus, Enter and Space never start a solo run from the result or the title", () => {
  assert.equal(startsRun(key("Enter"), "result", true), false);
  assert.equal(startsRun(key("Space"), "title", true), false);
  assert.equal(startsRun(key("Enter"), "title", true), false);
  assert.equal(startsRun(key("Enter"), "result", false), true, "solo is unchanged");
});

test("Esc leaves the versus panel, even from its text fields, but not mid-IME or on repeat", () => {
  assert.equal(leavesVersus(key("Escape")), true);
  assert.equal(leavesVersus(key("Escape", { target: inField })), true);
  assert.equal(leavesVersus(key("Escape", { isComposing: true })), false);
  assert.equal(leavesVersus(key("Escape", { repeat: true })), false);
  assert.equal(leavesVersus(key("Enter")), false);
  assert.equal(leavesVersus(key("Space")), false);
});

test("the nameplate shows through the first countdown and 2 s into the race", () => {
  assert.equal(nameplateVisible({ mode: "countdown", stageIndex: 0, timer: 0 }), true);
  assert.equal(nameplateVisible({ mode: "play", stageIndex: 0, timer: 1.9 }), true);
  assert.equal(nameplateVisible({ mode: "play", stageIndex: 0, timer: 2 }), false);
  assert.equal(nameplateVisible({ mode: "countdown", stageIndex: 1, timer: 0 }), false);
  assert.equal(nameplateVisible({ mode: "result", stageIndex: 0, timer: 0 }), false);
  assert.equal(nameplateVisible({ mode: "title", stageIndex: 0, timer: 0 }), false);
});

test("a race can be left only while the opponent is lost", () => {
  for (const mode of ["countdown", "play", "transition", "finale"]) {
    assert.equal(versusExitAllowed(mode, true, true), true, mode);
    assert.equal(versusExitAllowed(mode, true, false), false, mode);
    assert.equal(versusExitAllowed(mode, false, true), false, mode);
  }
  for (const mode of ["title", "result"]) assert.equal(versusExitAllowed(mode, true, true), false, mode);
});
