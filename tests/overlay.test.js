import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { bannerVisible, startsRun, howtoKey, resumesPause, blocksSpace, opensHowto, opensWardrobe, highlightParts, rankStatusText, boardRows, myRankText, createOverlay, titleKeysText } from "../src/ui/overlay.js";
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
  assert.equal(rankStatusText({ status: "submitting" }), "기록 올리는 중...");
  assert.equal(rankStatusText({ status: "ok", rank: 7, best: 900 }), "랭킹 7위 · 최고 900점");
  assert.equal(rankStatusText({ status: "auth" }), "로그인이 만료됐어요. 다시 로그인하면 이 기록을 올려요");
  assert.equal(rankStatusText({ status: "invalid" }), "기록을 올릴 수 없어요");
  assert.equal(rankStatusText({ status: "too_fast" }), "잠시 후 다시 시도해 주세요");
  assert.equal(rankStatusText({ status: "error" }), "랭킹 서버에 연결할 수 없어요");
  assert.equal(rankStatusText({ status: "dev" }), "개발 모드: 기록은 저장되지 않아요");
  assert.equal(rankStatusText(null), "");
});

test("board rows: rank, display name, title from rank.js, score, and my row marked by my display name", () => {
  const rows = boardRows([{ display_name: "2학년 홍길동", score: 120000 }, { display_name: "선생님 김철수", score: 30000 }, { display_name: "x", score: 0 }], "2학년 홍길동");
  assert.deepEqual(rows, [
    { no: 1, name: "2학년 홍길동", title: "산타 본부장", score: 120000, me: true },
    { no: 2, name: "선생님 김철수", title: "정규직 루돌프", score: 30000, me: false },
    { no: 3, name: "x", title: "인턴 요정", score: 0, me: false },
  ]);
  assert.equal(boardRows([{ display_name: "a", score: 1 }], "").at(0).me, false);
});

test("my rank line shows only after a submit that lands outside the TOP 20", () => {
  assert.equal(myRankText(null), null);
  assert.equal(myRankText({ rank: 20, best: 500 }), null);
  assert.equal(myRankText({ rank: 21, best: 500 }), "내 순위 21위 · 500점");
});

test("the title keys hint each gift's own key and C", () => {
  assert.equal(titleKeysText(DEFAULT_KEYS), "↑ 위 · ↓ 아래 · A 곰인형 · S 기차 · D 석탄 · Shift 아이템 · Esc/P 일시정지 · M 음소거 · F 전체화면 · H 게임 방법 · C 꾸미기");
});

const noop = () => {};
const handlers = (extra = {}) => ({
  onStart: noop, onHowto: noop, onHowtoClose: noop, onRetry: noop, onSaveCard: noop, onCopy: noop, onMute: noop,
  onRanking: noop, onRankingClose: noop, onVersus: noop, onWardrobe: noop, onKeys: noop, onLogin: noop, onLogout: noop, ...extra,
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
  ui.showResult(summary, true);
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
  ui.showResult(summary, false, ["첫 배달", "야근 끝"]);
  const [list] = root.byClass("result-ach");
  assert.ok(list.shown);
  assert.ok(list.textContent.includes("첫 배달") && list.textContent.includes("야근 끝"), list.textContent);
  ui.showResult(summary, false);
  assert.equal(list.shown, false);
});

test("login screen shows the button and the not_allowed message", () => {
  const root = fakeDom();
  let logins = 0;
  const ui = createOverlay(root, handlers({ onLogin: () => logins++ }));
  ui.showLogin({});
  const [screen] = root.byClass("login");
  assert.ok(screen.shown);
  const [btn] = buttonsIn(root, "DataGSM으로 로그인");
  assert.ok(btn.shown);
  const [msg] = root.byClass("login-error");
  assert.equal(msg.shown, false);
  btn.click();
  assert.equal(logins, 1);
  ui.showLogin({ error: "not_allowed" });
  assert.ok(msg.shown);
  assert.equal(msg.textContent, "GSM 학생·선생님 계정만 들어올 수 있어요");
  ui.showLogin({ error: "failed" });
  assert.equal(msg.textContent, "로그인에 실패했어요. 다시 시도해 주세요");
  ui.showLogin({ busy: true });
  assert.equal(btn.disabled, true);
  assert.equal(msg.shown, false);
  btn.click();
  assert.equal(logins, 1, "busy: no second redirect");
  // the title and its start button are not reachable from the login screen
  assert.equal(root.byClass("title")[0].shown, false);
});

test("the title shows the player's name and a logout button", () => {
  const root = fakeDom();
  let out = 0;
  const ui = createOverlay(root, handlers({ onLogout: () => out++ }));
  ui.showTitle(500, { name: "2학년 <b>홍길동</b>" });
  const [who] = root.byClass("player-name");
  assert.ok(who.shown);
  assert.equal(who.textContent, "2학년 <b>홍길동</b>", "player text goes in as text");
  assert.equal(who.innerHTML, "");
  const [logout] = buttonsIn(root, "로그아웃");
  assert.ok(logout.shown);
  logout.click();
  assert.equal(out, 1);
  assert.equal(root.byClass("login")[0].shown, false);
});

test("the result screen has no nickname entry; the ranking line and the login button follow the submit", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers());
  const summary = { cleared: true, delivered: 3, maxStreak: 2, score: 900, best: 900, rank: "인턴 요정", isNewBest: true };
  ui.showResult(summary, false, []);
  assert.equal(root.findAll((n) => n.tagName === "INPUT").length, 0);
  assert.equal(buttonsIn(root, "랭킹 등록").length, 0);
  const [line] = root.byClass("rank-status");
  const [relogin] = buttonsIn(root, "다시 로그인");
  assert.equal(relogin.shown, false);
  assert.equal(line.shown, false, "no empty line before the submit");
  ui.setRankLine({ status: "dev" });
  assert.ok(line.shown);
  ui.setRankLine({ status: "ok", rank: 4, best: 900 });
  assert.equal(line.textContent, "랭킹 4위 · 최고 900점");
  ui.setRankLine({ status: "auth" });
  assert.ok(relogin.shown);
  ui.showResult(summary, false, []);
  assert.equal(line.textContent, "");
  assert.equal(relogin.shown, false);
});

test("after a logout the login screen tells a shared PC to log out of DataGSM too; a first visit does not", () => {
  const root = fakeDom();
  const ui = createOverlay(root, handlers());
  ui.showLogin({});
  const [hint] = root.byClass("login-sso");
  assert.equal(hint.shown, false, "first visit: no hint");
  ui.showLogin({ loggedOut: true });
  assert.ok(hint.shown);
  assert.ok(hint.textContent.includes("공용 PC라면 DataGSM에서도 로그아웃하거나 브라우저를 모두 닫아 주세요"), hint.textContent);
  const [link] = hint.findAll((n) => n.tagName === "A");
  assert.equal(link.getAttribute("href"), "https://datagsm.kr");
  assert.equal(link.getAttribute("target"), "_blank");
  assert.equal(link.getAttribute("rel"), "noopener noreferrer");
  ui.showLogin({ busy: true, loggedOut: true });
  assert.ok(hint.shown);
});
