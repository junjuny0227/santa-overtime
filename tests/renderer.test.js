import { test } from "node:test";
import assert from "node:assert/strict";
import { createView } from "../src/render/renderer.js";
import { createFxManager } from "../src/render/fx.js";
import { createGame } from "../src/game/state.js";
import { STAGES } from "../src/game/stages.js";
import { newScore } from "../src/game/score.js";
import { createWorld, stepWorld } from "../src/game/world.js";
import { buildCourse } from "../src/game/spawn.js";
import { VIEW_W, VIEW_H } from "../src/config.js";

// The crow "!" for a low flock, drawn at the right edge, with or without a house right under it.
function drawWarning(houses, y = 105) {
  const game = createGame(1225);
  const flock = { t: 1, y: 105, wave: 6, birds: [{ dx: 0, dy: 0, ph: 0 }] };
  game.world = createWorld(STAGES[2], { houses, crows: [flock], gusts: [], cocoas: [] }, newScore());
  game.world.crowWarn = [{ y, at: 1 }];
  game.world.sleigh.y = 20;
  game.mode = "play";
  game.stageIndex = 2;
  const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
  createView().render(game, createFxManager(), 0, out);
  return out;
}

// The marker for a flock on lane 105: a 13x13 badge at (VIEW_W - 16, 99), its "!" stem in columns 5-7, rows 2-7, its dot
// in rows 9-10.
const BX = VIEW_W - 16, BY = 99;
const rgb = (out, x, y) => [...out.slice((y * VIEW_W + x) * 4, (y * VIEW_W + x) * 4 + 3)];
const white = ([r, g, b]) => Math.min(r, g, b) >= 240;
const red = ([r, g, b]) => r >= 200 && g < 100 && b < 100;
const darkRed = ([r, g, b]) => Math.max(r, g, b) < 100 && r > 2 * g && r > 2 * b;

test("the crow warning is a white ! in a red disc with a dark edge", () => {
  const out = drawWarning([]), at = (x, y) => rgb(out, x, y);
  for (let y = BY + 2; y <= BY + 7; y++) for (let x = BX + 5; x <= BX + 7; x++) assert.ok(white(at(x, y)), `stem ${x},${y}: ${at(x, y)}`);
  for (let y = BY + 9; y <= BY + 10; y++) for (let x = BX + 5; x <= BX + 7; x++) assert.ok(white(at(x, y)), `dot ${x},${y}: ${at(x, y)}`);
  for (const [x, y] of [[BX + 6, BY + 8], [BX + 3, BY + 5], [BX + 9, BY + 5], [BX + 2, BY + 9]]) assert.ok(red(at(x, y)), `fill ${x},${y}: ${at(x, y)}`);
  for (const [x, y] of [[BX, BY + 6], [BX + 12, BY + 6], [BX + 6, BY], [BX + 6, BY + 12]]) assert.ok(darkRed(at(x, y)), `edge ${x},${y}: ${at(x, y)}`);
});

test("a crow warning for a high lane stays below the HUD band", () => {
  const out = drawWarning([], 10), at = (x, y) => rgb(out, x, y);
  assert.ok(darkRed(at(BX + 6, 22)), `top edge on row 22: ${at(BX + 6, 22)}`);
  for (let y = 24; y <= 29; y++) assert.ok(white(at(BX + 6, y)), `stem ${y}`);
});

test("the crow warning is drawn at full strength over a house at the right edge", () => {
  const open = drawWarning([]), housed = drawWarning([{ x: 290, kind: 2, lit: false }]);
  // the badge's solid middle: its "!" and the red around it
  for (let y = BY + 2; y <= BY + 10; y++)
    for (let x = BX + 2; x <= BX + 10; x++) {
      const i = (y * VIEW_W + x) * 4;
      assert.deepEqual([...housed.slice(i, i + 3)], [...open.slice(i, i + 3)], `pixel ${x},${y}`);
    }
});

test("crows aimed at the sleigh draw at any time in every stage", () => {
  for (const [i, stage] of STAGES.entries()) {
    const game = createGame(1225);
    game.world = createWorld(stage, { ...buildCourse(stage, 1225), houses: [] }, newScore());
    game.mode = "play";
    game.stageIndex = i;
    const view = createView(), fx = createFxManager(), out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
    for (let n = 0; n < stage.duration * 20; n++) {
      game.world.invuln = Infinity;
      stepWorld(game.world, 1 / 20, {});
      if (game.world.crows.length) assert.doesNotThrow(() => view.render(game, fx, game.world.t, out), `stage ${stage.id} at ${game.world.t.toFixed(2)} s`);
    }
  }
});
