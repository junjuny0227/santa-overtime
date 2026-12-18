// The how-to's live pictures: each page's short scene is the real game (state, stepGame, the renderer), started from a
// set-up position and driven by a script of inputs, looped. Silent: nothing here reaches the sound.
import { VIEW_W, VIEW_H, GROUND_Y } from "../config.js";
import { createGame, startGame, stepGame } from "../game/state.js";
import { STAGES } from "../game/stages.js";
import { SLEIGH, GIFT_G } from "../game/world.js";
import { HOUSE_KINDS } from "../game/houses.js";
import { createLoop, STEP_DT } from "../loop.js";
import { createFxManager } from "../render/fx.js";
import { createView, viewOf } from "../render/renderer.js";

export const SCENE_IDS = ["goal", "controls", "score", "items", "danger"];

const STAGE = STAGES[0];
const GIFT = 6;

// A house (of `kind`) whose chimney is under a gift dropped at time t from a sleigh at y: `off` px left of dead centre
// (a plain delivery), or 0 (a PERFECT, kept for the score page).
function houseUnder(t, y, kind, order, off = 4) {
  const { h, cx } = HOUSE_KINDS[kind];
  const fall = Math.sqrt((2 * (GROUND_Y - h - 10 - (y + 12 + GIFT))) / GIFT_G);
  return { x: SLEIGH.x + 12 + GIFT / 2 - cx - 4 + off + STAGE.scroll * (t + fall), kind, lit: false, order };
}

// Only what the scene puts there: houses, and crows or pickups if it asks for them.
const course = (houses, more = {}) => ({ houses, crows: [], gusts: [], cocoas: [], items: [], ...more });

// [t, actions]: up/down are held from t until the next entry; use/throw are pressed once at t.
const SCENES = {
  // an order bubble over each house, and the gift it asked for goes down its chimney
  goal: {
    seed: 1,
    setup(g) {
      g.world.course = course([houseUnder(1, 60, 0, "bear"), houseUnder(3, 60, 1, "train")]);
    },
    script: [[1, { throw: "bear" }], [3, { throw: "train" }]],
    duration: 5,
  },
  // up and down, and each of the three gifts
  controls: {
    seed: 2,
    setup(g) {
      g.world.course = course([houseUnder(0.9, 97.5, 0, "bear"), houseUnder(2.4, 37.5, 1, "train"), houseUnder(3.6, 67.5, 2, "coal")]);
    },
    script: [
      [0.3, { down: true }], [0.8, {}], [0.9, { throw: "bear" }],
      [1.4, { up: true }], [2.2, {}], [2.4, { throw: "train" }],
      [3, { down: true }], [3.4, {}], [3.6, { throw: "coal" }],
    ],
    duration: 6,
  },
  // dead-centre drops: PERFECT! each time, and the combo reaches x2
  score: {
    seed: 3,
    setup(g) {
      g.world.sleigh.y = 90;
      g.score.streak = 2;
      g.world.course = course([houseUnder(1, 90, 0, "bear", 0), houseUnder(2.5, 90, 0, "train", 0), houseUnder(4, 90, 0, "bear", 0)]);
    },
    script: [[1, { throw: "bear" }], [2.5, { throw: "train" }], [4, { throw: "bear" }]],
    duration: 6,
  },
  // the red nose flies in, is picked up and used: every house lights, and a lit house pays x1.5
  items: {
    seed: 4,
    setup(g) {
      g.world.course = course([houseUnder(3.2, 60, 1, "bear"), houseUnder(4.4, 60, 2, "train")]);
      g.world.items.push({ x: 130, y: 64, kind: "nose" });
    },
    script: [[1.8, { use: true }], [3.2, { throw: "bear" }], [4.4, { throw: "train" }]],
    duration: 6,
  },
  // a warned crow dodged, then a warned gust pushes the sleigh down, then a hot cocoa gives a heart back
  danger: {
    seed: 5,
    setup(g) {
      g.world.sleigh.y = 80;
      g.score.hearts = 2;
      g.world.course = course([{ x: 150, kind: 0, lit: true, order: "train" }, { x: 260, kind: 1, lit: false, order: "bear" }], {
        crows: [{ t: 1.2, wave: STAGE.wave, birds: [{ dx: 0, dy: 0, ph: 0 }] }],
        gusts: [{ t: 3.6, dir: 1, dur: 1.2 }],
        cocoas: [{ t: 0.8, y: 90 }],
      });
    },
    script: [[1.3, { up: true }], [1.8, {}]],
    duration: 8,
  },
};

// A scene at its start: in play on stage 1 (no countdown), set up, with its own effects. step(dt) runs one fixed step.
function startScene(id) {
  const sc = SCENES[id];
  const game = createGame(sc.seed);
  startGame(game);
  game.mode = "play";
  sc.setup(game);
  const fxm = createFxManager();
  let t = 0, next = 0, held = {};
  return {
    sc,
    game,
    fxm,
    time: () => t,
    step(dt) {
      let press = {};
      while (next < sc.script.length && sc.script[next][0] <= t + 1e-9) {
        const a = sc.script[next++][1];
        held = { up: Boolean(a.up), down: Boolean(a.down) };
        press = { use: Boolean(a.use), throw: a.throw ?? null };
      }
      t += dt;
      return stepGame(game, dt, { ...held, use: false, throw: null, ...press });
    },
  };
}

/** Plays a scene through once without drawing (for tests): its events in order, and the game at the end. */
export function runScene(id) {
  const s = startScene(id);
  const events = [];
  while (s.time() < s.sc.duration - 1e-9) events.push(...s.step(STEP_DT));
  return { events, game: s.game, duration: s.sc.duration };
}

/**
 * Plays scenes on a canvas, each looping from its start. play(id, look?) swaps in a scene (the sleigh in `look`);
 * stop() halts. raf/caf/now (ms) can be swapped in for tests.
 */
export function createScenePlayer(canvas, { raf = requestAnimationFrame, caf = cancelAnimationFrame, now = () => performance.now() } = {}) {
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(VIEW_W, VIEW_H);
  let frameId = null, scene = null, view = null, loop = null, last = null, look;

  function restart(id) {
    scene = startScene(id);
    scene.game.look = look;
  }

  function frame() {
    const t = now() / 1000;
    loop.tick(t);
    frameId = raf(frame);
  }

  function stop() {
    if (frameId !== null) caf(frameId);
    frameId = null;
  }

  return {
    play(id, sleighLook) {
      stop();
      look = sleighLook;
      restart(id);
      view = createView();
      last = null;
      const render = () => {
        const t = now() / 1000, dt = last === null ? 0 : Math.min(0.1, t - last);
        last = t;
        scene.fxm.setBackground(viewOf(scene.game).stage.bg);
        view.render(scene.game, scene.fxm, dt, img.data);
        ctx.putImageData(img, 0, 0);
      };
      loop = createLoop({
        step(dt) {
          view.shake(scene.fxm.handle(scene.step(dt)));
          scene.fxm.update(dt);
          if (scene.time() >= scene.sc.duration - 1e-9) restart(id);
        },
        render,
      });
      render(); // the scene's first picture at once: the loop's first tick only starts its clock
      frameId = raf(frame);
    },
    stop,
    /** Seconds into the current loop of the scene. */
    time: () => scene?.time() ?? 0,
  };
}
