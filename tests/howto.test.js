import { test } from "node:test";
import assert from "node:assert/strict";
import { createHowtoSeen, howtoSections, STAGE_TRAITS } from "../src/ui/howto.js";
import { howtoKey, opensHowto, startsRun } from "../src/ui/overlay.js";
import { BASE_POINTS, LIT_BONUS, MAX_MULT, MAX_HEARTS, COMBO_STEP, HEIGHT_BONUS, multiplier } from "../src/game/score.js";
import { RANKS } from "../src/game/rank.js";
import { STAGES } from "../src/game/stages.js";

const fake = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const broken = {
  getItem() { throw new Error("blocked"); },
  setItem() { throw new Error("blocked"); },
};

test("the how-to shows on the first visit only, and the flag persists", () => {
  const s = fake();
  const a = createHowtoSeen(s);
  assert.equal(a.shouldShow(), true);
  a.markSeen();
  assert.equal(a.shouldShow(), false);
  assert.equal(createHowtoSeen(s).shouldShow(), false); // a reload
  assert.equal(s.getItem("santa-overtime:howto-seen"), "1");
});

test("blocked or missing storage still shows it once per page load", () => {
  for (const s of [broken, null]) {
    const f = createHowtoSeen(s);
    assert.equal(f.shouldShow(), true);
    f.markSeen();
    assert.equal(f.shouldShow(), false);
  }
});

test("combo step is exported and drives the multiplier", () => {
  assert.equal(COMBO_STEP, 3);
  assert.equal(multiplier(COMBO_STEP - 1), 1);
  assert.equal(multiplier(COMBO_STEP), 2);
});

const flat = () => howtoSections().flatMap((s) => [s.title, ...s.items]).join("\n");

test("how-to text is built from the real constants", () => {
  const t = flat();
  assert.match(t, new RegExp(`${BASE_POINTS}점`));
  assert.match(t, new RegExp(`${COMBO_STEP}개마다`));
  assert.match(t, new RegExp(`x${MAX_MULT}`));
  assert.match(t, new RegExp(`x${LIT_BONUS}`));
  for (const r of RANKS) assert.match(t, new RegExp(`${r.title}.*${r.min}점 이상`));
  for (const st of STAGES) assert.match(t, new RegExp(`${st.name}`));
  assert.match(t, new RegExp(`${STAGES.length}개 스테이지`));
});

test("the score section has one line on the height bonus, with its multipliers from the constants", () => {
  const score = howtoSections().find((s) => s.id === "score").items;
  const lines = score.filter((l) => l.includes("높은 곳"));
  assert.deepEqual(lines, [`높은 곳에서 던질수록 보너스 (↑x${HEIGHT_BONUS[1]}, 최대 ↑x${HEIGHT_BONUS[2]})`]);
});

test("every stage has a trait", () => {
  for (const st of STAGES) assert.ok(STAGE_TRAITS[st.id], `stage ${st.id}`);
});

const key = (code, extra = {}) => ({ code, repeat: false, ctrlKey: false, metaKey: false, target: null, ...extra });
const onButton = { closest: (sel) => (sel === "button" ? {} : null) };

test("Enter and Esc close the how-to; Space and repeats do not", () => {
  assert.equal(howtoKey(key("Enter")), true);
  assert.equal(howtoKey(key("Escape")), true);
  assert.equal(howtoKey(key("Space")), false);
  assert.equal(howtoKey(key("Enter", { repeat: true })), false);
  assert.equal(howtoKey(key("Enter", { metaKey: true })), false);
});

test("Enter on a focused button leaves the click to the button, Esc still closes", () => {
  assert.equal(howtoKey(key("Enter", { target: onButton })), false);
  assert.equal(howtoKey(key("Escape", { target: onButton })), true);
});

test("how-to says the crows aim at the sleigh, and the red ! follows the sleigh until the crow comes in", () => {
  const danger = howtoSections().find((s) => s.id === "danger").items;
  assert.ok(danger.includes("까마귀는 썰매 높이를 노리고 와요"));
  assert.ok(danger.includes("오른쪽 끝 빨간 ! 표시는 썰매를 따라오다가, 까마귀가 나타나면 그 높이에 멈춰요"));
});

test("how-to mentions MAX_HEARTS", () => {
  assert.match(flat(), new RegExp(`하트 ${MAX_HEARTS}개`));
});

test("H opens the how-to from the title only", () => {
  assert.equal(opensHowto(key("KeyH"), "title"), true);
  assert.equal(opensHowto(key("KeyH"), "play"), false);
  assert.equal(opensHowto(key("KeyH", { repeat: true }), "title"), false);
});

test("Enter on a focused title button leaves the click to the button", () => {
  assert.equal(startsRun(key("Enter", { target: onButton }), "title"), false);
  assert.equal(startsRun(key("Space", { target: onButton }), "title"), true);
});

test("the score section says only one gift per house scores", () => {
  const score = howtoSections().find((s) => s.id === "score").items;
  assert.ok(score.includes("한 집에는 선물 하나만 점수"));
});
