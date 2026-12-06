import { test } from "node:test";
import assert from "node:assert/strict";
import { bannerVisible, startsRun, howtoKey, opensHowto, highlightParts, rankStatusText, boardRows, myRankText, TITLE_KEYS } from "../src/ui/overlay.js";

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

test("the title keys hint Q", () => {
  assert.ok(TITLE_KEYS.includes("Q 선물 바꾸기"));
  assert.equal(TITLE_KEYS, "↑↓ / W S 이동 · Space 선물 투하 · Q 선물 바꾸기 · Shift 아이템 · P/Esc 일시정지 · M 음소거 · F 전체화면 · H 게임 방법");
});
