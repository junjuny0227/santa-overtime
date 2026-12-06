import { test } from "node:test";
import assert from "node:assert/strict";
import { createInput, isTextEntry } from "../src/input.js";
import { ACTIONS, DEFAULT_KEYS, assignKey } from "../src/keymap.js";

const key = (type, code, repeat = false) =>
  Object.assign(new Event(type), { code, repeat, preventDefault() {} });

const keys = DEFAULT_KEYS;

test("a throw key registers its own action; unmapped keys do nothing", () => {
  const t = new EventTarget();
  const input = createInput(t, () => keys);
  t.dispatchEvent(key("keydown", "KeyA"));
  assert.equal(input.consumePressed("bear"), true);
  t.dispatchEvent(key("keydown", "Space"));
  for (const a of ACTIONS) assert.equal(input.consumePressed(a), false, a);
});

test("either Shift key uses the held item", () => {
  const t = new EventTarget();
  const input = createInput(t, () => keys);
  t.dispatchEvent(key("keydown", "ShiftLeft"));
  assert.equal(input.consumePressed("use"), true);
  t.dispatchEvent(key("keydown", "ShiftRight"));
  assert.equal(input.consumePressed("use"), true);
});

test("a press is consumed once", () => {
  const t = new EventTarget();
  const input = createInput(t, () => keys);
  t.dispatchEvent(key("keydown", "KeyS"));
  assert.equal(input.consumePressed("train"), true);
  assert.equal(input.consumePressed("train"), false);
});

test("a repeat keydown does not register a press", () => {
  const t = new EventTarget();
  const input = createInput(t, () => keys);
  t.dispatchEvent(key("keydown", "KeyD", true));
  assert.equal(input.consumePressed("coal"), false);
});

test("isDown is true between keydown and keyup", () => {
  const t = new EventTarget();
  const input = createInput(t, () => keys);
  assert.equal(input.isDown("up"), false);
  t.dispatchEvent(key("keydown", "ArrowUp"));
  assert.equal(input.isDown("up"), true);
  t.dispatchEvent(key("keyup", "ArrowUp"));
  assert.equal(input.isDown("up"), false);
});

test("keyup releases the action recorded at keydown", () => {
  const t = new EventTarget();
  let current = keys;
  const input = createInput(t, () => current);
  t.dispatchEvent(key("keydown", "ArrowUp"));
  assert.equal(input.isDown("up"), true);
  current = assignKey(current, "bear", 0, "ArrowUp");
  t.dispatchEvent(key("keyup", "ArrowUp"));
  assert.equal(input.isDown("up"), false);
});

test("preventDefault is called for mapped keys only", () => {
  const t = new EventTarget();
  createInput(t, () => keys);
  let n = 0;
  const e = (code) => Object.assign(new Event("keydown"), { code, repeat: false, preventDefault() { n++; } });
  t.dispatchEvent(e("KeyA"));
  t.dispatchEvent(e("KeyX"));
  assert.equal(n, 1);
});

test("dispose removes listeners", () => {
  const t = new EventTarget();
  const input = createInput(t, () => keys);
  input.dispose();
  t.dispatchEvent(key("keydown", "KeyA"));
  assert.equal(input.consumePressed("bear"), false);
});

test("reset clears held and pressed state", () => {
  const t = new EventTarget();
  const input = createInput(t, () => keys);
  t.dispatchEvent(key("keydown", "ArrowUp"));
  t.dispatchEvent(key("keydown", "KeyA"));
  input.reset();
  assert.equal(input.isDown("up"), false);
  assert.equal(input.consumePressed("bear"), false);
});

test("reset forgets a press made before a run starts", () => {
  const t = new EventTarget();
  const input = createInput(t, () => assignKey(keys, "bear", 0, "Space"));
  t.dispatchEvent(key("keydown", "Space"));
  input.reset();
  assert.equal(input.consumePressed("bear"), false);
});

test("keys pressed with ctrl or meta are ignored and not prevented", () => {
  const t = new EventTarget();
  const input = createInput(t, () => keys);
  let prevented = 0;
  for (const mod of ["ctrlKey", "metaKey"]) {
    const e = Object.assign(new Event("keydown"), { code: "KeyP", repeat: false, [mod]: true, preventDefault() { prevented++; } });
    t.dispatchEvent(e);
  }
  assert.equal(input.consumePressed("pause"), false);
  assert.equal(prevented, 0);
});

test("keys typed into a text field (the nickname input) are not game actions and type normally", () => {
  const t = new EventTarget();
  const input = createInput(t, () => keys);
  const field = { closest: (sel) => (sel.includes("input") ? field : null) };
  let prevented = 0;
  for (const code of ["Space", "KeyM", "KeyP", "Escape", "KeyA", "KeyS", "ArrowUp"]) {
    const e = Object.assign(new Event("keydown"), { code, repeat: false, preventDefault() { prevented++; } });
    Object.defineProperty(e, "target", { value: field });
    t.dispatchEvent(e);
  }
  assert.equal(prevented, 0);
  for (const a of ["bear", "train", "mute", "pause", "up", "down"]) assert.equal(input.consumePressed(a), false, a);
  assert.equal(input.isDown("up"), false);
});

test("isTextEntry spots inputs and textareas only", () => {
  const at = (match) => ({ closest: (sel) => (sel.split(",").map((s) => s.trim()).includes(match) ? {} : null) });
  assert.equal(isTextEntry(at("input")), true);
  assert.equal(isTextEntry(at("textarea")), true);
  assert.equal(isTextEntry(at("button")), false);
  assert.equal(isTextEntry(null), false);
  assert.equal(isTextEntry(window_), false);
});
const window_ = {}; // a window or document target has no closest()
