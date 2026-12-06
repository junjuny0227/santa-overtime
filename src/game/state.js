import { createWorld, stepWorld } from "./world.js";
import { buildCourse } from "./spawn.js";
import { STAGES, FINALE_DURATION } from "./stages.js";
import { newScore } from "./score.js";

export const COUNTDOWN = 3.1;
export const TRANSITION = 2.2;

export function createGame(seed) {
  return { seed, mode: "title", stageIndex: 0, score: newScore(), world: null, timer: 0, paused: false, cleared: false };
}

function setMode(g, mode) {
  g.mode = mode;
  g.timer = 0;
  return { type: "mode", mode, stageIndex: g.stageIndex };
}

function beginCountdown(g) {
  const stage = STAGES[g.stageIndex];
  g.world = createWorld(stage, buildCourse(stage, g.seed), g.score);
  return setMode(g, "countdown");
}

export function startGame(g) {
  g.score = newScore();
  g.stageIndex = 0;
  g.cleared = false;
  g.paused = false;
  return [beginCountdown(g)];
}

/** Back to the title from the result screen (leaving a versus room); nothing is running then. */
export function toTitle(g) {
  g.mode = "title";
  g.timer = 0;
  g.paused = false;
}

/** Ends a versus run on the spot (the opponent is gone): the result screen, not cleared, and no "gameover" cue. */
export function endRun(g) {
  if (g.mode !== "countdown" && g.mode !== "play" && g.mode !== "transition" && g.mode !== "finale") return [];
  g.cleared = false;
  g.paused = false;
  return [setMode(g, "result")];
}

export function setPaused(g, on) {
  g.paused = on;
}

export function stepGame(g, dt, actions = {}) {
  if (g.paused || g.mode === "title" || g.mode === "result") return [];
  const events = [];
  g.timer += dt;
  switch (g.mode) {
    case "countdown":
      if (g.timer >= COUNTDOWN) events.push(setMode(g, "play"));
      break;
    case "play":
      events.push(...stepWorld(g.world, dt, actions));
      if (g.score.hearts <= 0) {
        g.cleared = false;
        events.push({ type: "gameover" }, setMode(g, "result"));
      } else if (g.world.done) {
        events.push(setMode(g, g.stageIndex === STAGES.length - 1 ? "finale" : "transition"));
      }
      break;
    case "transition":
      if (g.timer >= TRANSITION) {
        g.stageIndex += 1;
        events.push(beginCountdown(g));
      }
      break;
    case "finale":
      if (g.timer >= FINALE_DURATION) {
        g.cleared = true;
        events.push(setMode(g, "result"));
      }
      break;
  }
  return events;
}
