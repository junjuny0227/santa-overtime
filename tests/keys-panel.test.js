import { test } from "node:test";
import assert from "node:assert/strict";
import { createKeysPanel } from "../src/ui/keys-panel.js";
import { ACTIONS, DEFAULT_KEYS, keysFor } from "../src/keymap.js";
import { fakeDom, fakeUi } from "./fake-dom.js";

const HINT = "칸을 누르고 쓸 키를 누르세요 · Esc 취소 · Backspace 지우기";

function setup(start = DEFAULT_KEYS) {
  const root = fakeDom(), ui = fakeUi(root);
  let keys = start;
  const changes = [];
  let closed = 0;
  const p = createKeysPanel(ui, {
    getKeys: () => keys,
    onChange: (k) => {
      changes.push(k);
      keys = k;
    },
    onClose: () => closed++,
  });
  const panel = ui.screens[0];
  const rows = () => panel.byClass("key-row");
  const slot = (action, i) => panel.findAll((n) => n.tagName === "BUTTON" && n.dataset.action === action && n.dataset.slot === String(i))[0];
  const button = (label) => panel.findAll((n) => n.tagName === "BUTTON" && n.textContent === label)[0];
  const hint = () => panel.byClass("key-hint")[0].textContent;
  const press = (code, extra = {}) => p.handleKey({ code, target: null, preventDefault() {}, ...extra });
  return { p, panel, rows, slot, button, hint, press, changes, closed: () => closed, keys: () => keys };
}

test("opens with a row per action and the default labels", () => {
  const { p, panel, rows, slot, button } = setup();
  assert.equal(p.isOpen(), false);
  p.show();
  assert.equal(p.isOpen(), true);
  assert.ok(panel.shown);
  assert.ok(panel.textContent.includes("키 설정"));
  assert.equal(rows().length, 8);
  const labels = ACTIONS.flatMap((a) => [0, 1].map((i) => slot(a, i).textContent));
  assert.deepEqual(labels, ["↑", "—", "↓", "—", "A", "—", "S", "—", "D", "—", "왼Shift", "오른Shift", "Esc", "P", "M", "—"]);
  assert.ok(panel.textContent.includes(HINT));
  assert.ok(button("기본값으로") && button("닫기"));
  assert.equal(panel.byClass("key-none").filter((n) => n.shown).length, 0);
});

test("a clicked slot waits for a key, and the key is assigned", () => {
  const { p, slot, press, changes } = setup();
  p.show();
  slot("bear", 0).click();
  assert.equal(slot("bear", 0).textContent, "키 입력…");
  assert.equal(p.isCapturing(), true);
  assert.equal(press("KeyJ"), true);
  assert.deepEqual(changes.at(-1).bear, ["KeyJ"]);
  assert.equal(p.isCapturing(), false);
  assert.equal(slot("bear", 0).textContent, "J");
});

test("while capturing: M moves from mute, H is refused, Esc cancels, Space is taken", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { p, slot, press, changes, hint, closed } = setup();
  p.show();
  slot("bear", 0).click();
  assert.equal(press("KeyM"), true);
  assert.deepEqual(changes.at(-1).bear, ["KeyM"]);
  assert.deepEqual(changes.at(-1).mute, []);

  slot("bear", 0).click();
  assert.equal(press("KeyH"), true);
  assert.equal(changes.length, 1, "H is not bindable");
  assert.equal(hint(), "쓸 수 없는 키예요");
  t.mock.timers.tick(2000);
  assert.equal(hint(), HINT);

  assert.equal(press("Escape"), true);
  assert.equal(changes.length, 1);
  assert.equal(closed(), 0);
  assert.equal(p.isOpen(), true);
  assert.equal(p.isCapturing(), false);
  assert.equal(slot("bear", 0).textContent, "M");

  slot("bear", 0).click();
  assert.equal(press("Space"), true);
  assert.deepEqual(changes.at(-1).bear, ["Space"]);
});

test("Esc when not capturing closes; Backspace clears; 기본값으로 resets", () => {
  const { p, slot, press, changes, button, closed } = setup();
  p.show();
  slot("pause", 1).click();
  assert.equal(press("Backspace"), true);
  assert.deepEqual(changes.at(-1).pause, ["Escape"]);
  button("기본값으로").click();
  assert.deepEqual(changes.at(-1), DEFAULT_KEYS);
  assert.equal(press("Escape"), true);
  assert.equal(closed(), 1);
  assert.equal(press("Enter"), true);
  assert.equal(closed(), 2, "Enter outside a button closes too");
  button("닫기").click();
  assert.equal(closed(), 3);
});

test("not capturing: Space and Enter on a focused button are left to the button; NumpadEnter acts as Enter", () => {
  const { p, press, closed } = setup();
  p.show();
  const onButton = { closest: (sel) => (sel === "button" ? {} : null) };
  for (const code of ["Space", "Enter", "NumpadEnter"]) {
    let prevented = false;
    assert.equal(press(code, { target: onButton, preventDefault: () => (prevented = true) }), true);
    assert.equal(prevented, false, `${code} on a button keeps its default (the click)`);
  }
  assert.equal(closed(), 0);
  let prevented = false;
  assert.equal(press("Space", { preventDefault: () => (prevented = true) }), true);
  assert.equal(prevented, true, "Space off a button does nothing (no page scroll)");
  assert.equal(closed(), 0);
  assert.equal(press("NumpadEnter"), true);
  assert.equal(closed(), 1, "NumpadEnter outside a button closes");
});

test("the keyup of a Space captured as a key is swallowed (Firefox would click the slot again); later ones are not", () => {
  const { p, panel, slot, press, changes } = setup();
  const keyup = () => {
    let prevented = false;
    panel.dispatch("keyup", { code: "Space", preventDefault: () => (prevented = true) });
    return prevented;
  };
  p.show();
  assert.equal(keyup(), false, "no capture, no swallow");
  slot("bear", 0).click();
  press("Space");
  assert.deepEqual(changes.at(-1).bear, ["Space"]);
  assert.equal(keyup(), true);
  assert.equal(keyup(), false, "only the one keyup");
  slot("train", 0).click();
  press("Space");
  p.hide();
  assert.equal(keyup(), false, "hide clears it");
});

test("an action with no keys shows 없음", () => {
  const { p, rows } = setup({ ...DEFAULT_KEYS, mute: [] });
  p.show();
  const none = rows().filter((r) => r.byClass("key-none").some((n) => n.shown));
  assert.equal(none.length, 1);
  assert.ok(none[0].textContent.includes("음소거"));
  assert.ok(none[0].textContent.includes("없음"));
});

test("a closed panel does not take keys", () => {
  const { p, press } = setup();
  assert.equal(press("KeyJ"), false);
  p.show();
  p.hide();
  assert.equal(p.isOpen(), false);
  assert.equal(press("Escape"), false);
});

test("keysFor falls back to the defaults without progress", () => {
  assert.equal(keysFor(null), DEFAULT_KEYS);
  assert.equal(keysFor(undefined), DEFAULT_KEYS);
  const keys = { ...DEFAULT_KEYS, bear: ["KeyJ"] };
  assert.equal(keysFor({ keys }), keys);
});
