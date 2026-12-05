import { GROUND_Y } from "../config.js";
import { onDeliver, onMiss, onHit, onCocoa } from "./score.js";
import { bodyRect, chimneyRect } from "./houses.js";
import { overlaps } from "./collide.js";

export const SLEIGH = { x: 56, minY: 16, maxY: 112, speed: 90, hit: { dx: 4, dy: 3, w: 24, h: 10 } };
export const GIFT_COOLDOWN = 0.35;
export const GIFT_G = 220;
export const ICICLE_G = 70;
export const GUST_PUSH = 45;
export const GUST_WARN = 1.0;
export const INVULN = 1.5;

const GIFT_SIZE = 6;
const ICICLE_W = 6;
const ICICLE_H = 14;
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
    icicles: [],
    cocoas: [],
    gust: null,
    gustWarn: null,
    invuln: 0,
    cooldown: 0,
    done: false,
    next: { icicle: 0, gust: 0, cocoa: 0 },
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

  // sleigh movement
  if (actions.up) w.sleigh.y -= SLEIGH.speed * dt;
  if (actions.down) w.sleigh.y += SLEIGH.speed * dt;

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
    w.gifts.push({ x: SLEIGH.x + 12, y: w.sleigh.y + 12, vy: 0 });
    w.cooldown = GIFT_COOLDOWN;
  }

  // spawns
  while (w.next.icicle < course.icicles.length && w.t >= course.icicles[w.next.icicle].t) {
    w.icicles.push({ x: course.icicles[w.next.icicle++].x, y: -ICICLE_H, vy: 0 });
  }
  while (w.next.cocoa < course.cocoas.length && w.t >= course.cocoas[w.next.cocoa].t) {
    w.cocoas.push({ x: COCOA_SPAWN_X, y: course.cocoas[w.next.cocoa++].y });
  }

  // gifts
  w.gifts = w.gifts.filter((g) => {
    g.vy += GIFT_G * dt;
    g.y += g.vy * dt;
    const rect = { x: g.x, y: g.y, w: GIFT_SIZE, h: GIFT_SIZE };
    for (const house of course.houses) {
      const sx = screenX(w, house.x);
      const chimney = chimneyRect(house, sx);
      if (overlaps(rect, chimney)) {
        const points = onDeliver(score, { lit: house.lit });
        events.push({ type: "deliver", ...center(chimney), lit: house.lit, points });
        return false;
      }
    }
    const missed =
      g.y + GIFT_SIZE >= GROUND_Y || course.houses.some((h) => overlaps(rect, bodyRect(h, screenX(w, h.x))));
    if (missed) {
      onMiss(score);
      events.push({ type: "miss", ...center(rect) });
      return false;
    }
    return true;
  });

  // icicles
  const sleighBox = { x: SLEIGH.x + SLEIGH.hit.dx, y: w.sleigh.y + SLEIGH.hit.dy, w: SLEIGH.hit.w, h: SLEIGH.hit.h };
  w.icicles = w.icicles.filter((i) => {
    i.x -= stage.scroll * dt;
    i.vy += ICICLE_G * dt;
    i.y += i.vy * dt;
    const rect = { x: i.x, y: i.y, w: ICICLE_W, h: ICICLE_H };
    if (w.invuln <= 0 && overlaps(rect, sleighBox)) {
      onHit(score);
      w.invuln = INVULN;
      events.push({ type: "hit", ...center(sleighBox) });
      return false;
    }
    if (i.y + ICICLE_H >= GROUND_Y) {
      events.push({ type: "icicle-land", x: i.x, y: GROUND_Y });
      return false;
    }
    return true;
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

  if (w.t >= stage.duration) w.done = true;
  return events;
}
