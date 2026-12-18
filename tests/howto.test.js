import { test } from "node:test";
import assert from "node:assert/strict";
import { createHowtoSeen, howtoPages, STAGE_TRAITS } from "../src/ui/howto.js";
import { howtoKey, opensHowto, startsRun, titleKeysText } from "../src/ui/overlay.js";
import { SCENE_IDS } from "../src/ui/howto-scenes.js";
import { DEFAULT_KEYS, assignKey } from "../src/keymap.js";
import { ITEM_DUR } from "../src/game/items.js";
import { BASE_POINTS, LIT_BONUS, MAX_MULT, MAX_HEARTS, COMBO_STEP, HEIGHT_BONUS, PERFECT_BONUS, multiplier } from "../src/game/score.js";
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

const page = (id, keys) => howtoPages(keys).find((p) => p.id === id).items;
const flat = () => howtoPages().flatMap((s) => [s.title, ...s.items]).join("\n");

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

test("six pages in order; pages 1-5 have their scene, page 6 none", () => {
  const pages = howtoPages();
  assert.deepEqual(pages.map((p) => p.id), ["goal", "controls", "score", "items", "danger", "stages"]);
  assert.deepEqual(pages.map((p) => p.title), ["목표", "조작", "점수", "아이템", "위험", "스테이지·칭호"]);
  assert.deepEqual(pages.slice(0, 5).map((p) => p.scene), SCENE_IDS);
  assert.equal(pages[5].scene, null);
  for (const p of pages.slice(0, 5)) assert.ok(p.items.length >= 3 && p.items.length <= 5, `${p.id}: ${p.items.length} lines`);
});

test("page 6 is the stages then the titles, one row each", () => {
  assert.deepEqual(page("stages"), [
    ...STAGES.map((s) => `${s.id}. ${s.name} · ${STAGE_TRAITS[s.id]}`),
    ...RANKS.map((r) => `${r.title} · ${r.min}점 이상`),
  ]);
});

test("the score page: five lines from the constants, the height bonus's multipliers in it", () => {
  assert.deepEqual(page("score"), [
    `선물 1개 ${BASE_POINTS}점 · 한 집에는 선물 하나만 점수`,
    `연속 배송 ${COMBO_STEP}개마다 콤보 배수 +1 (최대 x${MAX_MULT})`,
    "놓치면 콤보 배수 -1, 맞으면 콤보 초기화",
    `불 켜진 집은 x${LIT_BONUS} · 높이 던질수록 ↑x${HEIGHT_BONUS[1]}, 최대 ↑x${HEIGHT_BONUS[2]}`,
    `굴뚝 정중앙에 넣으면 PERFECT! 점수 x${PERFECT_BONUS} (자석으로 끌린 선물 제외)`,
  ]);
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
  const danger = page("danger");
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

test("the items page's numbers come from the constants", () => {
  assert.deepEqual(page("items"), [
    "Shift 키로 사용 · 한 번에 하나만 보관",
    `빨간 코: ${ITEM_DUR.nose}초 동안 모든 집이 불 켜진 집 (x${LIT_BONUS})`,
    `목도리: ${ITEM_DUR.scarf}초 동안 까마귀 한 번 막기`,
    `선물 자석: ${ITEM_DUR.magnet}초 동안 선물이 주문한 집 굴뚝으로`,
    `에너지 드링크: ${ITEM_DUR.drink}초 동안 콤보 +1, 놓쳐도 콤보 유지`,
  ]);
});

test("the controls page: moving, the three gifts, then the other keys (Shift too, also on the title screen)", () => {
  assert.deepEqual(page("controls"), ["↑ 위 · ↓ 아래", "A 곰인형 · S 기차 · D 석탄", "Esc/P 일시정지 · M 음소거 · Shift 아이템 · F 전체화면"]);
  assert.ok(titleKeysText(DEFAULT_KEYS).includes("Shift 아이템"));
  assert.ok(titleKeysText(DEFAULT_KEYS).endsWith(" · H 게임 방법 · C 꾸미기"));
});

test("the items line follows the use key", () => {
  const items = page("items", assignKey(DEFAULT_KEYS, "use", 0, "KeyE"));
  assert.equal(items[0], "E/오른Shift 키로 사용 · 한 번에 하나만 보관");
  const none = page("items", { ...DEFAULT_KEYS, use: [] });
  assert.equal(none[0], "아이템 키 없음 · 키 설정에서 지정");
});

test("the how-to names each gift's key, the orders, coal and PERFECT; no Q or Space", () => {
  const controls = page("controls");
  assert.ok(controls.some((l) => l.includes("A 곰인형")), "A in the controls");
  for (const l of controls) assert.ok(!/Q|Space/.test(l), l);
  const custom = page("controls", assignKey(DEFAULT_KEYS, "bear", 0, "KeyJ"));
  assert.ok(custom.some((l) => l.includes("J 곰인형")), "the controls follow the current keys");
  const lines = howtoPages().flatMap((s) => s.items);
  // the order is told as the bubble's gift (the brief's verbatim copy has no "주문")
  for (const word of ["말풍선", "석탄", "PERFECT"]) assert.ok(lines.some((l) => l.includes(word)), word);
  assert.ok(lines.includes("말풍선의 선물을 그 선물 키로 던지기 (곰인형 · 기차 · 석탄)"));
  assert.ok(lines.includes("석탄은 나쁜 아이 집에! 틀린 선물은 실패"));
  assert.ok(lines.includes("굴뚝 정중앙에 넣으면 PERFECT! 점수 x1.2 (자석으로 끌린 선물 제외)"));
});
