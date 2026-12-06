import { test } from "node:test";
import assert from "node:assert/strict";
import { createView } from "../src/render/renderer.js";
import { createFxManager } from "../src/render/fx.js";
import { createGame, startGame, stepGame } from "../src/game/state.js";
import { VERSUS } from "../src/render/palette.js";
import { PALS } from "../src/render/sprites.js";
import { SLEIGH } from "../src/game/world.js";
import { VIEW_W, VIEW_H } from "../src/config.js";

function frame(ghost, mode = "play") {
  const game = createGame(1225);
  startGame(game);
  if (mode === "play") stepGame(game, 3.2);
  game.world.sleigh.y = 20;
  const out = new Uint8ClampedArray(VIEW_W * VIEW_H * 4);
  createView().render(game, createFxManager(), 0, out, ghost);
  return out;
}
const rgb = (out, x, y) => [...out.slice((y * VIEW_W + x) * 4, (y * VIEW_W + x) * 4 + 3)];
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

test("the two racers' colors are distinct and away from the gold, ice blue and red of the game", () => {
  assert.notEqual(VERSUS.host, VERSUS.guest);
  for (const c of [VERSUS.host, VERSUS.guest]) {
    const [r, g, b] = hexRgb(c);
    assert.ok(!(r > 200 && g > 150 && b < 120), `${c} is not gold`);
    assert.ok(!(r > 200 && g < 140), `${c} is not red`);
    assert.ok(!(b > 220 && g > 190 && r < 140), `${c} is not ice blue`);
  }
});

test("the ghost sleigh is drawn at the sleigh's x and its own height, with a flag in its color", () => {
  const none = frame(null), withGhost = frame({ y: 100, color: VERSUS.guest });
  let changed = 0, flag = 0;
  for (let y = 88; y < 120; y++)
    for (let x = SLEIGH.x - 2; x < SLEIGH.x + 34; x++) {
      const a = rgb(none, x, y), b = rgb(withGhost, x, y);
      if (a.join() !== b.join()) changed++;
      if (b.join() === hexRgb(VERSUS.guest).join()) flag++;
    }
  assert.ok(changed > 80, `ghost pixels: ${changed}`);
  assert.ok(flag >= 8, `flag pixels: ${flag}`);
  // nothing changes outside the ghost's box
  for (let y = 0; y < VIEW_H; y++)
    for (let x = 0; x < VIEW_W; x++) {
      if (y >= 86 && y < 122 && x >= SLEIGH.x - 2 && x < SLEIGH.x + 34) continue;
      assert.equal(rgb(none, x, y).join(), rgb(withGhost, x, y).join(), `${x},${y}`);
    }
});

test("the ghost is see-through: each of its pixels is half the sleigh's color, half the scene behind it", () => {
  const none = frame(null), withGhost = frame({ y: 100, color: VERSUS.host });
  const pal = Object.values(PALS.sleigh).map((c) => hexRgb(c));
  let blended = 0, same = 0;
  // inside the sleigh body rows (below the flag)
  for (let y = 104; y < 112; y++)
    for (let x = SLEIGH.x + 2; x < SLEIGH.x + 16; x++) {
      const a = rgb(none, x, y), b = rgb(withGhost, x, y);
      if (a.join() === b.join()) { same++; continue; }
      // b = (sleigh + scene) / 2, so 2b - scene is one of the sleigh's own colors
      const src = b.map((v, i) => 2 * v - a[i]);
      assert.ok(pal.some((c) => c.every((v, i) => Math.abs(v - src[i]) <= 3)), `${x},${y}: ${b} over ${a}`);
      blended++;
    }
  assert.ok(blended > 60, `blended pixels: ${blended}`);
  assert.ok(same < blended / 4, `no checker pattern: ${same} untouched vs ${blended}`);
});

test("my sleigh is drawn over the ghost", () => {
  const mine = frame(null), both = frame({ y: 20, color: VERSUS.host });
  // my sleigh's opaque body pixels look the same with a ghost under them
  let same = 0, total = 0;
  for (let y = 24; y < 34; y++)
    for (let x = SLEIGH.x + 4; x < SLEIGH.x + 16; x++) {
      total++;
      if (rgb(mine, x, y).join() === rgb(both, x, y).join()) same++;
    }
  assert.ok(same / total > 0.9, `${same}/${total}`);
});

test("the ghost wears the peer's look", () => {
  const plain = frame({ y: 100, color: VERSUS.host });
  const dflt = frame({ y: 100, color: VERSUS.host, look: { sleigh: "red", hat: "santa" } });
  const dressed = frame({ y: 100, color: VERSUS.host, look: { sleigh: "blue", hat: "crown" } });
  const junk = frame({ y: 100, color: VERSUS.host, look: { sleigh: "plaid", hat: 7 } });
  const diff = (a, b, y0, y1) => {
    let n = 0;
    for (let y = y0; y <= y1; y++) for (let x = SLEIGH.x; x < SLEIGH.x + 19; x++) if (rgb(a, x, y).join() !== rgb(b, x, y).join()) n++;
    return n;
  };
  assert.equal(diff(plain, dflt, 0, VIEW_H - 1), 0, "no look is the default look");
  assert.equal(diff(plain, junk, 0, VIEW_H - 1), 0, "an unknown look is drawn as the default");
  // top = 98: the hull at frame rows 10-14, the hat at rows 1-5
  assert.ok(diff(plain, dressed, 108, 112) >= 40, "blue hull");
  assert.ok(diff(plain, dressed, 99, 103) >= 8, "crown");
  // still half see-through: the hull is half the blue hull color, half the scene
  const none = frame(null);
  const [x, y] = [SLEIGH.x + 6, 98 + 12];
  const src = rgb(dressed, x, y).map((v, i) => 2 * v - rgb(none, x, y)[i]);
  assert.ok(src[2] > src[0] + 60, `a blue source color: ${src}`);
});
