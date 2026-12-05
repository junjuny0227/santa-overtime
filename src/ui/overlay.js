const BANNER_MS = 1500;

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
    onClick();
  });
  return b;
}

/**
 * Korean HTML overlay: title, stage banner, pause and result screens.
 * `root` is the overlay div laid over the canvas.
 */
export function createOverlay(root, handlers) {
  const { onStart, onRetry, onSaveCard, onCopy } = handlers;
  let bannerTimer = 0;

  // title
  const title = el("section", "screen panel title");
  const startBtn = button("출근하기", onStart, "primary");
  const bestLine = el("p", "best");
  title.append(
    el("h1", "", "산타의 야근"),
    el("p", "lead", "크리스마스 이브, 오늘도 야근이다. 굴뚝에 선물을 배송하라!"),
    startBtn,
    el("p", "keys", "↑↓ / W S 이동 · Space 선물 투하 · P 일시정지"),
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
    rank,
    newBest,
    buttons,
    el("p", "keys", "링크드인에는 저장한 카드를 글에 직접 첨부해 주세요."),
  );

  const screens = [title, banner, pause, result];
  for (const s of screens) s.hidden = true;
  root.append(...screens);

  function hideAll() {
    clearTimeout(bannerTimer);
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
      clearTimeout(bannerTimer);
      banner.textContent = `STAGE ${stage.id} · ${stage.name}`;
      banner.hidden = false;
      bannerTimer = setTimeout(() => (banner.hidden = true), BANNER_MS);
    },
    showPause(on) {
      pause.hidden = !on;
    },
    showResult(summary) {
      hideAll();
      heading.textContent = summary.cleared ? "오늘 밤 배송 완료!" : "과로로 조기 퇴근...";
      stats.textContent = `배송 ${summary.delivered}개 · 최고 콤보 x${summary.maxStreak} · ${summary.score}점`;
      rank.textContent = summary.rank;
      newBest.hidden = !summary.isNewBest;
      result.hidden = false;
    },
  };
}
