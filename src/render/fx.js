// Game events -> pixelfx effects. DOM-free so node tests can drive it.
import { createFx, createFrame, clearFrame, Rng } from "../../vendor/pixelfx/core/index.js";
import * as snow from "../../vendor/pixelfx/fx/weather/snow.js";
import * as blizzard from "../../vendor/pixelfx/fx/weather/blizzard.js";
import * as aurora from "../../vendor/pixelfx/fx/weather/aurora.js";
import * as shootingStars from "../../vendor/pixelfx/fx/weather/shooting-stars.js";
import * as collectBurst from "../../vendor/pixelfx/fx/pickups/collect-burst.js";
import * as starIris from "../../vendor/pixelfx/fx/transitions/star-iris.js";
import * as countdown from "../../vendor/pixelfx/fx/ui/countdown.js";
import * as confetti from "../../vendor/pixelfx/fx/ui/confetti.js";
import * as fireworkBurst from "../../vendor/pixelfx/fx/explosions/firework-burst.js";
import * as fireworkRocket from "../../vendor/pixelfx/fx/explosions/firework-rocket.js";
import { GROUND_Y, COURSE_SEED } from "../config.js";
import { XMAS } from "./palette.js";
import { ITEM_TINT } from "./sprites.js";
import * as feathers from "./feathers.js";
import * as bonusPop from "./bonus-pop.js";
import * as bonusLabel from "./bonus-label.js";
import { ICE } from "./bonus-label.js";
import { HEIGHT_BONUS } from "../game/score.js";
import * as wrongMark from "./wrong-mark.js";

export const SHAKE = 0.2;
const FIREWORK_EVERY = 0.8;

const BACKGROUNDS = { snow: [snow], blizzard: [blizzard], aurora: [aurora, shootingStars] };

// Each effect's visual center sits this far above its origin, so we place the origin under the event point.
const COLLECT_CY = 30;
// feathers and the bonus pop are drawn only between the HUD and the ground
const HUD_BOTTOM = 22;
// a lit label sits this far above the height label: the big font's 7 rows, both outlines and a 1 px gap
const LABEL_STACK = 10;

// Draw an effect through a scratch frame and keep only its pixels in rows y0..y1 (screen space); its light,
// soft already, is kept whole so the clip leaves no hard edge.
function drawClipped(fx, frame, layer, scratch, y0, y1) {
  scratch.ox = frame.ox;
  scratch.oy = frame.oy;
  clearFrame(scratch);
  fx.draw(scratch, layer);
  const r0 = Math.max(0, y0 - frame.oy), r1 = Math.min(frame.h - 1, y1 - frame.oy);
  for (let i = 0; i < frame.color.length; i++) {
    const r = (i / frame.w) | 0;
    if (r >= r0 && r <= r1 && scratch.color[i]) frame.color[i] = scratch.color[i];
    const l = scratch.light[i];
    if (l) {
      const d = frame.light[i];
      const ch = (k) => Math.min(255, ((d >>> k) & 255) + ((l >>> k) & 255)) << k;
      frame.light[i] = ((255 << 24) | ch(16) | ch(8) | ch(0)) >>> 0;
    }
  }
}

export function createFxManager() {
  const rng = new Rng(COURSE_SEED);
  let shots = []; // { fx, layer: "world" | "screen", clip?: [y0, y1] }
  let scratch = null; // made to match the frame on first clipped draw
  let bg = [];
  let bgName = null;
  let finale = null; // { next } while fireworks are scheduled

  const seed = () => rng.int(1, 9999);
  const add = (mod, o, layer = "world") => {
    const fx = createFx(mod, { seed: seed(), ...o });
    shots.push({ fx, layer });
    return fx;
  };
  const clipped = (mod, o) => {
    add(mod, o);
    shots[shots.length - 1].clip = [HUD_BOTTOM, GROUND_Y - 1];
  };

  function firework() {
    if (rng.chance(0.5)) {
      add(fireworkRocket, { x: rng.range(40, 280), y: rng.range(235, 260), palette: XMAS.gold, tips: rng.pick([XMAS.red, XMAS.green]) });
    } else {
      const c = rng.pick([XMAS.red, XMAS.green, XMAS.snow]);
      add(fireworkBurst, { x: rng.range(50, 270), y: rng.range(45, 85), palette: c, core: XMAS.gold });
    }
  }

  function onMode(e) {
    if (e.mode !== "finale") finale = null;
    if (e.mode === "countdown") add(countdown, { x: 160, y: 90, palette: XMAS.gold, go: XMAS.green }, "screen");
    else if (e.mode === "transition") add(starIris, { x: 0, y: 0 }, "screen");
    else if (e.mode === "finale") {
      add(confetti, { x: 160, y: GROUND_Y + 12 });
      finale = { next: 0.4 };
    }
  }

  return {
    /** Start effects for this step's events. Returns seconds of screen shake requested (0 for none). */
    handle(events) {
      let shake = 0;
      for (const e of events) {
        switch (e.type) {
          case "deliver":
            add(collectBurst, { x: e.x, y: e.y + COLLECT_CY, palette: XMAS.gold });
            // like the feathers, the bonuses are kept out of the HUD band; from the bottom up: the height label, the lit
            // x1.5, then PERFECT!
            if (e.lit) {
              clipped(bonusPop, { x: e.x, y: e.y });
              clipped(bonusLabel, { x: e.x, y: e.y, lift: e.height ? LABEL_STACK : 0 });
            }
            if (e.height) clipped(bonusLabel, { x: e.x, y: e.y, value: HEIGHT_BONUS[e.height], color: ICE, arrow: true });
            if (e.perfect) clipped(bonusLabel, { x: e.x, y: e.y, text: "PERFECT!", lift: ((e.lit ? 1 : 0) + (e.height ? 1 : 0)) * LABEL_STACK });
            break;
          case "wrong":
            clipped(wrongMark, { x: e.x, y: e.y });
            break;
          case "crow-hit":
            add(feathers, { x: e.x, y: e.y });
            shots[shots.length - 1].clip = [HUD_BOTTOM, GROUND_Y - 1];
            shake = SHAKE;
            break;
          case "cocoa":
            add(collectBurst, { x: e.x, y: e.y + COLLECT_CY, palette: XMAS.red });
            break;
          case "item-pick":
            add(collectBurst, { x: e.x, y: e.y + COLLECT_CY, palette: ITEM_TINT[e.kind] });
            break;
          case "scarf-block":
            add(collectBurst, { x: e.x, y: e.y + COLLECT_CY, palette: XMAS.green });
            break;
          case "mode":
            onMode(e);
            break;
        }
      }
      return shake;
    },

    update(dt) {
      for (const b of bg) b.update(dt);
      for (const s of shots) s.fx.update(dt);
      shots = shots.filter((s) => !s.fx.done());
      if (finale) {
        finale.next -= dt;
        while (finale.next <= 0) {
          firework();
          finale.next += FIREWORK_EVERY;
        }
      }
    },

    /**
     * layer: "bg" (the weather behind the scenery), "back" / "front" (one-shots around the sprites; "front"
     * also has the weather's near layer), "screen" (countdown and iris, over the HUD).
     */
    draw(frame, layer) {
      if (layer === "bg") {
        for (const b of bg) b.draw(frame, b.split ? "back" : undefined);
        return;
      }
      if (layer === "front") for (const b of bg) if (b.split) b.draw(frame, "front");
      for (const s of shots) {
        if (layer === "screen" && s.layer === "screen") s.fx.draw(frame);
        else if (s.layer === "world" && (layer === "back" || layer === "front")) {
          if (s.clip) {
            if (!scratch || scratch.w !== frame.w || scratch.h !== frame.h) scratch = createFrame(frame.w, frame.h);
            drawClipped(s.fx, frame, layer, scratch, s.clip[0], s.clip[1]);
          }
          else s.fx.draw(frame, layer);
        }
      }
    },

    setBackground(name) {
      if (name === bgName) return;
      bgName = name;
      bg = (BACKGROUNDS[name] ?? []).map((mod) => {
        const fx = createFx(mod, { x: mod.meta.origin[0], y: mod.meta.origin[1] });
        fx.split = typeof mod.drawBack === "function";
        return fx;
      });
    },

    /** One-shot effects alive (background loops not counted). */
    count() {
      return shots.length;
    },
  };
}
