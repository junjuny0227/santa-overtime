import { TITLE, GAME_URL, VIEW_W, VIEW_H, COURSE_SEED } from "./config.js";
import { fitScale } from "./scale.js";
import { createLoop } from "./loop.js";
import { createInput } from "./input.js";
import { createGame, startGame, setPaused, stepGame } from "./game/state.js";
import { createFxManager } from "./render/fx.js";
import { createRenderer, viewOf } from "./render/renderer.js";
import { createOverlay, bannerVisible, startsRun, howtoKey, opensHowto } from "./ui/overlay.js";
import { createHowtoSeen } from "./ui/howto.js";
import { STAGES } from "./game/stages.js";
import { rankFor } from "./game/rank.js";
import { loadBest, saveBest } from "./game/best.js";
import { renderCard, downloadCard, copyText, shareText } from "./ui/card.js";
import { createAudio } from "./audio/engine.js";
import { cuesFor } from "./audio/cues.js";
import { RANKING } from "./ranking/config.js";
import { createRankingApi } from "./ranking/api.js";
import { createIdentity } from "./ranking/identity.js";
import { cleanNickname, nicknameOk, rankingEnabled } from "./ranking/validate.js";

import { isPhone } from "./ui/mobile.js";

document.title = TITLE;

const phoneNow = () =>
  isPhone({
    coarse: matchMedia("(pointer: coarse)").matches,
    fine: matchMedia("(pointer: fine)").matches,
    width: window.innerWidth,
  });

if (phoneNow()) showMobileNotice();
else startGameApp();

function showMobileNotice() {
  // a desktop window that was only too narrow boots the game once it is widened
  let reloading = false;
  window.addEventListener("resize", () => {
    if (reloading || phoneNow()) return;
    reloading = true;
    location.reload();
  });
  document.getElementById("stage").hidden = true;
  const notice = document.getElementById("mobile-notice");
  notice.hidden = false;
  const btn = document.getElementById("copy-link");
  btn.addEventListener("click", async () => {
    btn.textContent = (await copyText(GAME_URL)) ? "복사 완료!" : "복사 실패";
    setTimeout(() => (btn.textContent = "링크 복사"), 1500);
  });
}

function startGameApp() {
  const canvas = document.getElementById("game");
  const overlay = document.getElementById("overlay");

  function resize() {
    const k = fitScale(window.innerWidth, window.innerHeight);
    const w = VIEW_W * k, h = VIEW_H * k;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    overlay.style.width = `${w}px`;
    overlay.style.height = `${h}px`;
    overlay.style.setProperty("--s", String(k));
  }
  window.addEventListener("resize", resize);
  resize();

  const game = createGame(COURSE_SEED);
  const input = createInput(window);
  const fxm = createFxManager();
  const renderer = createRenderer(canvas);

  // storage can throw (blocked cookies, private mode); best.js copes
  const storage = (() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  let best = loadBest(storage);
  let lastSummary = null;
  const howtoSeen = createHowtoSeen(storage);
  let howtoOpen = null; // null, or "start" (first visit: continues into the run) or "title"

  // global ranking (Supabase); with no config every ranking control stays hidden
  const rankingOn = rankingEnabled(RANKING);
  const rankingApi = rankingOn ? createRankingApi({ ...RANKING, fetch: window.fetch.bind(window) }) : null;
  const identity = createIdentity(storage);
  let rankingFrom = null; // null, or "title" / "result": where the board was opened and returns to
  let boardRequest = 0; // a board answer that arrives after the board closed or reopened is dropped
  let myRank = null; // { rank, best } from this page load's last successful submit
  let resultRun = 0; // one per result screen: an answer for an earlier run must not touch the current one
  let entryLocked = false; // a submit is in flight, or this run is registered

  // sound: the context is made on the first key press or click (autoplay rules), and the title song waits for it
  const audio = createAudio({ AudioContext: window.AudioContext ?? window.webkitAudioContext, storage });
  window.addEventListener("keydown", () => audio.unlock(), true);
  window.addEventListener("pointerdown", () => audio.unlock(), true);
  audio.cue([{ music: "title" }]);
  const blip = (name = "ui") => audio.cue([{ sfx: name }]);

  const ui = createOverlay(overlay, {
    onStart() {
      blip();
      startFromTitle();
    },
    onHowto() {
      blip();
      openHowto("title");
    },
    onHowtoClose() {
      blip();
      closeHowto();
    },
    onRetry() {
      blip();
      begin();
    },
    async onSaveCard(btn) {
      if (!lastSummary) return;
      blip();
      try {
        downloadCard(await renderCard(lastSummary), "santa-overtime.png");
        blip("confirm");
      } catch {
        const label = (btn.dataset.label ??= btn.textContent);
        btn.textContent = "저장 실패";
        setTimeout(() => (btn.textContent = label), 1500);
      }
    },
    async onCopy(btn) {
      if (!lastSummary) return;
      const label = (btn.dataset.label ??= btn.textContent);
      blip();
      const ok = await copyText(shareText(lastSummary));
      if (ok) blip("confirm");
      btn.textContent = ok ? "복사 완료!" : "복사 실패";
      setTimeout(() => (btn.textContent = label), 1500);
    },
    onMute: toggleMute,
    ranking: rankingOn,
    onRanking() {
      blip();
      openRanking("title");
    },
    onRankingClose() {
      blip();
      closeRanking();
    },
    onSubmitRanking: submitRanking,
  });
  ui.showTitle(best);
  ui.setMuted(audio.muted);

  // 출근하기 shows the how-to once on the first visit; the close button then starts the run
  function startFromTitle() {
    if (howtoSeen.shouldShow()) openHowto("start");
    else begin();
  }

  function openHowto(kind) {
    howtoOpen = kind;
    howtoSeen.markSeen();
    ui.showHowto(kind === "start");
  }

  function closeHowto() {
    const kind = howtoOpen;
    howtoOpen = null;
    input.reset(); // a key pressed inside the how-to (Esc is "pause") must not leak into the game
    if (kind === "start") begin();
    else {
      ui.showTitle(best);
      ui.focusHowtoButton();
    }
  }

  async function submitRanking(raw) {
    if (!lastSummary || entryLocked) return;
    blip();
    const nickname = cleanNickname(raw);
    if (!nicknameOk(nickname)) {
      ui.setRankEntry({ status: "invalid" }, false);
      return;
    }
    const run = resultRun;
    entryLocked = true;
    ui.setRankEntry({ status: "submitting" }, true);
    const r = await rankingApi.submit(nickname, identity.token(), lastSummary.score);
    if (r.status === "ok") {
      identity.setNickname(nickname);
      myRank = { rank: r.rank, best: r.best };
    }
    if (run !== resultRun) return; // a new run started meanwhile
    entryLocked = r.status === "ok"; // one registration per run
    ui.setRankEntry(r, entryLocked);
    if (r.status !== "ok") return;
    blip("confirm");
    if (game.mode === "result" && !rankingFrom) openRanking("result");
  }

  async function openRanking(from) {
    rankingFrom = from;
    ui.showRanking();
    const req = ++boardRequest;
    const top = await rankingApi.top();
    if (req === boardRequest && rankingFrom) ui.setBoard(top, identity.nickname(), myRank);
  }

  function closeRanking() {
    const from = rankingFrom;
    rankingFrom = null;
    boardRequest++;
    input.reset(); // Esc is also "pause"; nothing typed here may leak into the game
    if (from === "title") {
      ui.showTitle(best);
      ui.focusRankingButton();
    } else ui.backToResult();
  }

  function begin() {
    if (game.mode !== "title" && game.mode !== "result") return;
    const prev = { mode: game.mode, timer: game.timer };
    onEvents(startGame(game), prev);
  }

  function onEvents(events, prev) {
    let summary = null;
    const shake = fxm.handle(events, game);
    if (shake) renderer.shake(shake);
    for (const e of events) {
      if (e.type !== "mode") continue;
      if (e.mode === "countdown") {
        ui.hideAll();
        bannerShown = pauseShown = false; // hideAll cleared them
      } else if (e.mode === "result") {
        bannerShown = pauseShown = false;
        const { score, delivered, maxStreak } = game.score;
        const saved = saveBest(storage, score, best);
        best = saved.best;
        lastSummary = summary = { cleared: game.cleared, score, delivered, maxStreak, rank: rankFor(score), ...saved };
        resultRun++;
        entryLocked = false;
        ui.showResult(lastSummary, identity.nickname());
      }
    }
    audio.cue(cuesFor(events, game, prev, summary));
  }

  // the banner and pause panel follow game state; touch the DOM only on change
  let bannerShown = false;
  let pauseShown = false;
  function syncOverlay() {
    const banner = bannerVisible(game);
    if (banner !== bannerShown) {
      bannerShown = banner;
      if (banner) ui.showStageBanner(STAGES[game.stageIndex]);
      else ui.hideStageBanner();
    }
    const pause = game.paused && game.mode !== "title" && game.mode !== "result";
    if (pause !== pauseShown) {
      pauseShown = pause;
      ui.showPause(pause);
    }
  }

  function step(dt) {
    if (input.consumePressed("pause") && game.mode !== "title" && game.mode !== "result") setPaused(game, !game.paused);
    if (input.consumePressed("mute")) toggleMute();
    const actions = { up: input.isDown("up"), down: input.isDown("down"), drop: input.consumePressed("drop") };
    if (game.paused) return;
    const prev = { mode: game.mode, timer: game.timer };
    onEvents(stepGame(game, dt, actions), prev);
    fxm.update(dt);
  }

  const loop = createLoop({
    step,
    render() {
      syncOverlay();
      syncAudio();
      fxm.setBackground(viewOf(game).stage.bg);
      renderer.draw(game, fxm);
    },
  });

  // a hidden tab or a lost focus pauses a run
  function autoPause() {
    if (game.mode !== "title" && game.mode !== "result") setPaused(game, true);
    input.reset();
  }
  let focused = document.hasFocus();
  window.addEventListener("blur", () => {
    focused = false;
    autoPause();
    syncAudio();
  });
  window.addEventListener("focus", () => {
    focused = true;
    syncAudio();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) autoPause();
    syncAudio();
  });

  // sound runs only while the page is seen and focused and a run is not paused; the music resumes with the game
  function syncAudio() {
    const runPaused = game.paused && game.mode !== "title" && game.mode !== "result";
    audio.setActive(focused && !document.hidden && !runPaused);
  }

  function toggleMute() {
    const muted = audio.toggleMute();
    ui.setMuted(muted);
    if (!muted) blip();
  }

  // Space or Enter starts a run from the title screen; Enter retries from the result screen.
  // While the how-to or the ranking board is open only Enter and Esc act (they close it), and Space starts nothing.
  // Keys typed into the nickname field are text: startsRun, opensHowto and the input actions all skip text fields.
  window.addEventListener("keydown", (e) => {
    if (rankingFrom) {
      if (!howtoKey(e)) return;
      e.preventDefault();
      blip();
      closeRanking();
      return;
    }
    if (howtoOpen) {
      if (!howtoKey(e)) return;
      e.preventDefault();
      blip();
      closeHowto();
      return;
    }
    if (opensHowto(e, game.mode)) {
      e.preventDefault();
      blip();
      openHowto("title");
      return;
    }
    if (!startsRun(e, game.mode)) return;
    e.preventDefault();
    if (game.mode === "title") startFromTitle();
    else begin();
  });

  if (new URLSearchParams(location.search).has("debug")) {
    window.__game = game;
    window.__fxm = fxm;
    window.__audio = audio;
    /** Fast-forward the game by `seconds` of simulated time (no input). */
    window.__skip = (seconds) => {
      for (let t = 0; t < seconds; t += 1 / 120) step(1 / 120);
    };
  }

  function frame(now) {
    loop.tick(now / 1000);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
