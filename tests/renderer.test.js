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

// The marker for a flock on lane 105: a 23x23 ring at (VIEW_W - 25, 94), and inside it the 7x13 "!" at (+8, +5): its
// fill in columns 2-4, rows 1-6 (stem) and 10-11 (dot).
const RX = VIEW_W - 25, RY = 94, BX = RX + 8, BY = RY + 5;
const rgb = (out, x, y) => [...out.slice((y * VIEW_W + x) * 4, (y * VIEW_W + x) * 4 + 3)];
// the "!" is the palest, hottest red (RED[5]), the ring a bright coral (RED[4]), the edges dark red (RED[0])
const pale = ([r, g, b]) => r >= 240 && g >= 130 && g <= 210 && b < g && r - g >= 40;
const coral = ([r, g, b]) => r >= 220 && g >= 60 && g < 130 && b < 120;
const darkRed = ([r, g, b]) => Math.max(r, g, b) < 130 && r > 2 * g && r > 2 * b; // RED[0] lifted by the glow
const sky = (c) => !pale(c) && !coral(c) && !darkRed(c);

test("the crow warning is a pale hot-red ! inside a coral ring with dark edges, the sky showing between them", () => {
  const out = drawWarning([]), at = (x, y) => rgb(out, x, y);
  for (const [from, to] of [[1, 6], [10, 11]])
    for (let y = BY + from; y <= BY + to; y++) for (let x = BX + 2; x <= BX + 4; x++) assert.ok(pale(at(x, y)), `! fill ${x},${y}: ${at(x, y)}`);
  for (const [x, y] of [[BX + 1, BY + 3], [BX + 5, BY + 3], [BX + 3, BY], [BX + 3, BY + 7], [BX + 3, BY + 9]]) assert.ok(darkRed(at(x, y)), `! outline ${x},${y}: ${at(x, y)}`);
  assert.ok(sky(at(BX + 3, BY + 8)), "a gap between stem and dot");
  // the ring at its four sides: the dark edge outside, red inside it, then sky
  for (const [ex, ey, rx, ry, gx, gy] of [
    [RX, RY + 11, RX + 1, RY + 11, RX + 4, RY + 11],
    [RX + 22, RY + 11, RX + 21, RY + 11, RX + 18, RY + 11],
    [RX + 11, RY, RX + 11, RY + 1, RX + 11, RY + 3],
    [RX + 11, RY + 22, RX + 11, RY + 21, RX + 11, RY + 19],
  ]) {
    assert.ok(darkRed(at(ex, ey)), `ring edge ${ex},${ey}: ${at(ex, ey)}`);
    assert.ok(coral(at(rx, ry)), `ring ${rx},${ry}: ${at(rx, ry)}`);
    assert.ok(sky(at(gx, gy)), `sky inside the ring ${gx},${gy}: ${at(gx, gy)}`);
  }
});

test("a crow warning for a high lane stays below the HUD band", () => {
  const out = drawWarning([], 10), at = (x, y) => rgb(out, x, y);
  assert.ok(darkRed(at(RX + 11, 22)), `ring top edge on row 22: ${at(RX + 11, 22)}`);
  for (let y = 28; y <= 33; y++) assert.ok(pale(at(BX + 3, y)), `stem ${y}: ${at(BX + 3, y)}`);
});

test("the crow warning is drawn at full strength over a house at the right edge", () => {
  const open = drawWarning([]), housed = drawWarning([{ x: 290, kind: 2, lit: false }]);
  // the "!" and the ring's left and right sides
  const marker = [];
  for (let y = BY; y < BY + 13; y++) for (let x = BX + 1; x <= BX + 5; x++) marker.push([x, y]);
  for (let y = RY + 8; y <= RY + 14; y++) marker.push([RX, y], [RX + 1, y], [RX + 2, y], [RX + 20, y], [RX + 21, y], [RX + 22, y]);
  for (const [x, y] of marker) {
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

// A delivered house: a small red present with a white ribbon on the snow by its door, and nothing else changes.
function drawHouse(delivered, kind = 1) {
  const game = createGame(1225);
  const house = { x: 100, kind, lit: false };
  game.world = createWorld(STAGES[0], { houses: [house], crows: [], gusts: [], cocoas: [] }, newScore());
  game.world.sleigh.y = 20;
  if (delivered) game.world.delivered.add(house);
  game.mode = "play";
  const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
  createView().render(game, createFxManager(), 0, out);
  return out;
}

test("a delivered house gets a small red present by its door, inside its own footprint near the ground", () => {
  for (const kind of [0, 1, 2]) {
    const a = drawHouse(false, kind), b = drawHouse(true, kind), diff = [];
    for (let y = 0; y < VIEW_H; y++) for (let x = 0; x < VIEW_W; x++) if (rgb(a, x, y).join() !== rgb(b, x, y).join()) diff.push([x, y]);
    assert.ok(diff.length >= 10 && diff.length <= 25, `kind ${kind}: ${diff.length} px changed`);
    for (const [x, y] of diff) assert.ok(x >= 100 && x < 100 + 48 && y >= 150 && y < 160, `kind ${kind}: changed ${x},${y}`);
    const cols = diff.map(([x, y]) => rgb(b, x, y));
    assert.ok(cols.some(([r, g, bl]) => r > 180 && g < 110 && bl < 110), `kind ${kind}: red box`);
    assert.ok(cols.some(([r, g, bl]) => Math.min(r, g, bl) > 220), `kind ${kind}: white ribbon`);
  }
});
