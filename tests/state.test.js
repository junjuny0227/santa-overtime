import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, startGame, setPaused, endRun, stepGame, toTitle, COUNTDOWN, TRANSITION } from "../src/game/state.js";
import { STAGES, FINALE_DURATION } from "../src/game/stages.js";
import { createWorld } from "../src/game/world.js";

const DT = 1 / 120;
const modes = (events) => events.filter((e) => e.type === "mode").map((e) => `${e.mode}:${e.stageIndex}`);

test("constants", () => {
  assert.equal(COUNTDOWN, 3.1);
  assert.equal(TRANSITION, 2.2);
});

test("stepping in title returns [] and changes nothing", () => {
  const g = createGame(1225);
  assert.deepEqual(stepGame(g, DT, {}), []);
  assert.equal(g.mode, "title");
  assert.equal(g.timer, 0);
});

test("startGame returns the countdown mode event and builds the stage world", () => {
  const g = createGame(1225);
  const ev = startGame(g);
  assert.deepEqual(ev, [{ type: "mode", mode: "countdown", stageIndex: 0 }]);
  assert.equal(g.mode, "countdown");
  assert.ok(g.world);
  assert.equal(g.world.score, g.score);
});

test("a full run with no input reaches a cleared result with the expected mode sequence", () => {
  const g = createGame(1225);
  const all = [...startGame(g)];
  // this test is about the mode flow, not dodging; cocoa caps hearts at 3, so keep them topped up every step
  g.score.hearts = 99;
  const total = 3 * (COUNTDOWN + 90) + 2 * TRANSITION + FINALE_DURATION + 0.1;
  for (let i = 0; i < Math.ceil(total / DT); i++) {
    g.score.hearts = 99;
    all.push(...stepGame(g, DT));
  }
  assert.equal(g.mode, "result");
  assert.equal(g.cleared, true);
  assert.deepEqual(modes(all), [
    "countdown:0", "play:0", "transition:0",
    "countdown:1", "play:1", "transition:1",
    "countdown:2", "play:2", "finale:2",
    "result:2",
  ]);
  assert.ok(!all.some((e) => e.type === "gameover"));
});

test("the world is not stepped during the countdown", () => {
  const g = createGame(1225);
  startGame(g);
  for (let i = 0; i < 120; i++) stepGame(g, DT);
  assert.equal(g.world.t, 0);
});

test("hearts reaching 0 in play ends the run with gameover", () => {
  const g = createGame(1225);
  startGame(g);
  for (let i = 0; i < Math.ceil((COUNTDOWN + 0.1) / DT) && g.mode !== "play"; i++) stepGame(g, DT);
  assert.equal(g.mode, "play");
  g.score.hearts = 0;
  const ev = stepGame(g, DT, {});
  assert.equal(g.mode, "result");
  assert.equal(g.cleared, false);
  const types = ev.map((e) => e.type);
  assert.ok(types.indexOf("gameover") >= 0 && types.indexOf("gameover") < types.indexOf("mode"));
});

test("a crow hit at 1 heart ends the run", () => {
  const g = createGame(1225);
  startGame(g);
  while (g.mode !== "play") stepGame(g, DT);
  g.score.hearts = 1;
  const lane = g.world.sleigh.y + 8;
  g.world.crows.push({ x: 80, y: lane, lane, amp: 0, ph: 0 });
  const ev = [];
  for (let i = 0; i < 10 && g.mode === "play"; i++) ev.push(...stepGame(g, DT, {}));
  assert.equal(g.mode, "result");
  assert.equal(g.cleared, false);
  assert.ok(ev.some((e) => e.type === "gameover"));
});

test("paused: no change and no events", () => {
  const g = createGame(1225);
  startGame(g);
  while (g.mode !== "play") stepGame(g, DT);
  stepGame(g, 0.5, {});
  const { timer, mode } = g;
  setPaused(g, true);
  for (let i = 0; i < 10 / DT; i++) assert.deepEqual(stepGame(g, DT, {}), []);
  assert.equal(g.timer, timer);
  assert.equal(g.mode, mode);
  setPaused(g, false);
  stepGame(g, DT, {});
  assert.ok(g.timer > timer);
});

test("startGame from result fully resets the run", () => {
  const g = createGame(1225);
  startGame(g);
  const oldWorld = g.world;
  g.mode = "result";
  g.stageIndex = 2;
  g.cleared = true;
  g.score.score = 999;
  g.score.hearts = 0;
  startGame(g);
  assert.equal(g.mode, "countdown");
  assert.equal(g.stageIndex, 0);
  assert.equal(g.cleared, false);
  assert.equal(g.score.score, 0);
  assert.equal(g.score.hearts > 0, true);
  assert.notEqual(g.world, oldWorld);
  assert.equal(g.world.score, g.score);
});

test("toTitle puts a finished game back on the title (leaving a versus room)", () => {
  const g = createGame(1225);
  startGame(g);
  g.mode = "result";
  g.timer = 4;
  toTitle(g);
  assert.equal(g.mode, "title");
  assert.equal(g.timer, 0);
  assert.equal(g.paused, false);
  assert.deepEqual(stepGame(g, DT, {}), []);
});

test("endRun ends a racing run as not cleared, with no gameover event", () => {
  for (const mode of ["countdown", "play", "transition", "finale"]) {
    const g = createGame(1);
    g.mode = mode;
    g.cleared = true;
    g.paused = true;
    const events = endRun(g);
    assert.equal(g.mode, "result", mode);
    assert.equal(g.cleared, false, mode);
    assert.equal(g.paused, false, mode);
    assert.deepEqual(events.map((e) => e.type), ["mode"], mode);
    assert.equal(events[0].mode, "result");
  }
});

test("endRun does nothing from the title or the result", () => {
  for (const mode of ["title", "result"]) {
    const g = createGame(1);
    g.mode = mode;
    assert.deepEqual(endRun(g), []);
    assert.equal(g.mode, mode);
  }
});
