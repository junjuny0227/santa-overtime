// Draws the game into a 320x180 pixelfx frame and puts it on the canvas.
import { createFrame, clearFrame, composite, painterFor, hex, mix, rand, Rng } from "../../vendor/pixelfx/core/index.js";
import { VIEW_W, VIEW_H, GROUND_Y } from "../config.js";
import { STAGES } from "../game/stages.js";
import { SLEIGH, GUST_WARN, CROW, screenX } from "../game/world.js";
import { HOUSE_KINDS } from "../game/houses.js";
import { multiplier, MAX_HEARTS } from "../game/score.js";
import { TRANSITION } from "../game/state.js";
import { XMAS, SKIES } from "./palette.js";
import { SLEIGH_FRAMES, SLEIGH_LOOKS, SLEIGH_HULLS, SLEIGH_OFFSET, HOUSES, HOUSE_CHIMNEY_H, GIFT_ART, BUBBLE, BUBBLE_PAL, PRESENT, COCOA, CROW_FRAMES, TREE, HEART, PALS, ITEM_SPRITES, ITEM_ICONS, ITEM_TINT } from "./sprites.js";
import { ITEM_KINDS, ITEM_DUR } from "../game/items.js";
import { cleanLook } from "../game/cosmetics.js";

const H = (list) => list.map(hex);
const RED = H(XMAS.red), GREEN = H(XMAS.green), GOLD = H(XMAS.gold), SNOW = H(XMAS.snow);
const INK = hex("#0b0a14");
const WARM = hex("#ffb84a");
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const SHAKE_PX = 2;
// the star iris is shut from about here: swap to the next stage's scenery behind it
const IRIS_SHUT = 1.07;

// ---- per-stage scenery: far layer at 0.3x scroll, near layer at 0.6x
const dimTree = (k, tint) =>
  Object.fromEntries(Object.entries(PALS.tree).map(([ch, c]) => [ch, mix(hex(c), hex(tint), k)]));
const SCENES = {
  snow: {
    far: { kind: "hills", base: 126, body: hex("#1b2244"), crest: hex("#3e4c80"), village: true },
    near: { base: 146, body: hex("#243058"), crest: hex("#7084b8"), trees: 0.6, tree: dimTree(0.3, "#1b2244") },
    ground: hex("#dce8f6"),
  },
  blizzard: {
    far: { kind: "pines", base: 136, body: hex("#222a3c"), crest: hex("#3a465c") },
    near: { base: 148, body: hex("#2a3448"), crest: hex("#76869e"), trees: 0.8, tree: dimTree(0.35, "#2a3448") },
    ground: hex("#cdd8e6"),
  },
  aurora: {
    far: { kind: "peaks", base: 138, body: hex("#0c1e28"), crest: hex("#2c5a66"), cap: hex("#8cc4cc") },
    near: { base: 150, body: hex("#133040"), crest: hex("#5a9aac"), trees: 0.18, tree: dimTree(0.4, "#0c1e28") },
    ground: hex("#d6eef2"),
  },
};

function buildSky(name) {
  const C = H(SKIES[name]);
  const out = new Uint32Array(VIEW_W * VIEW_H);
  for (let y = 0; y < VIEW_H; y++)
    for (let x = 0; x < VIEW_W; x++) {
      const t = Math.min(1, y / 150), step = Math.min(C.length - 1, (t * (C.length - 1) + BAYER[((y & 3) << 2) | (x & 3)] / 16) | 0);
      let c = C[step];
      const r = rand(x, y, 31);
      if (name === "snow" && y < 120 && r > 0.993) c = mix(c, hex("#e6e2ff"), 0.3 + (r - 0.993) * 90);
      out[y * VIEW_W + x] = c;
    }
  return out;
}

// a big pale moon with a soft halo, high on the left
function drawMoon(p) {
  const mx = 62, my = 36;
  p.glow(mx, my, 46, hex("#8a86c0"), 0.35);
  p.circle(mx, my, 10.5, (d, a) => (d > 0.55 && Math.cos(a - 0.8) > 0.35 ? hex("#e4dcc4") : hex("#fbf6e2")));
  for (const [x, y, r] of [[-3, -3, 1.6], [3, 2, 2.2], [-2, 4, 1]]) p.circle(mx + x, my + y, r, hex("#e2d8be"));
}

// heights of the far and near silhouettes at a world column
function farHeight(kind, x) {
  if (kind === "peaks") {
    const saw = (p, a) => a * (1 - 2 * Math.abs(((x / p) % 1 + 1) % 1 - 0.5));
    return saw(97, 34) + saw(41, 12) + saw(23, 4);
  }
  if (kind === "pines") return 6 + 3 * Math.sin(x / 40);
  return 10 + 7 * Math.sin(x / 61 + 1) + 4 * Math.sin(x / 23);
}

function drawFar(p, sc, off) {
  const f = sc.far;
  for (let sx = 0; sx < VIEW_W; sx++) {
    const wx = sx + off, h = farHeight(f.kind, wx), top = Math.round(f.base - h);
    p.rect(sx, top, 1, GROUND_Y - top, f.body);
    if (f.kind === "peaks") {
      // snow caps on the high ground, a lit edge on the left faces
      const dh = farHeight(f.kind, wx + 1) - h;
      if (h > 26) p.rect(sx, top, 1, Math.round((h - 26) * 0.8) + 1, f.cap);
      else p.rect(sx, top, 1, 1, dh > 0 ? f.crest : f.body);
    } else p.rect(sx, top, 1, 1, f.crest);
  }
  if (f.kind === "pines") {
    // a dense band of little firs
    const cell = 7, i0 = Math.floor(off / cell) - 2;
    for (let i = i0; i < i0 + VIEW_W / cell + 4; i++) {
      const sx = i * cell + rand(i, 3) * 4 - off, h = 10 + Math.floor(rand(i, 4) * 14), base = Math.round(f.base - farHeight("pines", i * cell)) + 1;
      for (let j = 0; j < h; j++) {
        const half = Math.floor((j * 4) / h + 0.5) + (j > h * 0.6 ? 1 : 0);
        p.rect(Math.round(sx) - half, base - h + j, half * 2 + 1, 1, j < 2 ? f.crest : f.body);
      }
    }
  }
  if (f.village) {
    // a far village on the hills: little roofs with a lit window or two
    const cell = 38, i0 = Math.floor(off / cell) - 1;
    for (let i = i0; i < i0 + VIEW_W / cell + 3; i++) {
      if (rand(i, 9) < 0.35) continue;
      const wx = i * cell + Math.floor(rand(i, 10) * 20), sx = Math.round(wx - off), base = Math.round(f.base - farHeight("hills", wx)) + 2;
      const w = 7 + Math.floor(rand(i, 11) * 4);
      p.rect(sx, base - 5, w, 5, hex("#141a36"));
      for (let j = 0; j < 3; j++) p.rect(sx + j - 1, base - 6 - j, w - j * 2 + 2, 1, j === 0 ? hex("#5a6a9c") : hex("#8a9ac8"));
      p.rect(sx + 2, base - 3, 1, 1, rand(i, 12) < 0.6 ? WARM : hex("#26305a"));
      if (w > 8) p.rect(sx + w - 3, base - 3, 1, 1, WARM);
    }
  }
}

function drawNear(p, sc, off) {
  const n = sc.near;
  const nh = (x) => 3 * Math.sin(x / 37) + 2 * Math.sin(x / 13 + 2);
  for (let sx = 0; sx < VIEW_W; sx++) {
    const top = Math.round(n.base - nh(sx + off));
    p.rect(sx, top, 1, GROUND_Y - top, n.body);
    p.rect(sx, top, 1, 1, n.crest);
  }
  const cell = 26, i0 = Math.floor(off / cell) - 1;
  for (let i = i0; i < i0 + VIEW_W / cell + 3; i++) {
    if (rand(i, 21) > n.trees) continue;
    const wx = i * cell + Math.floor(rand(i, 22) * 14), sx = Math.round(wx - off);
    p.sprite(TREE, n.tree, sx - 6, Math.round(n.base - nh(wx)) - TREE.length + 3);
  }
}

function drawGround(p, sc, off, t) {
  const top = (x) => GROUND_Y - 1 + Math.round(1.2 * Math.sin(x / 9) + Math.sin(x / 4.3));
  for (let sx = 0; sx < VIEW_W; sx++) {
    const wx = sx + off, y0 = Math.min(GROUND_Y, top(wx));
    for (let y = y0; y < VIEW_H; y++) {
      const d = y - y0, b = BAYER[((y & 3) << 2) | (wx & 3)] / 16;
      p.px(sx, y, d === 0 ? SNOW[5] : d < 3 ? sc.ground : d + b * 4 < 11 ? SNOW[3] : SNOW[2]);
    }
    // glints that twinkle on the crust
    const r = rand(Math.floor(wx), 5);
    if (r > 0.96 && Math.sin(t * 3 + r * 40) > 0.3) p.px(sx, y0 + 2 + Math.floor(r * 50) % 6, SNOW[5]);
  }
}

// ---- chimney smoke: a stateless stream of translucent puffs, a pure function of the world clock
const SMOKE = { puffs: 10, period: 4, rise: 30, body: hex("#959eba"), cap: hex("#f2f4fc") };
const frac = (x) => x - Math.floor(x);

function drawSmoke(p, x, top, t, seed, strength) {
  for (let i = 0; i < SMOKE.puffs; i++) {
    const a = frac(t / SMOKE.period + i / SMOKE.puffs + seed);
    const px = x + Math.sin(a * 5 + seed * 9 + i * 2.1) * 1.5 - a * a * 10;
    const py = top - 3 - a * SMOKE.rise;
    const r = 2 + a * 3.8;
    const alpha = Math.min(1, a / 0.04) * Math.pow(1 - a, 1.4) * strength;
    p.disc(px, py, r, SMOKE.body, alpha);
    p.disc(px - r * 0.25, py - r * 0.3, r * 0.55, SMOKE.cap, alpha * 0.7);
  }
}

// ---- wind: a gust is telegraphed by air streaming in from the right and curling the way it will push,
// then shown as hard slanted streaks and driven snow. All a pure function of the world clock.
// Ice cyan, not the weather's grey-white, with a dark step on the trailing side so it reads on every sky.
const WIND = { hi: hex("#f4fdff"), mid: hex("#9fe2ff"), dim: hex("#5a92c4"), edge: hex("#141c3c") };
const HUD_BOTTOM = 22;
// streams travel x0 -> x0 - run, ending just ahead of the deer; each one's head flicks hook px the push way
const WARN = { lines: 9, base: 5, x0: 326, run: 220, curl: 10, hook: 6, hookLen: 12 };
const GUST = { streaks: 15, flecks: 18, slope: 0.2, band: 30 };
// two fat chevrons pointing up (flipY for down), 9 x 12
const CHEVRON = [
  "....o....",
  "...owo...",
  "..owwwo..",
  ".owwowwo.",
  "owwo.owwo",
  "owo.o.owo",
  ".o.owo.o.",
  "..owwwo..",
  ".owwowwo.",
  "owwo.owwo",
  "owo...owo",
  ".o.....o.",
];
const CHEVRON_PAL = { w: WIND.hi, o: WIND.edge };

// one pixel of a wind line: its color, with a dark step on the side it trails (opposite the push)
// (thick: a second, ice row on the leading side)
function windPx(p, x, y, c, dir, pass, thick = false) {
  if (y > GROUND_Y - 6) return;
  if (pass === 0) {
    if (y - dir >= HUD_BOTTOM) p.px(x, y - dir, WIND.edge);
  } else {
    if (y >= HUD_BOTTOM) p.px(x, y, c);
    if (thick && y + dir >= HUD_BOTTOM) p.px(x, y + dir, WIND.mid);
  }
}
// along a line of len pixels, j from the head: a white head, an ice body, a dim dashed tail
function windColor(j, len, hot) {
  if (j < (hot ? 6 : 2)) return WIND.hi;
  if (j < len * 0.55) return WIND.mid;
  if (j < len * 0.8 || j % 3 === 0) return WIND.dim;
  return 0;
}

function drawGustWarn(p, gw, t, cy) {
  const k = Math.min(1, Math.max(0, 1 - (gw.at - t) / GUST_WARN)); // 0 at warning start, 1 as the gust hits
  const n = WARN.base + Math.round(k * (WARN.lines - WARN.base)), len = 38 + k * 28, hot = k > 0.4;
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < n; i++) {
      const life = 0.55 + rand(i, 71) * 0.2, a = frac(t / life + rand(i, 72));
      const y0 = cy - 14 + ((i * 5 + Math.floor(rand(i, 73) * 4)) % 29); // spread over the sleigh's band
      for (let j = 0; j < len; j++) {
        const q = a - j / WARN.run;
        if (q < 0) break;
        const c = windColor(j, len, hot);
        if (!c || (j === 0 && a > 0.96)) continue;
        const h = Math.max(0, 1 - j / WARN.hookLen);
        windPx(p, WARN.x0 - q * WARN.run, y0 + gw.dir * (WARN.curl * q * q * q + WARN.hook * h * h), c, gw.dir, pass);
      }
    }
}

// in the sleigh's own column: above it for an upward push, below it for a downward one, out of the
// incoming lane; dimmed where it would sit over a house or chimney
function drawChevron(p, w, t) {
  const gw = w.gustWarn, ph = frac(t * 4);
  if (ph > 0.65) return; // blink 4 times a second
  const top = Math.round(w.sleigh.y) + SLEIGH_OFFSET[1], H = CHEVRON.length;
  const at = gw.dir < 0 ? top - H - 2 : top + SLEIGH_FRAMES[0].length + 1;
  const y = Math.min(GROUND_Y - H - 2, Math.max(HUD_BOTTOM, at + (ph > 0.3 ? 2 * gw.dir : 0))); // nudge the push way
  const x = SLEIGH.x + 8;
  let a = 1;
  for (const house of w.course.houses) {
    const sx = screenX(w, house.x), kind = HOUSE_KINDS[house.kind];
    if (x + 9 > sx && x < sx + kind.w && y + H > GROUND_Y - kind.h - HOUSE_CHIMNEY_H) a = 0.45;
  }
  p.glow(x + 4, y + 6, 10, WIND.mid, 0.3 * a);
  p.sprite(CHEVRON, CHEVRON_PAL, x, y, { flipY: gw.dir > 0, a });
}

function drawGust(p, g, t, cy) {
  const e = t - g.from, k = Math.min(1, (g.until - t) / 0.3); // full strength at once, thinning in the last 0.3 s
  const hit = e < 0.12; // a hot first beat as the shove lands
  const n = Math.round(GUST.streaks * (0.4 + 0.6 * k));
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < n; i++) {
      const speed = 560 + rand(i, 81) * 240, len = (hit ? 60 : 34) + rand(i, 82) * 30;
      const off = -GUST.band + ((i * 7 + Math.floor(rand(i, 83) * 5)) % (GUST.band * 2));
      const x0 = 330 - frac((e * speed) / 440 + rand(i, 84)) * 440; // the head, moving left
      for (let j = 0; j < len; j++) {
        const x = x0 + j, c = windColor(j, len, hit);
        if (c) windPx(p, x, cy + off + g.dir * GUST.slope * (SLEIGH.x + 16 - x), c, g.dir, pass, j < len * 0.35);
      }
    }
    for (let i = 0; i < GUST.flecks; i++) {
      const speed = 420 + rand(i, 91) * 200, off = (rand(i, 92) * 2 - 1) * (GUST.band + 8);
      const x = Math.round(330 - frac((e * speed) / 440 + rand(i, 93)) * 440);
      const y = Math.round(cy + off + g.dir * GUST.slope * 1.8 * (SLEIGH.x + 16 - x));
      windPx(p, x, y, WIND.hi, g.dir, pass);
      windPx(p, x + 1, y, WIND.hi, g.dir, pass);
      windPx(p, x + 2, y - g.dir, WIND.mid, g.dir, pass);
    }
  }
}

// ---- crows: a blinking red "!" in a red ring at the right edge on the incoming flock's lane. The "!" keeps its
// outlined shape (a straight stem, a gap, a dot); the ring has a dark outer edge so it reads on every sky, and the sky
// shows between the ring and the "!".
const BANG = [
  ".ooooo.",
  ".owwwo.",
  ".owwwo.",
  ".owwwo.",
  ".owwwo.",
  ".owwwo.",
  ".owwwo.",
  ".ooooo.",
  ".......",
  ".ooooo.",
  ".owwwo.",
  ".owwwo.",
  ".ooooo.",
];
// a 23x23 ring, 2 px of red inside a 1 px dark edge, symmetric in all eight octants
const RING = [
  "........ooooooo........",
  "......oorrrrrrroo......",
  ".....orrrrrrrrrrro.....",
  "...oorrr.......rrroo...",
  "...orr...........rro...",
  "..orr.............rro..",
  ".orr...............rro.",
  ".orr...............rro.",
  "orr.................rro",
  "orr.................rro",
  "orr.................rro",
  "orr.................rro",
  "orr.................rro",
  "orr.................rro",
  "orr.................rro",
  ".orr...............rro.",
  ".orr...............rro.",
  "..orr.............rro..",
  "...orr...........rro...",
  "...oorrr.......rrroo...",
  ".....orrrrrrrrrrro.....",
  "......oorrrrrrroo......",
  "........ooooooo........",
];
const BANG_PAL = { o: RED[0], w: RED[5] };
const RING_PAL = { o: RED[0], r: RED[4] };
const RING_X = VIEW_W - RING.length - 2;
const FLAP = [0, 1, 2, 1];

// always at full strength, even over a house or chimney: it is the only warning of a real hazard
function drawCrowWarn(p, cw, t) {
  if (frac(t * 4) > 0.65) return; // blink 4 times a second, like the gust chevron
  const D = RING.length, y = Math.min(GROUND_Y - D - 2, Math.max(HUD_BOTTOM, Math.round(cw.y) - (D >> 1)));
  p.glow(RING_X + (D >> 1), y + (D >> 1), 13, RED[4], 0.35);
  p.sprite(RING, RING_PAL, RING_X, y);
  p.sprite(BANG, BANG_PAL, RING_X + ((D - BANG[0].length) >> 1), y + ((D - BANG.length) >> 1));
}

function drawCrow(p, c, t) {
  const art = CROW_FRAMES[FLAP[Math.floor(t * 10 + c.ph * 2) % 4]];
  p.glow(c.x, c.y, 10, WIND.dim, 0.38);
  p.sprite(art, PALS.crow, Math.round(c.x - CROW.w / 2), Math.round(c.y - art.length / 2));
}

// ---- what to show: during the second half of a transition the next stage's (empty) scenery is up
// the HUD box for the held item, right of the hearts: ink edge included; the effect bars hang under it
export const ITEM_SLOT = { x: 36, y: 3, w: 12, h: 12 };

export function viewOf(game) {
  if (game.mode === "transition" && game.timer >= IRIS_SHUT && game.timer < TRANSITION && game.stageIndex + 1 < STAGES.length)
    return { stage: STAGES[game.stageIndex + 1], world: null, sleighY: 60, scroll: 0, t: 0 };
  const w = game.world;
  if (!w || game.mode === "title") return { stage: STAGES[game.stageIndex], world: null, sleighY: null, scroll: 0, t: 0 };
  return { stage: w.stage, world: w, sleighY: w.sleigh.y, scroll: w.stage.scroll * w.t, t: w.t };
}

export function drawScene(frame, game, fxm, state, ghost = null) {
  const v = viewOf(game), sc = SCENES[v.stage.bg], w = v.world;
  frame.ox = -state.dx;
  frame.oy = -state.dy;
  let p = painterFor(frame);
  if (v.stage.bg === "snow") drawMoon(p);
  drawFar(p, sc, v.scroll * 0.3);
  drawNear(p, sc, v.scroll * 0.6);
  drawGround(p, sc, v.scroll, state.clock);
  fxm.draw(frame, "back");
  p = painterFor(frame);

  // wind only in play: the world clock stops at the stage end, and frozen wind would hang in the air
  const windy = w && game.mode === "play";
  if (w) {
    const cy = w.sleigh.y + 7;
    if (windy && w.gustWarn) drawGustWarn(p, w.gustWarn, v.t, cy);
    if (windy && w.gust) drawGust(p, w.gust, v.t, cy);
    for (const house of w.course.houses) {
      const sx = Math.round(screenX(w, house.x)), kind = HOUSE_KINDS[house.kind];
      if (sx > VIEW_W + 4 || sx + kind.w < -4) continue;
      const top = GROUND_Y - kind.h - HOUSE_CHIMNEY_H, art = HOUSES[house.kind];
      // the red nose lights every house, as it scores them (see stepWorld)
      const lit = house.lit || w.effects.nose > 0;
      p.sprite(lit ? art.lit : art.dark, PALS.houses[house.kind], sx, top);
      drawSmoke(p, sx + kind.cx + 4, top, v.t, frac(house.x * 0.0137), lit ? 0.7 : 0.34);
      if (lit) {
        for (const [wx, wy] of art.windows) p.glow(sx + wx, top + wy, 13, WARM, 0.32);
        p.glow(sx + kind.w / 2, GROUND_Y + 3, 22, WARM, 0.16);
      }
      // delivered: a present on the snow just right of the door (none for a wrong gift: that is no success)
      if (w.delivered.has(house)) {
        if (!w.wrong.has(house)) p.sprite(PRESENT, PALS.present, sx + art.doorRight + 1, GROUND_Y - PRESENT.length - 1);
      }
      // not yet: its order in a bubble just above the chimney, its tail pointing at the opening
      else if (house.order) drawBubble(p, house.order, sx + kind.cx, top - BUBBLE.length - 2);
    }
    // after the houses, under the gifts and hazards so nothing the player must see is hidden
    if (windy && w.gustWarn) drawChevron(p, w, v.t);
    for (const g of w.gifts) {
      const gift = GIFT_ART[g.kind];
      p.sprite(gift.art, gift.pal, Math.round(g.x), Math.round(g.y));
      // the magnet's pull: a twinkle riding the gift
      if (w.effects.magnet > 0) {
        const a = 0.5 + 0.5 * Math.sin(v.t * 14 + g.y * 0.3);
        p.glow(g.x + 3, g.y + 3, 7, SNOW[5], 0.2 * a);
        p.dot(g.x + 3 + 5 * Math.sin(v.t * 9), g.y + 3 + 5 * Math.cos(v.t * 9), SNOW[5], a);
      }
    }
    for (const c of w.cocoas) {
      p.glow(c.x + 4, c.y + 4, 9, WARM, 0.25 + 0.1 * Math.sin(v.t * 6));
      p.sprite(COCOA, PALS.cocoa, Math.round(c.x), Math.round(c.y));
    }
    // a pickup is half see-through while the slot is full, so it reads as not collectable
    for (const it of w.items) {
      p.glow(it.x + 4, it.y + 4, 9, hex(ITEM_TINT[it.kind][4]), (game.score.item ? 0.12 : 0.25) + 0.1 * Math.sin(v.t * 6));
      if (game.score.item) drawItemSprite(p, it.kind, Math.round(it.x), Math.round(it.y), 0.5);
      else p.sprite(ITEM_SPRITES[it.kind], PALS.items[it.kind], Math.round(it.x), Math.round(it.y));
    }
    for (const c of w.crows) drawCrow(p, c, v.t);
    // over the crows, so the lead bird slides out from behind it
    if (windy) for (const cw of w.crowWarn) drawCrowWarn(p, cw, v.t);
  }

  // the opponent's sleigh (versus): behind mine, only over the current stage's own scenery
  if (ghost && w && (game.mode === "countdown" || game.mode === "play")) drawGhost(p, ghost);
  if (v.sleighY !== null) drawSleigh(p, v, state, w ? game.score.held : null, cleanLook(game.look));
  fxm.draw(frame, "front");

  frame.ox = frame.oy = 0;
  p = painterFor(frame);
  if (w && game.mode !== "result") drawHud(p, game, w);
}

function drawItemSprite(p, kind, x, y, a) {
  ITEM_SPRITES[kind].forEach((row, r) => {
    for (let q = 0; q < row.length; q++) if (row[q] !== ".") p.blend(x + q, y + r, hex(PALS.items[kind][row[q]]), a);
  });
}

function drawBubble(p, order, x, y) {
  p.sprite(BUBBLE, BUBBLE_PAL, x, y);
  p.sprite(GIFT_ART[order].art, GIFT_ART[order].pal, x + 1, y + 1);
}

function drawSleigh(p, v, state, held, look) {
  const y = v.sleighY, vy = state.prevY === null ? 0 : y - state.prevY;
  state.prevY = y;
  if (v.world && v.world.invuln > 0 && Math.floor(v.world.invuln * 12) % 2) return;
  const gust = v.world?.gust;
  const frame = gust ? (gust.dir < 0 ? 1 : 2) : vy < -0.05 ? 1 : vy > 0.05 ? 2 : 0;
  const x = SLEIGH.x + SLEIGH_OFFSET[0], top = Math.round(y) + SLEIGH_OFFSET[1];
  const fx = v.world?.effects, art = SLEIGH_LOOKS[look.hat][frame];
  // a trail of gold dust off the runners, twice as long and thick with the drink
  const dust = fx?.drink > 0 ? 14 : 8, reach = fx?.drink > 0 ? 60 : 30;
  for (let k = 0; k < dust; k++) {
    const age = (state.clock * 3 + k / dust) % 1, sx = x + 2 - age * reach - (k % 3) * 2, sy = top + 15 + age * 6 + Math.sin(k * 7 + state.clock * 5);
    p.dot(sx, sy, age < 0.4 ? GOLD[5] : GOLD[3], 1 - age);
  }
  p.glow(x + 9, top + 15, 10, GOLD[4], 0.18);
  if (fx?.scarf > 0) drawOutline(p, art, x, top, GREEN[5], 0.45 + 0.15 * Math.sin(state.clock * 8));
  p.sprite(art, sleighPal(look.sleigh), x, top);
  // the reindeer's nose lights up (its row follows the reindeer's tilt)
  if (fx?.nose > 0) {
    const ny = top + 6 + [0, -2, 2][frame], a = 0.75 + 0.25 * Math.sin(state.clock * 10);
    p.glow(x + 31.5, ny + 0.5, 9, RED[4], 0.55 * a);
    p.rect(x + 31, ny, 1, 1, RED[5]);
  }
  // the gift in hand (Q swaps it), on top of the sack at the back of the sleigh, in a pale rim so dark coal reads on
  // every sky
  if (held) {
    const gx = SLEIGH.x + 2, gy = Math.round(y) - 6;
    drawOutline(p, GIFT_ART[held].art, gx, gy, SNOW[4], 0.8);
    p.sprite(GIFT_ART[held].art, GIFT_ART[held].pal, gx, gy);
  }
}

// a 1 px halo around a sprite's shape: the empty cells that touch a filled one
function drawOutline(p, art, x, y, c, a) {
  const solid = (r, q) => art[r]?.[q] !== undefined && art[r][q] !== ".";
  for (let r = -1; r <= art.length; r++)
    for (let q = -1; q <= art[0].length; q++)
      if (!solid(r, q) && (solid(r - 1, q) || solid(r + 1, q) || solid(r, q - 1) || solid(r, q + 1))) p.blend(x + q, y + r, c, a);
}

// the sleigh's palette with the hull in the chosen color
const sleighPals = {};
const sleighPal = (color) => (sleighPals[color] ??= { ...PALS.sleigh, ...SLEIGH_HULLS[color] });

// half see-through (alpha-blended, not dithered), no dust or glow, in the opponent's sleigh color and hat (unknown
// ones as the default), and a little flag on a pole off the sack in the opponent's color
const GHOST_A = 0.5;
function drawGhost(p, ghost) {
  const x = SLEIGH.x + SLEIGH_OFFSET[0], top = Math.round(ghost.y) + SLEIGH_OFFSET[1], c = hex(ghost.color);
  const look = cleanLook(ghost.look), pal = sleighPal(look.sleigh);
  SLEIGH_LOOKS[look.hat][0].forEach((row, r) => {
    for (let q = 0; q < row.length; q++) {
      const ch = row[q];
      if (ch !== "." && ch !== " " && pal[ch] !== undefined) p.blend(x + q, top + r, hex(pal[ch]), GHOST_A);
    }
  });
  p.rect(x + 1, top - 4, 1, 9, INK);
  p.rect(x + 2, top - 4, 5, 3, c);
  p.rect(x + 2, top - 2, 5, 1, mix(c, INK, 0.45));
}

function drawItemSlot(p, held, effects) {
  const { x, y, w, h } = ITEM_SLOT;
  p.rect(x, y, w, h, INK);
  p.rect(x + 1, y + 1, w - 2, h - 2, hex("#1c2440"));
  if (held) p.sprite(ITEM_SPRITES[held], PALS.items[held], x + 2, y + 2);
  // one row per running effect: a 3 x 3 mark and a 1 px bar beside it, shrinking as it runs out
  let row = 0;
  for (const kind of ITEM_KINDS) {
    if (!(effects[kind] > 0)) continue;
    const top = y + h + 1 + row * 4;
    p.sprite(ITEM_ICONS[kind], PALS.items[kind], x, top);
    p.rect(x + 4, top + 1, Math.round((w - 4) * Math.min(1, effects[kind] / ITEM_DUR[kind])), 1, hex(ITEM_TINT[kind][4]));
    row++;
  }
}

function drawHud(p, game, w) {
  const s = game.score;
  for (let i = 0; i < MAX_HEARTS; i++) p.sprite(HEART, i < s.hearts ? PALS.heart : PALS.heartEmpty, 5 + i * 9, 5);
  p.text(String(s.score), VIEW_W - 5, 4, GOLD[4], { font: "big", align: "right", outline: INK });
  drawItemSlot(p, s.item, w.effects);
  const m = multiplier(s.streak) + (w.effects.drink > 0 ? 1 : 0); // the drink's extra step shows too
  if (m > 1) p.text(`x${m}`, VIEW_W - 5, 14, RED[4], { font: "big", align: "right", outline: INK });
  // stage progress: a track with a gold fill and a bright head
  const bx = 124, bw = 72, by = 7, k = Math.min(1, w.t / w.stage.duration), fill = Math.round(bw * k);
  p.text(`STAGE ${w.stage.id}`, bx - 4, 5, SNOW[4], { align: "right", outline: INK });
  p.rect(bx - 1, by - 1, bw + 2, 5, INK);
  p.rect(bx, by, bw, 3, hex("#2a2a4a"));
  p.rect(bx, by, fill, 3, GOLD[3]);
  p.rect(bx, by, fill, 1, GOLD[4]);
  if (fill > 0) p.rect(bx + fill - 1, by - 1, 2, 5, GOLD[5]);
}

/**
 * The whole picture, DOM-free: the sky with the weather composited behind, then the scene over it.
 * render(game, fxm, dt, out) fills out (RGBA bytes).
 */
export function createView() {
  const frame = createFrame(VIEW_W, VIEW_H), back = createFrame(VIEW_W, VIEW_H), top = createFrame(VIEW_W, VIEW_H);
  const backdrop = new Uint32Array(VIEW_W * VIEW_H), backBytes = new Uint8ClampedArray(backdrop.buffer);
  const scene = new Uint32Array(VIEW_W * VIEW_H), sceneBytes = new Uint8ClampedArray(scene.buffer);
  const skies = {};
  const rng = new Rng(7);
  const state = { dx: 0, dy: 0, prevY: null, clock: 0 };
  let shakeLeft = 0;
  return {
    /** `ghost`: the opponent's sleigh ({ y, color, look }) in a versus race, or null. `game.look` dresses mine. */
    render(game, fxm, dt, out, ghost = null) {
      if (!game.paused) state.clock += dt;
      shakeLeft = Math.max(0, shakeLeft - dt);
      state.dx = shakeLeft > 0 ? rng.int(-SHAKE_PX, SHAKE_PX) : 0;
      state.dy = shakeLeft > 0 ? rng.int(-SHAKE_PX, SHAKE_PX) : 0;
      const bg = viewOf(game).stage.bg;
      // the weather loop lights only the sky, not the sprites in front of it
      clearFrame(back);
      fxm.draw(back, "bg");
      composite(back, backBytes, (skies[bg] ??= buildSky(bg)));
      clearFrame(frame);
      drawScene(frame, game, fxm, state, ghost);
      composite(frame, sceneBytes, backdrop);
      // countdown and iris over everything, so no glow from below leaks through the iris
      clearFrame(top);
      fxm.draw(top, "screen");
      composite(top, out, scene);
    },
    shake(seconds) {
      shakeLeft = Math.max(shakeLeft, seconds);
    },
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(VIEW_W, VIEW_H);
  const view = createView();
  let last = null;
  return {
    draw(game, fxm, ghost = null) {
      const now = performance.now() / 1000;
      const dt = last === null ? 0 : Math.min(0.1, now - last);
      last = now;
      view.render(game, fxm, dt, img.data, ghost);
      ctx.putImageData(img, 0, 0);
    },
    shake: view.shake,
  };
}
