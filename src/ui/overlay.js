import { howtoSections } from "./howto.js";
import { isTextEntry } from "../input.js";
import { rankFor } from "../game/rank.js";

export const TITLE_KEYS = "↑↓ / W S 이동 · Space 선물 투하 · Q 선물 바꾸기 · Shift 아이템 · P/Esc 일시정지 · M 음소거 · F 전체화면 · H 게임 방법 · C 꾸미기";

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
 * Does this keydown start a run? On the title, Space or Enter. On the result screen only Enter: Space is the
 * drop key and would restart by accident, and a focused result button handles its own Enter. Never in versus:
 * the host's 시작 starts a race, and 다시 대결 / 나가기 are buttons.
 */
export function startsRun(e, mode, versus = false) {
  if (versus || e.repeat || e.ctrlKey || e.metaKey || isTextEntry(e.target)) return false;
  if (mode === "title") return e.code === "Space" || (e.code === "Enter" && !e.target?.closest?.("button"));
  if (mode === "result") return e.code === "Enter" && !e.target?.closest?.("button");
  return false;
}

/**
 * Does this keydown close (or continue from) the how-to screen? Space never does: it is the drop key.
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
  submitting: "등록 중...",
  taken: "이미 사용 중인 닉네임이에요",
  invalid: "닉네임은 한글·영문·숫자 1–10자",
  too_fast: "잠시 후 다시 시도해 주세요",
  error: "랭킹 서버에 연결할 수 없어요",
};

/** The result screen's line under the ranking entry, for a submit state (`{ status, rank? }`). */
export function rankStatusText(r) {
  if (!r) return "";
  return r.status === "ok" ? `등록 완료! ${r.rank}위` : STATUS_TEXT[r.status] ?? "";
}

/** TOP 20 rows for the board, with the title for each score and the player's own nickname marked. */
export function boardRows(rows, myNickname) {
  const me = myNickname.toLowerCase();
  return rows.map((r, i) => ({
    no: i + 1,
    nickname: r.nickname,
    title: rankFor(r.score),
    score: r.score,
    me: me !== "" && r.nickname.toLowerCase() === me,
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
  const { ranking: rankingOn, onRanking, onRankingClose, onSubmitRanking } = handlers;
  const { versus: versusOn, onVersus, onWardrobe } = handlers;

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
  const bestLine = el("p", "best");
  title.append(
    el("h1", "", "산타의 야근"),
    el("p", "lead", "크리스마스 이브, 오늘도 야근이다. 굴뚝에 선물을 배송하라!"),
    titleButtons,
    el("p", "keys", TITLE_KEYS),
    bestLine,
  );

  // how-to-play: text comes from the game's own constants (see howto.js)
  const howto = el("section", "screen panel howto");
  const howtoBody = el("div", "howto-body");
  const columns = HOWTO_COLUMNS.map(() => el("div", "howto-col"));
  howtoBody.append(...columns);
  for (const sec of howtoSections()) {
    const box = el("div", `howto-sec ${sec.id}`);
    box.append(el("h3", "", sec.title));
    for (const line of sec.items) {
      const p = el("p");
      for (const [text, cls] of highlightParts(line)) p.append(cls ? el("span", cls, text) : text);
      box.append(p);
    }
    columns[HOWTO_COLUMNS.findIndex((ids) => ids.includes(sec.id))].append(box);
  }
  const howtoClose = button("닫기", onHowtoClose, "primary");
  howto.append(el("h2", "", "게임 방법"), howtoBody, howtoClose);

  // stage banner
  const banner = el("div", "screen banner");

  // pause
  const pause = el("section", "screen panel pause");
  pause.append(el("h2", "", "잠깐 커피 타임 ☕"), el("p", "keys", "P 또는 Esc로 복귀"));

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
  buttons.append(button("카드 저장", onSaveCard), button("공유 문구 복사", onCopy), retryBtn);
  // a versus race's scores, verdict, 다시 대결 and 나가기 (filled by ui/versus.js)
  const versusSlot = el("div", "vs-slot");
  // ranking entry: nickname + 랭킹 등록, and the outcome under it
  const entry = el("div", "rank-entry");
  const nickInput = el("input", "nick-input");
  Object.assign(nickInput, { type: "text", maxLength: 10, placeholder: "닉네임", autocomplete: "off", spellcheck: false });
  nickInput.setAttribute("aria-label", "닉네임");
  const submitBtn = button("랭킹 등록", () => onSubmitRanking(nickInput.value));
  // Enter in the field registers (the window's retry-on-Enter ignores text fields); not mid-IME-composition
  nickInput.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing || e.repeat) return;
    e.preventDefault();
    if (!submitBtn.disabled) onSubmitRanking(nickInput.value);
  });
  entry.append(nickInput, submitBtn);
  const entryStatus = el("p", "rank-status");
  entry.hidden = entryStatus.hidden = !rankingOn;
  result.append(
    heading,
    stats,
    versusSlot,
    resultBest,
    rank,
    newBest,
    resultAch,
    entry,
    entryStatus,
    buttons,
  );

  // ranking board (TOP 20), opened from the title or after registering
  const board = el("section", "screen panel ranking");
  const boardMsg = el("p", "board-msg");
  const boardList = el("ol", "board");
  const boardMine = el("p", "board-mine");
  const boardClose = button("닫기", () => onRankingClose(), "primary");
  board.append(el("h2", "", "랭킹"), boardMsg, boardList, boardMine, boardClose);

  // Space is the game's drop key; it must never activate a focused overlay button
  // (the click would fire alongside the recorded drop). Enter and mouse still work.
  const blockSpace = (e) => {
    if (e.code === "Space" && e.target.closest?.("button")) e.preventDefault();
  };
  root.addEventListener("keydown", blockSpace);
  root.addEventListener("keyup", blockSpace);

  // the speaker in the bottom-right corner, over the ground and clear of the HUD; it stays on every screen
  const mute = button("", onMute, "mute");

  const screens = [title, howto, banner, pause, result, board];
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
    showTitle(best) {
      hideAll();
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
    /**
     * `nickname` prefills the ranking entry, which starts fresh for every run. `versus`: a race's result.
     * `achievements`: the names of the ones this run earned.
     */
    showResult(summary, nickname = "", versus = false, achievements = []) {
      hideAll();
      retryBtn.hidden = versus;
      versusSlot.hidden = !versus;
      nickInput.value = nickname;
      entryStatus.textContent = "";
      submitBtn.disabled = false;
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
    /** Back on the result screen as it was left (nickname, status line). */
    backToResult() {
      hideAll();
      result.hidden = false;
    },
    /** The status line for a submit state; `locked` disables 랭킹 등록 (in flight, or this run is in). */
    setRankEntry(state, locked) {
      entryStatus.textContent = rankStatusText(state);
      submitBtn.disabled = locked;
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
    /** `top` is the api's top() answer; `nickname` marks my row; `mine` is my last submit ({ rank, best }). */
    setBoard(top, nickname, mine) {
      if (top.status !== "ok" || top.rows.length === 0) {
        boardMsg.textContent = top.status === "ok" ? "아직 기록이 없어요" : "랭킹을 불러올 수 없어요";
        return;
      }
      boardMsg.hidden = true;
      // nicknames are player text: textContent only
      boardList.replaceChildren(
        ...boardRows(top.rows, nickname).map((r) => {
          const li = el("li", r.me ? "me" : "");
          li.append(el("span", "no", String(r.no)), el("span", "nick", r.nickname), el("span", "tier", r.title), el("span", "pts", String(r.score)));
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
