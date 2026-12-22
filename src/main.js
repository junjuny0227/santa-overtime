import { TITLE, GAME_URL, VIEW_W, VIEW_H, COURSE_SEED } from "./config.js";
import { fitScale } from "./scale.js";
import { canFullscreen, toggleFullscreen, fullscreenKey } from "./ui/fullscreen.js";
import { createLoop } from "./loop.js";
import { createInput } from "./input.js";
import { keysFor } from "./keymap.js";
import { createGame, startGame, setPaused, endRun, stepGame, toTitle } from "./game/state.js";
import { createFxManager } from "./render/fx.js";
import { createRenderer, viewOf } from "./render/renderer.js";
import { createOverlay, bannerVisible, startsRun, howtoKey, howtoTurn, resumesPause, opensHowto, opensWardrobe, pauseAllowed, versusExitAllowed, leavesVersus, nameplateVisible } from "./ui/overlay.js";
import { createHowtoSeen } from "./ui/howto.js";
import { createScenePlayer } from "./ui/howto-scenes.js";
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
import { createVersusUi, roomLink } from "./ui/versus.js";
import { createSession } from "./versus/session.js";
import { makeCode, cleanCode, codeOk } from "./versus/room.js";
import { createGhostTrack } from "./versus/ghost.js";
import { scoreboard } from "./versus/outcome.js";
import { VERSUS } from "./render/palette.js";
import { SLEIGH } from "./game/world.js";
import { ACHIEVEMENTS, newRunStats, trackEvents, unlockedNow } from "./game/achievements.js";
import { createLocalProgress } from "./game/progress.js";
import { createWardrobe } from "./ui/wardrobe.js";
import { createKeysPanel } from "./ui/keys-panel.js";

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
  // the 키 설정 panel takes every keydown while it is open, before the game input and the title see it
  let keysPanel = null;
  window.addEventListener(
    "keydown",
    (e) => {
      if (!keysPanel?.handleKey(e)) return;
      e.stopImmediatePropagation(); // the panel cancels the browser's default itself (not for Tab or a button's Enter)
    },
    true,
  );
  const input = createInput(window, () => keysFor(progress));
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
  // everything the player keeps (best, achievements, coal, look, keys) lives in this browser only
  let best = loadBest(storage);
  const progress = createLocalProgress(storage);
  let lastSummary = null;
  const howtoSeen = createHowtoSeen(storage);
  let howtoOpen = null; // null, or "start" (first visit: continues into the run) or "title"
  let scenes = null; // the how-to's scene player, made on its first page
  // runStats/runAchievements follow the run in progress (null after its result)
  let runStats = null;
  let runAchievements = [];

  // global ranking (Supabase): a nickname and this browser's token; with no config every ranking control stays hidden
  const rankingOn = rankingEnabled(RANKING);
  const rankingApi = rankingOn ? createRankingApi({ ...RANKING, fetch: window.fetch.bind(window) }) : null;
  const RANK_LIST_LIMIT = 1000; // the whole board, scrolled on the ranking screen (nick_top caps it at 1000 too)
  const identity = createIdentity(storage);
  let rankingFrom = null; // null, or "title" / "result": where the board was opened and returns to
  let boardRequest = 0; // a board answer that arrives after the board closed or reopened is dropped
  let myRank = null; // { rank, best } from this page load's last successful submit
  let resultRun = 0; // one per result screen (and bumped on leaving it): a late answer must not touch a newer screen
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
    // each how-to page plays its scene (silent, the player's sleigh); the last page has none
    onHowtoPage(scene, turned) {
      if (turned) blip();
      scenes ??= createScenePlayer(ui.howtoCanvas);
      if (scene) scenes.play(scene, progress.look);
      else scenes.stop();
    },
    onRetry() {
      blip();
      begin();
    },
    onRestart() {
      blip();
      if (abandonRun()) begin();
    },
    onQuit() {
      blip();
      if (abandonRun()) showTitle();
    },
    onHome() {
      if (game.mode !== "result" || vs) return;
      blip();
      resultRun++; // a submit still in flight answers to a screen that is gone
      toTitle(game);
      input.reset();
      showTitle();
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
    fullscreen: canFullscreen(document),
    onFullscreen: () => toggleFullscreen(document),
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
    versus: rankingOn, // the race uses the same Supabase project; no config, no versus menu
    onVersus() {
      blip();
      openVersus();
    },
    onWardrobe() {
      blip();
      openWardrobe();
    },
    onKeys() {
      blip();
      keysPanel.show();
    },
  });
  ui.setMuted(audio.muted);
  ui.setFullscreen(false);
  document.addEventListener("fullscreenchange", () => ui.setFullscreen(Boolean(document.fullscreenElement)));

  // ---- 꾸미기·업적: picks are saved and worn at once
  let wardrobeOpen = false;
  const wardrobe = createWardrobe(ui, {
    onPick(slot, id) {
      blip();
      progress.setLook({ ...progress.look, [slot]: id });
      game.look = progress.look;
      wardrobe.show(progress);
    },
    onClose() {
      blip();
      closeWardrobe();
    },
  });

  function openWardrobe() {
    wardrobeOpen = true;
    wardrobe.show(progress);
  }

  function closeWardrobe() {
    wardrobeOpen = false;
    input.reset(); // Esc is also "pause"; nothing typed here may leak into the game
    showTitle();
    ui.focusWardrobeButton();
  }

  // ---- 키 설정: saved at once
  keysPanel = createKeysPanel(ui, {
    getKeys: () => keysFor(progress),
    onChange(keys) {
      blip();
      progress.setKeys(keys);
      ui.setKeys(keysFor(progress));
    },
    onClose() {
      blip();
      keysPanel.hide();
      input.reset();
      showTitle();
      ui.focusKeysButton();
    },
  });

  // ---- versus: a 2-player race over Supabase Realtime Broadcast (see src/versus/)
  let vs = null; // the room session, from 방 만들기 / 참가 until 나가기
  let vsPanel = false; // the room panel (entry, waiting, lobby) is up
  let vsNick = null; // this page load's versus nickname, once typed (until then the ranking's)
  const ghost = createGhostTrack();
  const clock = () => performance.now() / 1000;
  const RACING = new Set(["countdown", "play", "transition", "finale"]);
  const colorsOf = (room) => ({ me: VERSUS[room.role], peer: VERSUS[room.role === "host" ? "guest" : "host"] });
  const randomId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");

  const vsUi = createVersusUi(overlay, ui, {
    onCreate(nick) {
      blip();
      joinRoom("host", nick, makeCode((b) => crypto.getRandomValues(b)));
    },
    onJoin(nick, rawCode) {
      blip();
      joinRoom("guest", nick, cleanCode(rawCode));
    },
    async onCopyLink(btn) {
      if (!vs) return;
      blip();
      const ok = await copyText(roomLink(GAME_URL, vs.room.code));
      if (ok) blip("confirm");
      btn.textContent = ok ? "복사 완료!" : "복사 실패";
      setTimeout(() => (btn.textContent = "링크 복사"), 1500);
    },
    onStart() {
      blip();
      vs?.dispatch({ type: "start" });
    },
    onLeave() {
      blip();
      leaveVersus();
    },
    onRematch() {
      blip();
      vs?.dispatch({ type: "rematch" });
    },
  });

  const versusNick = () => vsNick ?? identity.nickname();

  function openVersus(roomCode = "") {
    vsPanel = true;
    vsUi.showEntry({ nickname: versusNick(), roomCode });
  }

  // the race shows each player by nickname: it has to pass the ranking's rules before the room is joined
  function joinRoom(role, rawNick, code) {
    const nick = cleanNickname(rawNick);
    vsNick = nick;
    if (!nicknameOk(nick)) return vsUi.showEntry({ nickname: nick, roomCode: role === "guest" ? code : "", error: "nick" });
    if (role === "guest" && !codeOk(code)) return vsUi.showEntry({ nickname: nick, roomCode: code, error: "notfound" });
    vs?.close();
    vsUi.showEntry({ nickname: nick, roomCode: role === "guest" ? code : "", busy: true });
    vs = createSession({
      ranking: RANKING,
      WebSocket: window.WebSocket,
      timers: window,
      now: clock,
      role,
      code,
      me: { id: randomId(), name: nick, sleigh: progress.look.sleigh, hat: progress.look.hat },
      sample: raceSample,
      onChange: onRoom,
    });
    if (vs.room.phase === "error") vs = null; // the socket could not even be made: onRoom already showed the error
  }

  function leaveVersus() {
    vs?.close();
    vs = null;
    vsPanel = false;
    ghost.reset();
    vsUi.setStrip(null);
    vsUi.setTag(null);
    input.reset();
    if (game.mode === "result") toTitle(game);
    showTitle();
    ui.focusVersusButton();
  }

  // my race state for the room's 8 Hz messages; null outside a race. A hidden tab is "away" (its game is stopped).
  function raceSample() {
    if (!RACING.has(game.mode) || !game.world) return null;
    return {
      t: Math.round(game.world.t * 100) / 100,
      y: Math.round(game.world.sleigh.y * 10) / 10,
      score: game.score.score,
      hearts: game.score.hearts,
      stage: game.stageIndex,
      state: document.hidden ? "away" : "play",
    };
  }

  function onRoom(room, events) {
    for (const e of events) {
      if (e.type === "peerState") ghost.push(e.s.y, clock());
      else if (e.type === "start") {
        vsPanel = false;
        rankingFrom = null; // a guest on the result screen (its start or rematch was lost) can be pulled into the race
        boardRequest++;
        ghost.reset();
        input.reset();
        begin();
      } else if (e.type === "lobby" && game.mode === "result" && room.phase === "lobby") {
        rankingFrom = null; // both asked for a rematch: the board, if open, gives way to the lobby
        boardRequest++;
        vsPanel = true;
      }
    }
    if (room.phase === "error") {
      vs = null;
      if (vsPanel) vsUi.showEntry({ nickname: versusNick(), roomCode: room.role === "guest" ? room.code : "", error: room.error });
      return;
    }
    if (vsPanel) {
      if (room.phase === "waiting") vsUi.showWaiting(room.code);
      else if (room.phase === "lobby") {
        const c = colorsOf(room);
        vsUi.showLobby({ me: { name: room.me.name, color: c.me }, peer: { name: room.peer.name, color: c.peer }, host: room.role === "host" });
      }
    }
    if (room.phase === "result" && game.mode === "result") showVersusResult(room);
  }

  function showVersusResult(room) {
    vsUi.setResult({
      myScore: game.score.score,
      peerRun: room.peerRun,
      lost: room.lost,
      peerName: room.peer?.name ?? "",
      colors: colorsOf(room),
      rematch: room.rematch,
      gone: room.gone,
    });
  }

  // the opponent's sleigh: same x, their height ~150 ms ago, only while we are on the same stage and they race
  function ghostView() {
    const room = vs?.room;
    if (!room || room.phase !== "play" || !RACING.has(game.mode) || !room.peer || room.lost) return null;
    const run = room.peerRun;
    if (run ? run.stage !== game.stageIndex || run.state === "out" || run.state === "done" : game.stageIndex !== 0) return null;
    return { y: ghost.yAt(clock()) ?? 60, color: colorsOf(room).peer, look: room.peer.look };
  }

  // the race strip and the nameplate follow the game every frame; versus.js touches the DOM only on change
  function syncVersus(gv) {
    const room = vs?.room;
    const racing = room && room.peer && (room.phase === "play" || room.phase === "result") && RACING.has(game.mode);
    const canExit = racing && room.phase === "play" && versusExitAllowed(game.mode, true, room.lost);
    vsUi.setStrip(racing ? scoreboard(game.score.score, room.peerRun, room.lost, room.peer.name, canExit) : null, racing ? colorsOf(room) : null);
    vsUi.setTag(racing && gv && nameplateVisible(game) ? { text: room.peer.name, color: gv.color, x: SLEIGH.x + 16, y: gv.y - 7 } : null);
  }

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
    scenes?.stop();
    input.reset(); // a key pressed inside the how-to (Esc is "pause") must not leak into the game
    if (kind === "start") begin();
    else {
      showTitle();
      ui.focusHowtoButton();
    }
  }

  function showTitle() {
    ui.showTitle(best);
  }

  // the page opens on the title. A room link (?room=CODE) opens the join form with the code filled in; the code, and
  // the ?code=&state= an OAuth callback of the old login build may have left, leave the address bar.
  function boot() {
    const room = new URLSearchParams(location.search).get("room");
    dropParams(["code", "state", "error", "error_description", "room"]);
    game.look = progress.look;
    ui.setKeys(keysFor(progress));
    showTitle();
    if (room !== null && rankingOn) openVersus(room);
  }

  function dropParams(names) {
    const url = new URL(location.href);
    if (!names.some((n) => url.searchParams.has(n))) return;
    for (const n of names) url.searchParams.delete(n);
    history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  // 랭킹 등록 on a solo result: once per run; the nickname is kept for the next one only when the server took it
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
    const r = await rankingApi.submit(nickname, identity.token(), lastSummary.score, { maxStreak: lastSummary.maxStreak, delivered: lastSummary.delivered });
    if (r.status === "ok") {
      identity.setNickname(nickname);
      myRank = { rank: r.rank, best: r.best };
    }
    if (run !== resultRun) return; // the result screen was left meanwhile (a new run, or the title)
    entryLocked = r.status === "ok"; // one registration per run
    ui.setRankEntry(r, entryLocked);
    if (r.status !== "ok") return;
    blip("confirm");
    if (game.mode === "result" && !rankingFrom && !vsPanel) openRanking("result");
  }

  async function openRanking(from) {
    rankingFrom = from;
    ui.showRanking();
    const req = ++boardRequest;
    // my standing comes from the server, so it survives a reload and shows outside the TOP 20; the in-memory one is the fallback
    const nick = identity.nickname();
    const [top, me] = await Promise.all([rankingApi.top(RANK_LIST_LIMIT), nick ? rankingApi.me(identity.token()) : null]);
    const mine = me?.status === "ok" ? { rank: me.rank, best: me.best } : myRank;
    if (req === boardRequest && rankingFrom) ui.setBoard(top, nick, mine);
  }

  function closeRanking() {
    const from = rankingFrom;
    rankingFrom = null;
    boardRequest++;
    input.reset(); // Esc is also "pause"; nothing typed here may leak into the game
    if (from === "title") {
      showTitle();
      ui.focusRankingButton();
    } else ui.backToResult();
  }

  // the pause panel's 다시 시작 / 메인 화면으로: the paused solo run is dropped (no result, no submit, no coal)
  function abandonRun() {
    if (!game.paused || !pauseAllowed(game.mode, Boolean(vs))) return false;
    runStats = null;
    runAchievements = [];
    toTitle(game);
    ui.hideAll();
    bannerShown = pauseShown = false; // hideAll cleared them
    input.reset();
    syncAudio();
    return true;
  }

  function begin() {
    if (game.mode !== "title" && game.mode !== "result") return;
    resultRun++; // a submit still in flight answers to a result screen that is gone
    const prev = { mode: game.mode, timer: game.timer };
    runStats = newRunStats();
    runAchievements = [];
    input.reset(); // a game key pressed to start (Space set as a throw key) is not a throw in the new run
    onEvents(startGame(game), prev);
  }

  // achievements: judged on every frame's events; a new one is saved at once and announced
  function trackAchievements(events) {
    if (!runStats) return;
    trackEvents(runStats, events, game);
    const ids = unlockedNow(runStats, progress);
    if (ids.length === 0) return;
    progress.unlock(ids);
    const names = ids.map((id) => ACHIEVEMENTS.find((a) => a.id === id).name);
    runAchievements.push(...names);
    ui.toast(`업적 달성! ${names.join(", ")}`);
  }

  function onEvents(events, prev) {
    let summary = null;
    trackAchievements(events);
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
        // the run's coal counts once, after this frame's achievements were judged on the old total
        if (runStats) progress.addCoal(runStats.coal);
        runStats = null;
        ui.showResult(lastSummary, identity.nickname(), Boolean(vs), runAchievements);
        if (vs) {
          vs.dispatch({ type: "finish", mine: { t: game.world.t, y: game.world.sleigh.y, score, hearts: game.score.hearts, stage: game.stageIndex, state: game.cleared ? "done" : "out" } });
          showVersusResult(vs.room);
        }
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

  // every throw key's press is consumed (one held over would throw on a later frame); the first in this order wins
  function firstThrow() {
    const pressed = ["bear", "train", "coal"].filter((kind) => input.consumePressed(kind));
    return pressed[0] ?? null;
  }

  function step(dt) {
    if (input.consumePressed("pause")) {
      if (pauseAllowed(game.mode, Boolean(vs))) setPaused(game, !game.paused);
      else if (vs?.room.phase === "play" && versusExitAllowed(game.mode, true, vs.room.lost)) {
        onEvents(endRun(game), { mode: game.mode, timer: game.timer }); // the opponent is gone: end my race here
        return;
      }
    }
    if (input.consumePressed("mute")) toggleMute();
    const actions = {
      up: input.isDown("up"),
      down: input.isDown("down"),
      use: input.consumePressed("use"),
      throw: firstThrow(),
    };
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
      const gv = ghostView();
      syncVersus(gv);
      renderer.draw(game, fxm, gv);
    },
  });

  // a hidden tab or a lost focus pauses a solo run. A race never pauses: a hidden tab stops my game (no frames)
  // and tells the opponent I am away; coming back carries on.
  function autoPause() {
    if (pauseAllowed(game.mode, Boolean(vs))) setPaused(game, true);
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
    vs?.dispatch({ type: "state", mine: raceSample() });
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

  // Space or Enter starts a run from the title screen; Enter retries from the result screen; Enter resumes a paused run.
  // While the how-to, the ranking board or the wardrobe is open only Enter and Esc act (they close it; in the how-to
  // Enter turns to the next page first, and ←/→ turn the pages), and Space starts nothing.
  // Keys typed into a text field (the nickname, the room code) are text: startsRun, opensHowto and the input actions
  // all skip text fields.
  // The room panel takes only Esc (leave); its buttons and fields handle the rest.
  window.addEventListener("keydown", (e) => {
    if (fullscreenKey(e)) {
      e.preventDefault();
      toggleFullscreen(document);
      return;
    }
    if (vsPanel) {
      if (!leavesVersus(e)) return;
      e.preventDefault();
      blip();
      leaveVersus();
      return;
    }
    if (rankingFrom) {
      if (!howtoKey(e)) return;
      e.preventDefault();
      blip();
      closeRanking();
      return;
    }
    if (howtoOpen) {
      // ←/→ only turn the pages; Enter is the right-hand button (다음 ▶, then 닫기 / 출근하기); Esc closes
      const turn = howtoTurn(e);
      if (turn) {
        e.preventDefault();
        ui.turnHowto(turn);
        return;
      }
      if (!howtoKey(e)) return;
      e.preventDefault();
      if (e.code === "Enter") ui.howtoForward();
      else {
        blip();
        closeHowto();
      }
      return;
    }
    if (wardrobeOpen) {
      if (!howtoKey(e)) return;
      e.preventDefault();
      blip();
      closeWardrobe();
      return;
    }
    if (game.paused && pauseAllowed(game.mode, Boolean(vs)) && resumesPause(e)) {
      e.preventDefault();
      setPaused(game, false);
      return;
    }
    if (opensHowto(e, game.mode)) {
      e.preventDefault();
      blip();
      openHowto("title");
      return;
    }
    if (opensWardrobe(e, game.mode)) {
      e.preventDefault();
      blip();
      openWardrobe();
      return;
    }
    if (!startsRun(e, game.mode, Boolean(vs))) return;
    e.preventDefault();
    if (game.mode === "title") startFromTitle();
    else begin();
  });

  boot();
  // leaving the page says bye; if the page comes back from the back/forward cache it starts clean on the title
  window.addEventListener("pagehide", () => {
    if (!vs) return;
    if (RACING.has(game.mode)) audio.cue([{ music: "title" }]);
    toTitle(game);
    leaveVersus();
  });

  if (new URLSearchParams(location.search).has("debug")) {
    window.__vs = () => vs;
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
