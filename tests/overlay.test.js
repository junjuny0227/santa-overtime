import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { bannerVisible, startsRun, howtoKey, resumesPause, blocksSpace, opensHowto, howtoTurn, opensWardrobe, highlightParts, rankStatusText, boardRows, myRankText, createOverlay, titleKeysText } from "../src/ui/overlay.js";
import { DEFAULT_KEYS, assignKey } from "../src/keymap.js";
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

test("typing in a text field (the room code) never starts or restarts a run or opens the how-to", () => {
  for (const mode of ["title", "result"]) {
    assert.equal(startsRun(key("Enter", { target: inField }), mode), false);
    assert.equal(startsRun(key("Space", { target: inField }), mode), false);
  }
  assert.equal(opensHowto(key("KeyH", { target: inField }), "title"), false);
  assert.equal(howtoKey(key("Enter", { target: inField })), false);
  assert.equal(howtoKey(key("Escape", { target: inField })), false);
});

test("the result's ranking line for each submit outcome", () => {
  assert.equal(rankStatusText({ status: "submitting" }), "등록 중...");
  assert.equal(rankStatusText({ status: "ok", rank: 7, best: 900 }), "등록 완료! 7위");
  assert.equal(rankStatusText({ status: "taken" }), "이미 사용 중인 닉네임이에요");
  assert.equal(rankStatusText({ status: "invalid" }), "닉네임은 한글·영문·숫자 1–10자");
  assert.equal(rankStatusText({ status: "too_fast" }), "잠시 후 다시 시도해 주세요");
  assert.equal(rankStatusText({ status: "error" }), "랭킹 서버에 연결할 수 없어요");
  assert.equal(rankStatusText({ status: "auth" }), "", "no login: no session status");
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
  assert.equal(myRankText({ rank: 21, best: 500 }, 50), null, "shown rows cover my rank: the line is not needed");
  assert.equal(myRankText({ rank: 51, best: 500 }, 50), "내 순위 51위 · 500점");
});

test("the title keys hint each gift's own key and C", () => {
  assert.equal(titleKeysText(DEFAULT_KEYS), "↑ 위 · ↓ 아래 · A 곰인형 · S 기차 · D 석탄 · Shift 아이템 · Esc/P 일시정지 · M 음소거 · F 전체화면 · H 게임 방법 · C 꾸미기");
});

const noop = () => {};
const handlers = (extra = {}) => ({
  onStart: noop, onHowto: noop, onHowtoClose: noop, onRetry: noop, onSaveCard: noop, onCopy: noop, onMute: noop,
  onRanking: noop, onRankingClose: noop, onVersus: noop, onWardrobe: noop, onKeys: noop, onSubmitRanking: noop, ...extra,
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

test("setKeys redraws the title keys line with the current keys", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers());
  ui.showTitle(0);
  const line = () => root.findAll((n) => n.tagName === "P" && n.className === "keys" && n.textContent.includes("곰인형"))[0].textContent;
  assert.equal(line(), titleKeysText(DEFAULT_KEYS));
  ui.setKeys(assignKey(DEFAULT_KEYS, "bear", 0, "KeyJ"));
  assert.ok(line().includes("J 곰인형"));
  assert.equal(line().includes("A 곰인형"), false);
});

test("the pause panel names the current pause keys", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers());
  ui.showPause(true);
  const line = () => root.byClass("pause")[0].byClass("keys")[0].textContent;
  assert.equal(line(), "Esc/P 또는 Enter로 복귀");
  ui.setKeys(assignKey(DEFAULT_KEYS, "pause", 1, "KeyQ"));
  assert.equal(line(), "Esc/Q 또는 Enter로 복귀");
  ui.setKeys({ ...DEFAULT_KEYS, pause: [] });
  assert.equal(line(), "Enter로 복귀");
});

test("the pause panel offers 다시 시작 and 메인 화면으로", () => {
  const root = fakeDom();
  let restarts = 0;
  let quits = 0;
  const ui = createOverlay(root, handlers({ onRestart: () => restarts++, onQuit: () => quits++ }));
  ui.showPause(true);
  const pause = root.byClass("pause")[0];
  const [restart] = buttonsIn(pause, "다시 시작");
  const [quit] = buttonsIn(pause, "메인 화면으로");
  assert.ok(restart && quit);
  restart.click();
  quit.click();
  assert.deepEqual([restarts, quits], [1, 1]);
});

test("the result screen offers 메인 화면으로 after a solo run, not after a versus race", () => {
  const root = fakeDom();
  let home = 0;
  const ui = createOverlay(root, handlers({ onHome: () => home++ }));
  const summary = { cleared: false, delivered: 3, maxStreak: 2, score: 300, best: 300, rank: { title: "견습 산타" } };
  ui.showResult(summary);
  const [btn] = buttonsIn(root.byClass("result")[0], "메인 화면으로");
  assert.ok(btn && !btn.hidden);
  btn.click();
  assert.equal(home, 1);
  ui.showResult(summary, "", true);
  assert.equal(btn.hidden, true);
});

test("while paused, Enter always resumes (no pause key can trap the run); a focused button keeps its Enter", () => {
  assert.equal(resumesPause(key("Enter")), true);
  assert.equal(resumesPause(key("NumpadEnter")), true);
  assert.equal(resumesPause(key("Enter", { target: onButton })), false);
  assert.equal(resumesPause(key("Enter", { repeat: true })), false);
  assert.equal(resumesPause(key("Enter", { ctrlKey: true })), false);
  assert.equal(resumesPause(key("Space")), false);
  assert.equal(resumesPause(key("Escape")), false, "the pause keys resume through the game input");
});

test("Space on a focused overlay button is blocked, except in the 키 설정 panel (it takes every key itself)", () => {
  const target = (inPanel) => ({ closest: (sel) => (sel === "button" || (sel === ".keyset" && inPanel) ? {} : null) });
  assert.equal(blocksSpace(key("Space", { target: target(false) })), true);
  assert.equal(blocksSpace(key("Space", { target: target(true) })), false);
  assert.equal(blocksSpace(key("Enter", { target: target(false) })), false);
  assert.equal(blocksSpace(key("Space", { target: { closest: () => null } })), false);
});

test("the title's 키 설정 button calls onKeys", () => {
  const root = fakeDom();
  let opened = 0;
  createOverlay(root, handlers({ onKeys: () => opened++ })).showTitle(0);
  const [btn] = buttonsIn(root, "키 설정");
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

test("there is no login screen and the title has no player line or 로그아웃", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers());
  assert.equal(typeof ui.showLogin, "undefined");
  assert.equal(typeof ui.setRankLine, "undefined");
  ui.showTitle(500);
  assert.ok(root.byClass("title")[0].shown);
  assert.equal(root.byClass("login").length, 0);
  assert.equal(root.byClass("player").length, 0);
  assert.equal(buttonsIn(root, "로그아웃").length, 0);
  assert.equal(buttonsIn(root, "DataGSM으로 로그인").length, 0);
  assert.ok(!root.textContent.includes("로그인"), root.textContent);
  assert.ok(!root.textContent.includes("DataGSM"));
});

const SUMMARY = { cleared: true, delivered: 3, maxStreak: 2, score: 900, best: 900, rank: "인턴 요정", isNewBest: true };
const nickField = (root) => root.byClass("result")[0].findAll((n) => n.tagName === "INPUT")[0];

test("a solo result offers a nickname field and 랭킹 등록, prefilled with the saved nickname", () => {
  const root = fakeDom();
  const sent = [];
  const ui = createOverlay(root, handlers({ ranking: true, onSubmitRanking: (v) => sent.push(v) }));
  ui.showResult(SUMMARY, "산타");
  const input = nickField(root);
  assert.ok(input.shown);
  assert.equal(input.value, "산타");
  assert.equal(input.maxLength, 10);
  assert.equal(input.placeholder, "닉네임");
  assert.equal(input.getAttribute("aria-label"), "닉네임");
  const [btn] = buttonsIn(root, "랭킹 등록");
  assert.ok(btn.shown);
  assert.equal(btn.disabled, false);
  input.value = "루돌프";
  btn.click();
  assert.deepEqual(sent, ["루돌프"]);
  ui.showResult(SUMMARY);
  assert.equal(input.value, "", "no saved nickname: empty");
});

test("Enter in the nickname field registers (not mid-IME, not on repeat, not while locked)", () => {
  const root = fakeDom();
  const sent = [];
  const ui = createOverlay(root, handlers({ ranking: true, onSubmitRanking: (v) => sent.push(v) }));
  ui.showResult(SUMMARY, "산타");
  const input = nickField(root);
  input.dispatch("keydown", { key: "Enter", isComposing: true, repeat: false });
  input.dispatch("keydown", { key: "Enter", isComposing: false, repeat: true });
  input.dispatch("keydown", { key: "a", isComposing: false, repeat: false });
  assert.deepEqual(sent, []);
  input.dispatch("keydown", { key: "Enter", isComposing: false, repeat: false });
  assert.deepEqual(sent, ["산타"]);
  ui.setRankEntry({ status: "submitting" }, true);
  input.dispatch("keydown", { key: "Enter", isComposing: false, repeat: false });
  assert.deepEqual(sent, ["산타"], "locked: no second submit");
});

test("the status line and the lock follow the submit; a new result starts fresh", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers({ ranking: true }));
  ui.showResult(SUMMARY, "산타");
  const [line] = root.byClass("rank-status");
  const [btn] = buttonsIn(root, "랭킹 등록");
  assert.equal(line.textContent, "");
  ui.setRankEntry({ status: "submitting" }, true);
  assert.equal(line.textContent, "등록 중...");
  assert.equal(btn.disabled, true);
  ui.setRankEntry({ status: "taken" }, false);
  assert.equal(line.textContent, "이미 사용 중인 닉네임이에요");
  assert.equal(btn.disabled, false);
  ui.setRankEntry({ status: "invalid" }, false);
  assert.equal(line.textContent, "닉네임은 한글·영문·숫자 1–10자");
  ui.setRankEntry({ status: "ok", rank: 4, best: 900 }, true);
  assert.equal(line.textContent, "등록 완료! 4위");
  assert.equal(btn.disabled, true);
  ui.showResult(SUMMARY, "산타");
  assert.equal(line.textContent, "");
  assert.equal(btn.disabled, false);
});

test("a versus result has no nickname entry; so does a build without the ranking", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers({ ranking: true }));
  ui.showResult(SUMMARY, "산타", true);
  assert.equal(nickField(root).shown, false);
  assert.equal(buttonsIn(root, "랭킹 등록")[0].shown, false);
  ui.showResult(SUMMARY, "산타", false);
  assert.ok(nickField(root).shown);
  const off = fakeDom();
  createOverlay(off, handlers({ ranking: false })).showResult(SUMMARY, "산타");
  assert.equal(nickField(off).shown, false);
});

test("the board shows nicknames as text and marks mine", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers({ ranking: true }));
  ui.showRanking();
  ui.setBoard({ status: "ok", rows: [{ nickname: "<b>a</b>", score: 5 }, { nickname: "Santa", score: 3 }] }, "santa", null);
  const items = root.findAll((n) => n.tagName === "LI");
  assert.equal(items.length, 2);
  assert.equal(items[0].byClass("name")[0].textContent, "<b>a</b>");
  assert.equal(items[0].innerHTML, "");
  assert.ok(items[1].classList.contains("me"));
});

test("backToResult shows the result as it was left (nickname and status line kept)", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers({ ranking: true }));
  ui.showResult(SUMMARY, "산타");
  nickField(root).value = "루돌프";
  ui.setRankEntry({ status: "ok", rank: 2, best: 900 }, true);
  ui.showRanking();
  assert.equal(root.byClass("result")[0].shown, false);
  ui.backToResult();
  assert.ok(root.byClass("result")[0].shown);
  assert.equal(root.byClass("ranking")[0].shown, false);
  assert.equal(nickField(root).value, "루돌프");
  assert.equal(root.byClass("rank-status")[0].textContent, "등록 완료! 2위");
});

// the paged how-to: one page at a time, ◀ 이전 / 다음 ▶ and N / 6 under it
const howtoOf = (root) => {
  const panel = root.byClass("howto")[0];
  const btn = (label) => panel.findAll((n) => n.tagName === "BUTTON" && n.textContent === label)[0];
  return {
    panel,
    count: () => panel.byClass("howto-count")[0].textContent,
    title: () => panel.byClass("howto-title")[0].textContent,
    prev: () => btn("◀ 이전"),
    next: () => panel.byClass("howto-next")[0],
    canvas: () => panel.findAll((n) => n.tagName === "CANVAS")[0],
    rows: () => panel.findAll((n) => n.tagName === "TR").map((tr) => tr.children.map((td) => td.textContent)),
  };
};

test("the how-to opens on page 1 of 6 with 이전 off, and 다음/이전 turn the pages", () => {
  const root = fakeDom();
  const pages = [];
  const ui = createOverlay(root, handlers({ onHowtoPage: (scene) => pages.push(scene) }));
  ui.showHowto(false);
  const h = howtoOf(root);
  assert.ok(h.panel.shown);
  assert.equal(h.count(), "1 / 6");
  assert.equal(h.title(), "목표");
  assert.equal(h.prev().disabled, true);
  assert.equal(h.next().textContent, "다음 ▶");
  assert.deepEqual(pages, ["goal"]);
  h.next().click();
  assert.equal(h.count(), "2 / 6");
  assert.equal(h.title(), "조작");
  assert.equal(h.prev().disabled, false);
  h.prev().click();
  assert.equal(h.count(), "1 / 6");
  assert.deepEqual(pages, ["goal", "controls", "goal"]);
});

test("onHowtoPage says whether the page was turned (a sound) or the how-to just opened", () => {
  const root = fakeDom();
  const calls = [];
  const ui = createOverlay(root, handlers({ onHowtoPage: (scene, turned) => calls.push([scene, turned]) }));
  ui.showHowto(false);
  ui.turnHowto(1);
  ui.turnHowto(-1);
  ui.turnHowto(-1); // already on page 1: nothing
  assert.deepEqual(calls, [["goal", false], ["controls", true], ["goal", true]]);
});

test("every page reports its scene; page 6 has none, shows the table and its button closes", () => {
  const root = fakeDom();
  const pages = [];
  let closed = 0;
  const ui = createOverlay(root, handlers({ onHowtoPage: (scene) => pages.push(scene), onHowtoClose: () => closed++ }));
  ui.showHowto(false);
  const h = howtoOf(root);
  assert.equal(h.canvas().width, 320);
  assert.equal(h.canvas().height, 180);
  for (let i = 0; i < 5; i++) {
    assert.ok(h.canvas().shown, `page ${i + 1}`);
    h.next().click();
  }
  assert.deepEqual(pages, ["goal", "controls", "score", "items", "danger", null]);
  assert.equal(h.count(), "6 / 6");
  assert.equal(h.title(), "스테이지·칭호");
  assert.equal(h.canvas().shown, false);
  assert.deepEqual(h.rows()[0], ["1. 저녁 마을", "까마귀가 한 마리씩"]);
  assert.deepEqual(h.rows().at(-1), ["산타 본부장", "85000점 이상"]);
  assert.equal(h.next().textContent, "닫기");
  assert.equal(closed, 0);
  h.next().click();
  assert.equal(closed, 1);
});

test("on the first visit the last page's button is 출근하기", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers());
  ui.showHowto(true);
  const h = howtoOf(root);
  for (let i = 0; i < 5; i++) ui.turnHowto(1);
  assert.equal(h.next().textContent, "출근하기");
});

test("turnHowto stops at both ends; howtoForward is the right-hand button (next, then close)", () => {
  const root = fakeDom();
  let closed = 0;
  const ui = createOverlay(root, handlers({ onHowtoClose: () => closed++ }));
  ui.showHowto(false);
  const h = howtoOf(root);
  assert.equal(ui.turnHowto(-1), false);
  assert.equal(h.count(), "1 / 6");
  assert.equal(ui.turnHowto(1), true);
  assert.equal(h.count(), "2 / 6");
  for (let i = 0; i < 4; i++) ui.howtoForward();
  assert.equal(h.count(), "6 / 6");
  assert.equal(ui.turnHowto(1), false);
  assert.equal(closed, 0);
  ui.howtoForward();
  assert.equal(closed, 1);
});

test("the how-to reopens on page 1", () => {
  const root = fakeDom();
  const pages = [];
  const ui = createOverlay(root, handlers({ onHowtoPage: (scene) => pages.push(scene) }));
  ui.showHowto(false);
  ui.turnHowto(1);
  ui.turnHowto(1);
  ui.showTitle(0);
  ui.showHowto(false);
  assert.equal(howtoOf(root).count(), "1 / 6");
  assert.equal(pages.at(-1), "goal");
});

test("the how-to follows the current keys", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers());
  ui.setKeys(assignKey(DEFAULT_KEYS, "bear", 0, "KeyJ"));
  ui.showHowto(false);
  ui.turnHowto(1);
  assert.ok(howtoOf(root).panel.textContent.includes("J 곰인형"));
});

test("←/→ turn the how-to's pages; repeats, modifiers and text fields do not", () => {
  assert.equal(howtoTurn(key("ArrowLeft")), -1);
  assert.equal(howtoTurn(key("ArrowRight")), 1);
  assert.equal(howtoTurn(key("ArrowRight", { repeat: true })), 0);
  assert.equal(howtoTurn(key("ArrowRight", { metaKey: true })), 0);
  assert.equal(howtoTurn(key("ArrowLeft", { target: inField })), 0);
  assert.equal(howtoTurn(key("ArrowUp")), 0);
  assert.equal(howtoTurn(key("Enter")), 0);
});
