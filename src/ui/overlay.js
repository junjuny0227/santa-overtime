const BANNER_SECONDS = 1.5;

/** The stage banner shows during the first part of the countdown, never while paused. */
export function bannerVisible(g) {
  return g.mode === "countdown" && g.timer < BANNER_SECONDS && !g.paused;
}

/**
 * Does this keydown start a run? On the title, Space or Enter. On the result screen only Enter: Space is the
 * drop key and would restart by accident, and a focused result button handles its own Enter.
 */
export function startsRun(e, mode) {
  if (e.repeat || e.ctrlKey || e.metaKey) return false;
  if (mode === "title") return e.code === "Space" || e.code === "Enter";
  if (mode === "result") return e.code === "Enter" && !e.target?.closest?.("button");
  return false;
}

// a pixel speaker, with sound waves or with a cross
const SPEAKER = "M1 3h2v3H1zM3 2h1v5H3zM4 1h1v7H4z";
const svg = (extra) =>
  `<svg viewBox="0 0 10 9" shape-rendering="crispEdges" fill="currentColor" aria-hidden="true"><path d="${SPEAKER}${extra}"/></svg>`;
const SPEAKER_ON = svg("M6 3h1v3H6zM8 1h1v7H8z");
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
  const { onStart, onRetry, onSaveCard, onCopy, onMute } = handlers;

  // title
  const title = el("section", "screen panel title");
  const startBtn = button("출근하기", onStart, "primary");
  const bestLine = el("p", "best");
  title.append(
    el("h1", "", "산타의 야근"),
    el("p", "lead", "크리스마스 이브, 오늘도 야근이다. 굴뚝에 선물을 배송하라!"),
    startBtn,
    el("p", "keys", "↑↓ / W S 이동 · Space 선물 투하 · P/Esc 일시정지 · M 음소거"),
    bestLine,
  );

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
  const buttons = el("div", "buttons");
  buttons.append(
    button("카드 저장", onSaveCard),
    button("공유 문구 복사", onCopy),
    button("다시 출근하기", onRetry, "primary"),
  );
  result.append(
    heading,
    stats,
    resultBest,
    rank,
    newBest,
    buttons,
    el("p", "keys", "링크드인에는 저장한 카드를 글에 직접 첨부해 주세요."),
  );

  // Space is the game's drop key; it must never activate a focused overlay button
  // (the click would fire alongside the recorded drop). Enter and mouse still work.
  const blockSpace = (e) => {
    if (e.code === "Space" && e.target.closest?.("button")) e.preventDefault();
  };
  root.addEventListener("keydown", blockSpace);
  root.addEventListener("keyup", blockSpace);

  // the speaker in the bottom-right corner, over the ground and clear of the HUD; it stays on every screen
  const mute = button("", onMute, "mute");

  const screens = [title, banner, pause, result];
  for (const s of screens) s.hidden = true;
  root.append(...screens, mute);

  function hideAll() {
    for (const s of screens) s.hidden = true;
    if (root.contains(document.activeElement)) document.activeElement.blur();
  }

  return {
    hideAll,
    showTitle(best) {
      hideAll();
      bestLine.hidden = !(best > 0);
      bestLine.textContent = `최고 기록 ${best}점`;
      title.hidden = false;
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
    showResult(summary) {
      hideAll();
      heading.textContent = summary.cleared ? "오늘 밤 배송 완료!" : "과로로 조기 퇴근...";
      stats.textContent = `배송 ${summary.delivered}개 · 최고 콤보 x${summary.maxStreak} · ${summary.score}점`;
      resultBest.hidden = !(summary.best > 0);
      resultBest.textContent = `최고 기록 ${summary.best}점`;
      rank.textContent = summary.rank;
      newBest.hidden = !summary.isNewBest;
      result.hidden = false;
    },
  };
}
