import { TITLE, VIEW_W, VIEW_H, COURSE_SEED } from "./config.js";
import { fitScale } from "./scale.js";
import { createLoop } from "./loop.js";
import { createInput } from "./input.js";
import { createGame, startGame, setPaused, stepGame } from "./game/state.js";
import { createFxManager } from "./render/fx.js";
import { createRenderer, viewOf } from "./render/renderer.js";

document.title = TITLE;

const canvas = document.getElementById("game");
const overlay = document.getElementById("overlay");

function resize() {
  const k = fitScale(window.innerWidth, window.innerHeight);
  const w = VIEW_W * k, h = VIEW_H * k;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  overlay.style.width = `${w}px`;
  overlay.style.height = `${h}px`;
}
window.addEventListener("resize", resize);
resize();

const game = createGame(COURSE_SEED);
const input = createInput(window);
const fxm = createFxManager();
const renderer = createRenderer(canvas);

function step(dt) {
  if (input.consumePressed("pause") && game.mode !== "title" && game.mode !== "result") setPaused(game, !game.paused);
  const actions = { up: input.isDown("up"), down: input.isDown("down"), drop: input.consumePressed("drop") };
  if (game.paused) return;
  const shake = fxm.handle(stepGame(game, dt, actions), game);
  if (shake) renderer.shake(shake);
  fxm.update(dt);
}

const loop = createLoop({
  step,
  render() {
    fxm.setBackground(viewOf(game).stage.bg);
    renderer.draw(game, fxm);
  },
});

// a hidden tab or a lost focus pauses a run
function autoPause() {
  if (game.mode !== "title" && game.mode !== "result") setPaused(game, true);
}
window.addEventListener("blur", autoPause);
document.addEventListener("visibilitychange", () => document.hidden && autoPause());

// temporary until the title screen (Task 8): Enter starts a run
window.addEventListener("keydown", (e) => {
  if (e.code !== "Enter" || e.repeat || (game.mode !== "title" && game.mode !== "result")) return;
  fxm.handle(startGame(game), game);
});

if (new URLSearchParams(location.search).has("debug")) {
  window.__game = game;
  window.__fxm = fxm;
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
