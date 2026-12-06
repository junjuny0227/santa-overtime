import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { bannerVisible, startsRun, howtoKey, opensHowto, opensWardrobe, highlightParts, rankStatusText, boardRows, myRankText, createOverlay, TITLE_KEYS } from "../src/ui/overlay.js";
import { fakeDom } from "./fake-dom.js";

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

test("how-to multipliers: plain ones gold, the height bonus's arrowed ones ice blue like the in-game label", () => {
  assert.deepEqual(highlightParts("불 켜진 집은 x1.5 보너스"), [["불 켜진 집은 ", null], ["x1.5", "gold"], [" 보너스", null]]);
  assert.deepEqual(highlightParts("보너스 (↑x1.2, 최대 ↑x1.5)"), [["보너스 (", null], ["↑x1.2", "ice"], [", 최대 ", null], ["↑x1.5", "ice"], [")", null]]);
});

const inField = { closest: (sel) => (sel.includes("input") ? {} : null) };

test("typing in the nickname input never starts or restarts a run or opens the how-to", () => {
  for (const mode of ["title", "result"]) {
    assert.equal(startsRun(key("Enter", { target: inField }), mode), false);
    assert.equal(startsRun(key("Space", { target: inField }), mode), false);
  }
  assert.equal(opensHowto(key("KeyH", { target: inField }), "title"), false);
  assert.equal(howtoKey(key("Enter", { target: inField })), false);
  assert.equal(howtoKey(key("Escape", { target: inField })), false);
});

test("the ranking status line for each submit outcome", () => {
  assert.equal(rankStatusText({ status: "submitting" }), "등록 중...");
  assert.equal(rankStatusText({ status: "ok", rank: 7, best: 900 }), "등록 완료! 7위");
  assert.equal(rankStatusText({ status: "taken" }), "이미 사용 중인 닉네임이에요");
  assert.equal(rankStatusText({ status: "invalid" }), "닉네임은 한글·영문·숫자 1–10자");
  assert.equal(rankStatusText({ status: "too_fast" }), "잠시 후 다시 시도해 주세요");
  assert.equal(rankStatusText({ status: "error" }), "랭킹 서버에 연결할 수 없어요");
  assert.equal(rankStatusText(null), "");
});

test("board rows: rank, nickname, title from rank.js, score, and my row marked case-insensitively", () => {
  const rows = boardRows([{ nickname: "Santa", score: 120000 }, { nickname: "루돌프", score: 30000 }, { nickname: "x", score: 0 }], "santa");
  assert.deepEqual(rows, [
    { no: 1, nickname: "Santa", title: "산타 본부장", score: 120000, me: true },
    { no: 2, nickname: "루돌프", title: "정규직 루돌프", score: 30000, me: false },
    { no: 3, nickname: "x", title: "인턴 요정", score: 0, me: false },
  ]);
  assert.equal(boardRows([{ nickname: "a", score: 1 }], "").at(0).me, false);
});

test("my rank line shows only after a submit that lands outside the TOP 20", () => {
  assert.equal(myRankText(null), null);
  assert.equal(myRankText({ rank: 20, best: 500 }), null);
  assert.equal(myRankText({ rank: 21, best: 500 }), "내 순위 21위 · 500점");
});

test("the title keys hint Q and C", () => {
  assert.ok(TITLE_KEYS.includes("Q 선물 바꾸기"));
  assert.ok(TITLE_KEYS.includes("C 꾸미기"));
  assert.equal(TITLE_KEYS, "↑↓ / W S 이동 · Space 선물 투하 · Q 선물 바꾸기 · Shift 아이템 · P/Esc 일시정지 · M 음소거 · F 전체화면 · H 게임 방법 · C 꾸미기");
});

const noop = () => {};
const handlers = (extra = {}) => ({
  onStart: noop, onHowto: noop, onHowtoClose: noop, onRetry: noop, onSaveCard: noop, onCopy: noop, onMute: noop,
  onRanking: noop, onRankingClose: noop, onSubmitRanking: noop, onVersus: noop, onWardrobe: noop, ...extra,
});
const buttonsIn = (root, label) => root.findAll((n) => n.tagName === "BUTTON" && n.textContent === label);

test("C opens the wardrobe from the title", () => {
  assert.equal(opensWardrobe(key("KeyC"), "title"), true);
  for (const mode of ["countdown", "play", "result"]) assert.equal(opensWardrobe(key("KeyC"), mode), false, mode);
  assert.equal(opensWardrobe(key("KeyC", { repeat: true }), "title"), false);
  assert.equal(opensWardrobe(key("KeyC", { metaKey: true }), "title"), false, "Cmd+C copies");
  assert.equal(opensWardrobe(key("KeyC", { ctrlKey: true }), "title"), false);
  assert.equal(opensWardrobe(key("KeyC", { target: inField }), "title"), false);
  assert.equal(opensWardrobe(key("KeyH"), "title"), false);
  // and the title's button does the same
  const root = fakeDom();
  let opened = 0;
  createOverlay(root, handlers({ onWardrobe: () => opened++ })).showTitle(0);
  const [btn] = buttonsIn(root, "꾸미기·업적");
  assert.ok(btn.shown);
  btn.click();
  assert.equal(opened, 1);
});

test("toast shows and hides after 2 s", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const root = fakeDom();
  const ui = createOverlay(root, handlers());
  ui.showTitle(0);
  const [toast] = root.byClass("toast");
  assert.equal(toast.shown, false);
  ui.toast("업적 달성! 첫 배달");
  assert.ok(toast.shown);
  assert.equal(toast.textContent, "업적 달성! 첫 배달");
  t.mock.timers.tick(1500);
  ui.toast("업적 달성! 정중앙!");
  assert.equal(toast.textContent, "업적 달성! 정중앙!");
  t.mock.timers.tick(1999);
  assert.ok(toast.shown, "a new toast starts its own 2 s");
  t.mock.timers.tick(1);
  assert.equal(toast.shown, false);
  // hideAll (a new screen) leaves a toast alone: it floats over every screen
  ui.toast("업적 달성! 야근 끝");
  ui.hideAll();
  assert.ok(toast.shown);
});

test("the result screen lists this run's achievements", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers());
  const summary = { cleared: true, delivered: 3, maxStreak: 2, score: 900, best: 900, rank: "인턴 요정", isNewBest: true };
  ui.showResult(summary, "", false, ["첫 배달", "야근 끝"]);
  const [list] = root.byClass("result-ach");
  assert.ok(list.shown);
  assert.ok(list.textContent.includes("첫 배달") && list.textContent.includes("야근 끝"), list.textContent);
  ui.showResult(summary, "", false);
  assert.equal(list.shown, false);
});
