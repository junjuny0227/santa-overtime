import { howtoSections } from "./howto.js";
import { isTextEntry } from "../input.js";
import { rankFor } from "../game/rank.js";
import { DEFAULT_KEYS, keysText } from "../keymap.js";

/** The keys line under the title, from the current action→keys map. */
export function titleKeysText(keys) {
  const k = (action) => keysText(keys, action);
  return `${k("up")} 위 · ${k("down")} 아래 · ${k("bear")} 곰인형 · ${k("train")} 기차 · ${k("coal")} 석탄 · ${k("use")} 아이템 · ${k("pause")} 일시정지 · ${k("mute")} 음소거 · F 전체화면 · H 게임 방법 · C 꾸미기`;
}

/** The pause panel's line: how to get back, with the current pause keys. Enter always resumes too (resumesPause). */
export function pauseKeysText(keys) {
  return keys.pause.length ? `${keysText(keys, "pause")} 또는 Enter로 복귀` : "Enter로 복귀";
}

/**
 * Does this keydown resume a paused run? Enter always does, so clearing every pause key can never trap a run that
 * autoPause stopped (Enter can't be bound). The pause keys resume through the game input. A focused button handles
 * its own Enter.
 */
export function resumesPause(e) {
  if (e.repeat || e.ctrlKey || e.metaKey || isTextEntry(e.target)) return false;
  return (e.code === "Enter" || e.code === "NumpadEnter") && !e.target?.closest?.("button");
}

/**
 * Space can be set as a game key; it must never activate a focused overlay button (the click would fire alongside
 * the recorded game key). The 키 설정 panel is the exception: it takes every keydown before the game input sees it.
 */
export function blocksSpace(e) {
  return e.code === "Space" && Boolean(e.target?.closest?.("button")) && !e.target.closest(".keyset");
}

/** How-to sections per column, balanced by rendered line count (rows of a 2-column grid would pair tall with short). */
export const HOWTO_COLUMNS = [
  ["goal", "score", "danger"],
  ["controls", "items", "stages", "ranks"],
];

const BANNER_SECONDS = 1.5;

/** The stage banner shows during the first part of the countdown, never while paused. */
export function bannerVisible(g) {
  return g.mode === "countdown" && g.timer < BANNER_SECONDS && !g.paused;
}

/**
 * Does this keydown start a run? On the title, Space or Enter. On the result screen only Enter: Space can be set
 * as a game key and would restart by accident, and a focused result button handles its own Enter. Never in versus:
 * the host's 시작 starts a race, and 다시 대결 / 나가기 are buttons.
 */
export function startsRun(e, mode, versus = false) {
  if (versus || e.repeat || e.ctrlKey || e.metaKey || isTextEntry(e.target)) return false;
  if (mode === "title") return e.code === "Space" || (e.code === "Enter" && !e.target?.closest?.("button"));
  if (mode === "result") return e.code === "Enter" && !e.target?.closest?.("button");
  return false;
}

/**
 * Does this keydown close (or continue from) the how-to screen? Space never does: it can be set as a game key.
 * A focused button handles its own Enter (the close button, or the mute button); Esc always closes.
 */
export function howtoKey(e) {
  if (e.repeat || e.ctrlKey || e.metaKey || isTextEntry(e.target)) return false;
  return e.code === "Escape" || (e.code === "Enter" && !e.target?.closest?.("button"));
}

/** A how-to line as [text, class] parts: multipliers such as x1.5 in gold, the height bonus's ↑x1.5 in ice blue. */
export function highlightParts(line) {
  return line
    .split(/(↑?x[\d.]+)/)
    .filter((part) => part !== "")
    .map((part) => [part, /^↑?x[\d.]+$/.test(part) ? (part[0] === "↑" ? "ice" : "gold") : null]);
}

/** P/Esc pause a solo run. A versus run has no pause: the race goes on. */
export function pauseAllowed(mode, versus) {
  return !versus && mode !== "title" && mode !== "result";
}

/** A versus race can be left with Esc/P only while the opponent's connection is lost. */
export function versusExitAllowed(mode, versus, lost) {
  return Boolean(versus && lost) && (mode === "countdown" || mode === "play" || mode === "transition" || mode === "finale");
}

/** Esc leaves the versus panel, from its text fields too (Esc types nothing), but not while an IME is composing. */
export function leavesVersus(e) {
  return e.code === "Escape" && !e.repeat && !e.isComposing && !e.ctrlKey && !e.metaKey;
}

const NAMEPLATE_AFTER_GO = 2;

/** The opponent's nameplate: through the first countdown and a little into the race. */
export function nameplateVisible(g) {
  if (g.stageIndex !== 0) return false;
  return g.mode === "countdown" || (g.mode === "play" && g.timer < NAMEPLATE_AFTER_GO);
}

/** H on the title opens the how-to screen. */
export function opensHowto(e, mode) {
  return mode === "title" && !e.repeat && !e.ctrlKey && !e.metaKey && !isTextEntry(e.target) && e.code === "KeyH";
}

/** C on the title opens the 꾸미기·업적 panel. */
export function opensWardrobe(e, mode) {
  return mode === "title" && !e.repeat && !e.ctrlKey && !e.metaKey && !isTextEntry(e.target) && e.code === "KeyC";
}

const TOAST_MS = 2000;

const STATUS_TEXT = {
  submitting: "기록 올리는 중...",
  auth: "로그인이 만료됐어요. 다시 로그인하면 이 기록을 올려요",
  invalid: "기록을 올릴 수 없어요",
  too_fast: "잠시 후 다시 시도해 주세요",
  error: "랭킹 서버에 연결할 수 없어요",
  dev: "개발 모드: 기록은 저장되지 않아요",
};

const LOGIN_ERRORS = {
  not_allowed: "GSM 학생·선생님 계정만 들어올 수 있어요",
  failed: "로그인에 실패했어요. 다시 시도해 주세요",
};

/** The result screen's ranking line, for the automatic submit's state (`{ status, rank?, best? }`). */
export function rankStatusText(r) {
  if (!r) return "";
  return r.status === "ok" ? `랭킹 ${r.rank}위 · 최고 ${r.best}점` : STATUS_TEXT[r.status] ?? "";
}

/** TOP 20 rows for the board, with the title for each score and the player's own row (by display name) marked. */
export function boardRows(rows, myName) {
  return rows.map((r, i) => ({
    no: i + 1,
    name: r.display_name,
    title: rankFor(r.score),
    score: r.score,
    me: myName !== "" && r.display_name === myName,
  }));
}

/** "내 순위" under the board, from the last submit this page load, only when it is outside the TOP 20. */
export function myRankText(mine) {
  return mine && mine.rank > 20 ? `내 순위 ${mine.rank}위 · ${mine.best}점` : null;
}

// a pixel speaker, with sound waves or with a cross
const SPEAKER = "M1 3h2v3H1zM3 2h1v5H3zM4 1h1v7H4z";
const svg = (extra) =>
  `<svg viewBox="0 0 10 9" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="${SPEAKER}${extra}"/></svg>`;
const SPEAKER_ON = svg("M6 3h1v3H6zM8 1h1v7H8z");
// full screen: four corners pointing out; out of full screen: pointing in
const corners = (d) => `<svg viewBox="0 0 10 9" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
const FULL_ON = corners("M1 1h3v1H2v2H1zM6 1h3v3H8V2H6zM1 5h1v2h2v1H1zM8 5h1v3H6V7h2z");
const FULL_OFF = corners("M3 1h1v3H1V3h2zM6 1h1v2h2v1H6zM1 5h3v3H3V6H1zM6 5h3v1H7v2H6z");
const SPEAKER_OFF = svg("M6 3h1v1H6zM8 3h1v1H8zM7 4h1v1H7zM6 5h1v1H6zM8 5h1v1H8z");

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, onClick, className = "") {
  const b = el("button", `btn ${className}`.trim(), label);
  b.type = "button";
  b.addEventListener("click", () => {
    b.blur();
    onClick(b);
  });
  return b;
}

/**
 * Korean HTML overlay: title, stage banner, pause and result screens.
 * `root` is the overlay div laid over the canvas.
 */
export function createOverlay(root, handlers) {
  const { onStart, onHowto, onHowtoClose, onRetry, onSaveCard, onCopy, onMute, onFullscreen } = handlers;
  const { ranking: rankingOn, onRanking, onRankingClose, onLogin, onLogout } = handlers;
  const { versus: versusOn, onVersus, onWardrobe, onKeys, onRestart, onQuit, onHome } = handlers;

  // login: the only way in (except ?dev on localhost)
  const login = el("section", "screen panel login");
  const loginBtn = button("DataGSM으로 로그인", () => onLogin(), "primary");
  const loginError = el("p", "login-error");
  // after a logout: the DataGSM sign-in outlives ours, so on a shared PC the next login could be the last student's
  const ssoHint = el("p", "login-sso", "공용 PC라면 DataGSM에서도 로그아웃하거나 브라우저를 모두 닫아 주세요");
  const ssoLink = el("a", "", "datagsm.kr");
  ssoLink.setAttribute("href", "https://datagsm.kr");
  ssoLink.setAttribute("target", "_blank");
  ssoLink.setAttribute("rel", "noopener noreferrer");
  ssoHint.append(el("br"), ssoLink);
  login.append(
    el("h1", "", "산타의 야근"),
    el("p", "lead", "크리스마스 이브, 오늘도 야근이다. 굴뚝에 선물을 배송하라!"),
    el("p", "sub", "GSM 학생·선생님 계정으로 로그인해 주세요"),
    loginBtn,
    loginError,
    ssoHint,
  );

  // title
  const title = el("section", "screen panel title");
  const startBtn = button("출근하기", onStart, "primary");
  const titleButtons = el("div", "buttons");
  const howtoBtn = button("게임 방법", onHowto);
  titleButtons.append(startBtn, howtoBtn);
  const rankingBtn = button("랭킹", () => onRanking());
  rankingBtn.hidden = !rankingOn;
  titleButtons.append(rankingBtn);
  const versusBtn = button("친구와 대결", () => onVersus());
  versusBtn.hidden = !versusOn;
  titleButtons.append(versusBtn);
  const wardrobeBtn = button("꾸미기·업적", () => onWardrobe());
  titleButtons.append(wardrobeBtn);
  const keysBtn = button("키 설정", () => onKeys());
  titleButtons.append(keysBtn);
  const bestLine = el("p", "best");
  const titleKeys = el("p", "keys");
  // who is playing (player text: textContent only) and 로그아웃
  const playerLine = el("p", "player");
  const playerName = el("span", "player-name");
  const logoutBtn = button("로그아웃", () => onLogout(), "small");
  playerLine.append(playerName, logoutBtn);
  title.append(
    playerLine,
    el("h1", "", "산타의 야근"),
    el("p", "lead", "크리스마스 이브, 오늘도 야근이다. 굴뚝에 선물을 배송하라!"),
    titleButtons,
    titleKeys,
    bestLine,
  );

  // how-to-play: text comes from the game's own constants (see howto.js)
  const howto = el("section", "screen panel howto");
  const howtoBody = el("div", "howto-body");
  const columns = HOWTO_COLUMNS.map(() => el("div", "howto-col"));
  howtoBody.append(...columns);
  // pause
  const pause = el("section", "screen panel pause");
  const pauseKeys = el("p", "keys");
  // leaving mid-run drops it: no score, no coal (achievements already earned stay)
  const pauseButtons = el("div", "buttons");
  pauseButtons.append(button("다시 시작", () => onRestart?.()), button("메인 화면으로", () => onQuit?.()));
  pause.append(el("h2", "", "잠깐 커피 타임 ☕"), pauseKeys, pauseButtons);

  // the title's keys line, the how-to text and the pause line name the current keys; redrawn by setKeys
  function drawKeys(keys) {
    titleKeys.textContent = titleKeysText(keys);
    pauseKeys.textContent = pauseKeysText(keys);
    for (const col of columns) col.replaceChildren();
    for (const sec of howtoSections(keys)) {
      const box = el("div", `howto-sec ${sec.id}`);
      box.append(el("h3", "", sec.title));
      for (const line of sec.items) {
        const p = el("p");
        for (const [text, cls] of highlightParts(line)) p.append(cls ? el("span", cls, text) : text);
        box.append(p);
      }
      columns[HOWTO_COLUMNS.findIndex((ids) => ids.includes(sec.id))].append(box);
    }
  }
  drawKeys(DEFAULT_KEYS);
  const howtoClose = button("닫기", onHowtoClose, "primary");
  howto.append(el("h2", "", "게임 방법"), howtoBody, howtoClose);

  // stage banner
  const banner = el("div", "screen banner");


  // result
  const result = el("section", "screen panel result");
  const heading = el("h2");
  const stats = el("p", "lead");
  const resultBest = el("p", "best");
  const rank = el("p", "rank");
  const newBest = el("p", "newbest", "신기록!");
  const resultAch = el("p", "result-ach");
  const buttons = el("div", "buttons");
  const retryBtn = button("다시 출근하기", onRetry, "primary");
  // back to the title after a solo run (a versus race leaves with its own 나가기)
  const homeBtn = button("메인 화면으로", () => onHome?.());
  buttons.append(button("카드 저장", onSaveCard), button("공유 문구 복사", onCopy), homeBtn, retryBtn);
  // a versus race's scores, verdict, 다시 대결 and 나가기 (filled by ui/versus.js)
  const versusSlot = el("div", "vs-slot");
  // the run is sent by itself: its ranking line, and 다시 로그인 when the session ran out
  const entryStatus = el("p", "rank-status");
  const reloginBtn = button("다시 로그인", () => onLogin());
  result.append(
    heading,
    stats,
    versusSlot,
    resultBest,
    rank,
    newBest,
    resultAch,
    entryStatus,
    reloginBtn,
    buttons,
  );

  // ranking board (TOP 20), opened from the title
  const board = el("section", "screen panel ranking");
  const boardMsg = el("p", "board-msg");
  const boardList = el("ol", "board");
  const boardMine = el("p", "board-mine");
  const boardClose = button("닫기", () => onRankingClose(), "primary");
  board.append(el("h2", "", "랭킹"), boardMsg, boardList, boardMine, boardClose);

  // Enter and mouse still work on every button (see blocksSpace)
  const blockSpace = (e) => {
    if (blocksSpace(e)) e.preventDefault();
  };
  root.addEventListener("keydown", blockSpace);
  root.addEventListener("keyup", blockSpace);

  // the speaker in the bottom-right corner, over the ground and clear of the HUD; it stays on every screen
  const mute = button("", onMute, "mute");

  const screens = [login, title, howto, banner, pause, result, board];
  for (const s of screens) s.hidden = true;
  root.append(...screens, mute);
  // full screen, left of the speaker; none where the browser has no full screen (iPhone Safari)
  const full = button("", () => onFullscreen?.(), "mute full");
  full.hidden = !handlers.fullscreen;
  root.append(full);

  // a 2 s note over every screen (an achievement); a new one replaces it and restarts the clock
  const toast = el("div", "toast");
  toast.setAttribute("role", "status");
  toast.hidden = true;
  root.append(toast);
  let toastTimer = null;

  function hideAll() {
    for (const s of screens) s.hidden = true;
    if (root.contains(document.activeElement)) document.activeElement.blur();
  }

  return {
    hideAll,
    /** Another screen (the versus panel) that hideAll hides too. */
    adopt(screen) {
      screen.hidden = true;
      screens.push(screen);
      mute.before(screen);
    },
    resultSlot: versusSlot,
    /** `busy`: on the way to DataGSM. `error`: "not_allowed" or "failed". `loggedOut`: this tab logged out (the hint). */
    showLogin({ busy = false, error = null, loggedOut = false } = {}) {
      hideAll();
      ssoHint.hidden = !loggedOut;
      loginBtn.disabled = busy;
      loginError.textContent = LOGIN_ERRORS[error] ?? "";
      loginError.hidden = !LOGIN_ERRORS[error];
      login.hidden = false;
      if (!busy) loginBtn.focus();
    },
    /** `name`: the player's display name; `logout`: show 로그아웃 (not for the ?dev player). */
    showTitle(best, { name = "", logout = true } = {}) {
      hideAll();
      playerName.textContent = name;
      playerLine.hidden = name === "";
      logoutBtn.hidden = !logout;
      bestLine.hidden = !(best > 0);
      bestLine.textContent = `최고 기록 ${best}점`;
      title.hidden = false;
    },
    /** `startsRun`: the close button reads 출근하기 and the caller starts the run. */
    showHowto(startsRun) {
      hideAll();
      howtoClose.textContent = startsRun ? "출근하기" : "닫기";
      howto.hidden = false;
      howtoClose.focus();
    },
    /** Back on the title after the how-to opened from its button: keep the keyboard place. */
    focusHowtoButton() {
      howtoBtn.focus();
    },
    showStageBanner(stage) {
      banner.textContent = `STAGE ${stage.id} · ${stage.name}`;
      banner.hidden = false;
    },
    hideStageBanner() {
      banner.hidden = true;
    },
    showPause(on) {
      pause.hidden = !on;
    },
    /** Show `keys` (an action→keys map) in the title's keys line and the how-to. */
    setKeys(keys) {
      drawKeys(keys);
    },
    setMuted(muted) {
      mute.innerHTML = muted ? SPEAKER_OFF : SPEAKER_ON;
      mute.setAttribute("aria-label", muted ? "소리 켜기" : "음소거");
      mute.setAttribute("aria-pressed", String(muted));
    },
    setFullscreen(on) {
      full.innerHTML = on ? FULL_OFF : FULL_ON;
      full.setAttribute("aria-label", on ? "전체화면 끝내기" : "전체화면");
    },
    toast(text) {
      toast.textContent = text;
      toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => (toast.hidden = true), TOAST_MS);
    },
    /** `versus`: a race's result. `achievements`: the names of the ones this run earned. */
    showResult(summary, versus = false, achievements = []) {
      hideAll();
      retryBtn.hidden = homeBtn.hidden = versus;
      versusSlot.hidden = !versus;
      entryStatus.textContent = "";
      entryStatus.hidden = reloginBtn.hidden = true;
      heading.textContent = summary.cleared ? "오늘 밤 배송 완료!" : "과로로 조기 퇴근...";
      stats.textContent = `배송 ${summary.delivered}개 · 최고 콤보 x${summary.maxStreak} · ${summary.score}점`;
      resultBest.hidden = !(summary.best > 0);
      resultBest.textContent = `최고 기록 ${summary.best}점`;
      rank.textContent = summary.rank;
      newBest.hidden = !summary.isNewBest;
      resultAch.textContent = `업적 달성: ${achievements.join(", ")}`;
      resultAch.hidden = achievements.length === 0;
      result.hidden = false;
    },
    /** The ranking line for the run's submit state; an expired session also offers 다시 로그인. */
    setRankLine(state) {
      entryStatus.textContent = rankStatusText(state);
      entryStatus.hidden = entryStatus.textContent === "";
      reloginBtn.hidden = state?.status !== "auth";
    },
    focusKeysButton() {
      keysBtn.focus();
    },
    focusWardrobeButton() {
      wardrobeBtn.focus();
    },
    focusVersusButton() {
      versusBtn.focus();
    },
    focusRankingButton() {
      rankingBtn.focus();
    },
    showRanking() {
      hideAll();
      boardMsg.textContent = "불러오는 중...";
      boardMsg.hidden = false;
      boardList.replaceChildren();
      boardList.hidden = boardMine.hidden = true;
      board.hidden = false;
      boardClose.focus();
    },
    /** `top` is the api's top() answer; `myName` marks my row; `mine` is my last submit ({ rank, best }). */
    setBoard(top, myName, mine) {
      if (top.status !== "ok" || top.rows.length === 0) {
        boardMsg.textContent = top.status === "ok" ? "아직 기록이 없어요" : "랭킹을 불러올 수 없어요";
        return;
      }
      boardMsg.hidden = true;
      // names are player text: textContent only
      boardList.replaceChildren(
        ...boardRows(top.rows, myName).map((r) => {
          const li = el("li", r.me ? "me" : "");
          li.append(el("span", "no", String(r.no)), el("span", "name", r.name), el("span", "tier", r.title), el("span", "pts", String(r.score)));
          return li;
        }),
      );
      boardList.hidden = false;
      const line = myRankText(mine);
      boardMine.textContent = line ?? "";
      boardMine.hidden = line === null;
    },
  };
}
