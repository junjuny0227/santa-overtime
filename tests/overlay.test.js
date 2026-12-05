import { test } from "node:test";
import assert from "node:assert/strict";
import { bannerVisible, startsRun } from "../src/ui/overlay.js";

test("banner shows only early in the countdown and never while paused", () => {
  assert.equal(bannerVisible({ mode: "countdown", timer: 0.2, paused: false }), true);
  assert.equal(bannerVisible({ mode: "countdown", timer: 1.5, paused: false }), false);
  assert.equal(bannerVisible({ mode: "countdown", timer: 0.2, paused: true }), false);
  assert.equal(bannerVisible({ mode: "play", timer: 0.2, paused: false }), false);
});

const key = (code, extra = {}) => ({ code, repeat: false, ctrlKey: false, metaKey: false, target: null, ...extra });
const onButton = { closest: (sel) => (sel === "button" ? {} : null) };

test("Space or Enter starts a run from the title", () => {
  assert.equal(startsRun(key("Space"), "title"), true);
  assert.equal(startsRun(key("Enter"), "title"), true);
  assert.equal(startsRun(key("Enter", { repeat: true }), "title"), false);
  assert.equal(startsRun(key("Enter", { metaKey: true }), "title"), false);
});

test("only Enter retries from the result screen, and not on a focused button", () => {
  assert.equal(startsRun(key("Enter"), "result"), true);
  assert.equal(startsRun(key("Space"), "result"), false);
  assert.equal(startsRun(key("Enter", { target: onButton }), "result"), false);
  assert.equal(startsRun(key("Enter", { repeat: true }), "result"), false);
});

test("no key starts a run mid-game", () => {
  for (const mode of ["countdown", "play", "transition", "finale"]) {
    assert.equal(startsRun(key("Enter"), mode), false);
    assert.equal(startsRun(key("Space"), mode), false);
  }
});
