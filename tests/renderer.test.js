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
function drawWarning(houses) {
  const game = createGame(1225);
  const flock = { t: 1, y: 105, wave: 6, birds: [{ dx: 0, dy: 0, ph: 0 }] };
  game.world = createWorld(STAGES[2], { houses, crows: [flock], gusts: [], cocoas: [] }, newScore());
  game.world.crowWarn = [{ y: 105, at: 1 }];
  game.world.sleigh.y = 20;
  game.mode = "play";
  game.stageIndex = 2;
  const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
  createView().render(game, createFxManager(), 0, out);
  return out;
}

test("the crow warning is drawn at full strength over a house at the right edge", () => {
  const open = drawWarning([]), housed = drawWarning([{ x: 290, kind: 2, lit: false }]);
  // the "!" stem, rows 1-6 of the 7x13 marker at (VIEW_W - 11, 99)
  for (let y = 100; y <= 105; y++)
    for (let x = VIEW_W - 9; x <= VIEW_W - 7; x++) {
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
