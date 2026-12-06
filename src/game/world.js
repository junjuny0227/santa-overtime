import { GROUND_Y, VIEW_W } from "../config.js";
import { onDeliver, onMiss, onHit, onCocoa, multiplier, heightTier, PERFECT_PX } from "./score.js";
import { bodyRect, chimneyRect } from "./houses.js";
import { overlaps } from "./collide.js";
import { nextGift } from "./gifts.js";
import { ITEM_DUR, DRINK_SPEED, DRINK_COOLDOWN, ITEM_SIZE, MAGNET, magnetTarget } from "./items.js";

export const SLEIGH = { x: 56, minY: 16, maxY: 112, speed: 90, hit: { dx: 4, dy: 3, w: 24, h: 10 } };
export const GIFT_COOLDOWN = 0.35;
export const GIFT_G = 220;
export const GUST_PUSH = 45;
export const GUST_WARN = 1.0;
export const CROW_WARN = 1.0;
// the warning stays this long after a flock enters, so the lead bird is seen flying in under it
const CROW_HANDOFF = 0.25;
export const INVULN = 1.5;
// A crow is placed by its center. It flies left at the scroll plus `speed`, bobbing at `wave` rad/s.
// Its center stays in top..bottom: there its box always meets a reachable sleigh box, and the sprite clears the HUD.
export const CROW = { speed: 80, w: 14, hit: { w: 10, h: 6 }, wave: 4, top: 28, bottom: 118 };
// a stage-3 pair's second flock flies at least this far from the first flock's lane
export const PAIR_GAP = 24;

// The lanes a flock can take: every bird, wave included, stays inside CROW.top..bottom.
export function laneRange(f) {
  const spread = Math.max(...f.birds.map((b) => Math.abs(b.dy))) + f.wave;
  return [CROW.top + spread, CROW.bottom - spread];
}

// Where a flock flies: `lane` (its center row) and `shift` (added to every bird's wave phase, so the formation keeps its
// shape). Re-aimed every step while the flock is warned, locked on the step it enters (see stepWorld). An aimed flock
// centers on the sleigh's hit box, as near as its range allows, and is timed so its bird nearest that height passes the
// sleigh as close to it as the wave reaches. A pair's second flock (`opposite`, a seeded 0..1) goes to the roomier side
// of the first flock's lane `prev`, at least PAIR_GAP away, and keeps its own phases.
export function aimFlock(f, stage, sleighY, prev) {
  const [lo, hi] = laneRange(f);
  if (f.opposite != null) {
    const up = prev - PAIR_GAP - lo, down = hi - prev - PAIR_GAP;
    return { lane: up > down ? prev - PAIR_GAP - f.opposite * up : prev + PAIR_GAP + f.opposite * down, shift: 0 };
  }
  const c = sleighY + SLEIGH.hit.dy + SLEIGH.hit.h / 2, lane = Math.min(hi, Math.max(lo, c));
  if (!f.wave) return { lane, shift: 0 };
  const b = f.birds.reduce((n, b) => (Math.abs(lane + b.dy - c) < Math.abs(lane + n.dy - c) ? b : n));
  const meets = f.t + (VIEW_W + CROW.w / 2 + b.dx - (SLEIGH.x + SLEIGH.hit.dx + SLEIGH.hit.w / 2)) / (stage.scroll + CROW.speed);
  const s = Math.min(1, Math.max(-1, (c - lane - b.dy) / f.wave));
  const shift = Math.asin(s) - CROW.wave * meets - b.ph, turn = 2 * Math.PI;
  return { lane, shift: ((shift % turn) + turn) % turn }; // a phase in [0, 2pi): the renderer times wing flaps by it too
}

const GIFT_SIZE = 6;
const COCOA_SIZE = 8;
const COCOA_SPAWN_X = 330;

export function createWorld(stage, course, score) {
  return {
    t: 0,
    stage,
    course,
    score,
    sleigh: { y: 60 },
    gifts: [],
    crows: [],
    cocoas: [],
    items: [], // pickups on screen: { x, y, kind }
    effects: { nose: 0, scarf: 0, magnet: 0, drink: 0 }, // seconds left of each used item, 0 = off
    delivered: new Set(), // houses that took a gift: only a house's first gift scores
    wrong: new Set(), // the delivered houses whose gift was the wrong one: no present by their door
    gust: null,
    gustWarn: null,
    crowWarn: [],
    aims: [], // each flock's aimFlock() in course.crows: provisional while warned, locked once it enters
    invuln: 0,
    cooldown: 0,
    done: false,
    next: { crow: 0, crowWarn: 0, crowWarnEnd: 0, gust: 0, cocoa: 0, item: 0 },
  };
}

export function screenX(w, worldX) {
  return worldX - w.stage.scroll * w.t;
}

const center = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const clampY = (y) => Math.min(SLEIGH.maxY, Math.max(SLEIGH.minY, y));

export function stepWorld(w, dt, actions) {
  if (w.done) return [];
  const events = [];
  const { stage, course, score } = w;

  w.t += dt;
  w.cooldown = Math.max(0, w.cooldown - dt);
  w.invuln = Math.max(0, w.invuln - dt);

  // item effects run down; using the held item starts (or restarts) its effect and empties the slot
  for (const kind of Object.keys(w.effects)) {
    if (w.effects[kind] <= 0) continue;
    w.effects[kind] = Math.max(0, w.effects[kind] - dt);
    if (w.effects[kind] === 0) events.push({ type: "item-end", kind });
  }
  if (actions.use && score.item) {
    const kind = score.item;
    w.effects[kind] = ITEM_DUR[kind];
    score.item = null;
    events.push({ type: "item-use", kind });
  }

  if (actions.swap) {
    score.held = nextGift(score.held);
    events.push({ type: "swap", kind: score.held });
  }

  // sleigh movement
  const speed = w.effects.drink > 0 ? DRINK_SPEED : SLEIGH.speed;
  if (actions.up) w.sleigh.y -= speed * dt;
  if (actions.down) w.sleigh.y += speed * dt;

  // gusts
  while (w.next.gust < course.gusts.length && w.t >= course.gusts[w.next.gust].t) {
    const g = course.gusts[w.next.gust++];
    w.gust = { dir: g.dir, from: g.t, until: g.t + g.dur };
    events.push({ type: "gust", dir: g.dir });
  }
  // warn of the next gust GUST_WARN seconds before it starts
  const ng = course.gusts[w.next.gust];
  if (ng && w.t >= ng.t - GUST_WARN) {
    if (w.gustWarn?.at !== ng.t) {
      w.gustWarn = { dir: ng.dir, at: ng.t };
      events.push({ type: "gust-warn", dir: ng.dir });
    }
  } else w.gustWarn = null;
  if (w.gust) {
    if (w.t >= w.gust.until) w.gust = null;
    else w.sleigh.y += w.gust.dir * GUST_PUSH * dt;
  }
  w.sleigh.y = clampY(w.sleigh.y);

  // drop
  if (actions.drop && w.cooldown <= 0) {
    w.gifts.push({ x: SLEIGH.x + 12, y: w.sleigh.y + 12, vy: 0, vx: 0, y0: w.sleigh.y + 12, kind: score.held }); // y0: where it was dropped
    w.cooldown = w.effects.drink > 0 ? DRINK_COOLDOWN : GIFT_COOLDOWN;
    events.push({ type: "drop" });
  }

  // spawns: a flock is warned CROW_WARN seconds before its lead bird enters at the right edge. Order within a step: the
  // sleigh has moved, been pushed and clamped above; only now is w.sleigh.y read. Every warned flock not yet on screen
  // re-aims from it (in course order, so a pair's second flock follows its first), and a flock entering on this step
  // keeps that aim from then on.
  while (w.next.crowWarn < course.crows.length && w.t >= course.crows[w.next.crowWarn].t - CROW_WARN) {
    const k = w.next.crowWarn++;
    w.aims[k] = aimFlock(course.crows[k], stage, w.sleigh.y, w.aims[k - 1]?.lane);
    events.push({ type: "crow-warn", y: w.aims[k].lane });
  }
  for (let k = w.next.crow; k < w.next.crowWarn; k++) w.aims[k] = aimFlock(course.crows[k], stage, w.sleigh.y, w.aims[k - 1]?.lane);
  while (w.next.crow < course.crows.length && w.t >= course.crows[w.next.crow].t) {
    const k = w.next.crow++, f = course.crows[k], { lane, shift } = w.aims[k];
    for (const b of f.birds) w.crows.push({ x: VIEW_W + CROW.w / 2 + b.dx, y: lane + b.dy, lane: lane + b.dy, amp: f.wave, ph: b.ph + shift });
  }
  while (w.next.crowWarnEnd < w.next.crowWarn && w.t >= course.crows[w.next.crowWarnEnd].t + CROW_HANDOFF) w.next.crowWarnEnd++;
  w.crowWarn = course.crows.slice(w.next.crowWarnEnd, w.next.crowWarn).map((f, i) => ({ y: w.aims[w.next.crowWarnEnd + i].lane, at: f.t }));
  while (w.next.cocoa < course.cocoas.length && w.t >= course.cocoas[w.next.cocoa].t) {
    w.cocoas.push({ x: COCOA_SPAWN_X, y: course.cocoas[w.next.cocoa++].y });
  }
  const items = course.items ?? [];
  while (w.next.item < items.length && w.t >= items[w.next.item].t) {
    const { y, kind } = items[w.next.item++];
    w.items.push({ x: COCOA_SPAWN_X, y, kind });
  }

  // gifts
  w.gifts = w.gifts.filter((g) => {
    if (w.effects.magnet > 0) {
      const target = magnetTarget(w, g);
      if (target) {
        const c = chimneyRect(target, screenX(w, target.x));
        // intercept: aim at where the chimney will be when the gift's bottom reaches its opening, so a gift already
        // on course gets vx ~ 0 (the house scrolls under it) and only a gift off course is steered
        // (the per-frame integration falls G*dt*T/2 further than the continuous fall, so it is part of the solve)
        const b = g.vy + (GIFT_G * dt) / 2;
        const T = Math.max(dt, (-b + Math.sqrt(b * b + 2 * GIFT_G * (c.y - (g.y + GIFT_SIZE)))) / GIFT_G);
        const predicted = c.x + c.w / 2 - stage.scroll * T;
        g.vx = Math.max(-MAGNET.maxVx, Math.min(MAGNET.maxVx, (predicted - (g.x + GIFT_SIZE / 2)) / T));
        g.steered = true;
      }
    }
    g.x = Math.max(0, Math.min(VIEW_W - GIFT_SIZE, g.x + g.vx * dt));
    g.vy += GIFT_G * dt;
    g.y += g.vy * dt;
    const rect = { x: g.x, y: g.y, w: GIFT_SIZE, h: GIFT_SIZE };
    for (const house of course.houses) {
      const sx = screenX(w, house.x);
      const chimney = chimneyRect(house, sx);
      if (overlaps(rect, chimney)) {
        // a later gift into a delivered chimney scores nothing and is no miss, so the combo stands
        if (w.delivered.has(house)) {
          events.push({ type: "deliver-dup", ...center(chimney) });
          return false;
        }
        w.delivered.add(house);
        if (g.kind !== house.order) {
          w.wrong.add(house);
          // the wrong gift scores nothing and closes the house; like a miss it costs a combo step (the drink keeps it)
          if (!(w.effects.drink > 0)) onMiss(score);
          events.push({ type: "wrong", ...center(chimney), want: house.order, got: g.kind });
          return false;
        }
        // the drink adds a combo step, past the x5 cap
        const boost = w.effects.drink > 0 ? 1 : 0, mult = multiplier(score.streak) + boost;
        // the fall: from the gift's bottom where it was dropped to the chimney opening it entered
        const height = heightTier(chimney.y - (g.y0 + GIFT_SIZE));
        const lit = house.lit || w.effects.nose > 0;
        // perfect: dead centre over the chimney, and the magnet never moved it
        const perfect = !g.steered && Math.abs(g.x + GIFT_SIZE / 2 - (chimney.x + chimney.w / 2)) <= PERFECT_PX;
        const points = onDeliver(score, { lit, height, boost, perfect });
        events.push({ type: "deliver", ...center(chimney), lit, points, mult, height, order: house.order, perfect });
        return false;
      }
    }
    const missed =
      g.y + GIFT_SIZE >= GROUND_Y || course.houses.some((h) => overlaps(rect, bodyRect(h, screenX(w, h.x))));
    if (missed) {
      if (!(w.effects.drink > 0)) onMiss(score); // the drink keeps the combo through a miss
      events.push({ type: "miss", ...center(rect) });
      return false;
    }
    return true;
  });

  // crows
  const sleighBox = { x: SLEIGH.x + SLEIGH.hit.dx, y: w.sleigh.y + SLEIGH.hit.dy, w: SLEIGH.hit.w, h: SLEIGH.hit.h };
  w.crows = w.crows.filter((c) => {
    c.x -= (stage.scroll + CROW.speed) * dt;
    c.y = c.lane + c.amp * Math.sin(CROW.wave * w.t + c.ph);
    const rect = { x: c.x - CROW.hit.w / 2, y: c.y - CROW.hit.h / 2, w: CROW.hit.w, h: CROW.hit.h };
    if (w.invuln <= 0 && overlaps(rect, sleighBox)) {
      w.invuln = INVULN;
      if (w.effects.scarf > 0) {
        // the scarf takes this hit and is spent
        w.effects.scarf = 0;
        events.push({ type: "scarf-block", x: c.x, y: c.y });
      } else {
        onHit(score);
        events.push({ type: "crow-hit", x: c.x, y: c.y });
      }
      return false;
    }
    return c.x >= -CROW.w;
  });

  // cocoas
  w.cocoas = w.cocoas.filter((c) => {
    c.x -= stage.scroll * dt;
    const rect = { x: c.x, y: c.y, w: COCOA_SIZE, h: COCOA_SIZE };
    if (overlaps(rect, sleighBox)) {
      onCocoa(score);
      events.push({ type: "cocoa", ...center(rect) });
      return false;
    }
    return c.x >= -COCOA_SIZE;
  });

  // items: only an empty slot takes one, otherwise it flies on past
  w.items = w.items.filter((it) => {
    it.x -= stage.scroll * dt;
    const rect = { x: it.x, y: it.y, w: ITEM_SIZE, h: ITEM_SIZE };
    if (!score.item && overlaps(rect, sleighBox)) {
      score.item = it.kind;
      events.push({ type: "item-pick", kind: it.kind, ...center(rect) });
      return false;
    }
    return it.x >= -ITEM_SIZE;
  });

  if (w.t >= stage.duration) {
    w.done = true;
    for (const kind of Object.keys(w.effects)) w.effects[kind] = 0; // effects end with the stage, silently
  }
  return events;
}
