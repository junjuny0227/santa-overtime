import { test } from "node:test";
import assert from "node:assert/strict";
import { createFx, createFrame } from "../vendor/pixelfx/core/index.js";
import * as snow from "../vendor/pixelfx/fx/weather/snow.js";
import * as blizzard from "../vendor/pixelfx/fx/weather/blizzard.js";
import * as aurora from "../vendor/pixelfx/fx/weather/aurora.js";
import * as shootingStars from "../vendor/pixelfx/fx/weather/shooting-stars.js";
import * as collectBurst from "../vendor/pixelfx/fx/pickups/collect-burst.js";
import * as snowflakeBurst from "../vendor/pixelfx/fx/ice/snowflake-burst.js";
import * as iceShatter from "../vendor/pixelfx/fx/ice/ice-shatter.js";
import * as starIris from "../vendor/pixelfx/fx/transitions/star-iris.js";
import * as countdown from "../vendor/pixelfx/fx/ui/countdown.js";
import * as confetti from "../vendor/pixelfx/fx/ui/confetti.js";
import * as fireworkBurst from "../vendor/pixelfx/fx/explosions/firework-burst.js";
import * as fireworkRocket from "../vendor/pixelfx/fx/explosions/firework-rocket.js";

const effects = { snow, blizzard, aurora, shootingStars, collectBurst, snowflakeBurst, iceShatter, starIris, countdown, confetti, fireworkBurst, fireworkRocket };

const lit = (a) => a.some((v) => v !== 0);

for (const [name, mod] of Object.entries(effects)) {
  test(`vendored ${name} draws pixels`, () => {
    const [x, y] = mod.meta.origin;
    const fx = createFx(mod, { x, y });
    const frame = createFrame(320, 180);
    // one-shot effects start empty; step into the animation before checking
    for (let i = 0; i < 12; i++) fx.update(1 / 30);
    fx.draw(frame);
    assert.ok(lit(frame.color) || lit(frame.light), `${name} left the frame empty`);
  });
}
