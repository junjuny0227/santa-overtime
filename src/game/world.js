import { GROUND_Y, VIEW_W } from "../config.js";
import { onDeliver, onMiss, onHit, onCocoa, multiplier } from "./score.js";
import { bodyRect, chimneyRect } from "./houses.js";
import { overlaps } from "./collide.js";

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
    gust: null,
    gustWarn: null,
    crowWarn: [],
    invuln: 0,
    cooldown: 0,
    done: false,
    next: { crow: 0, crowWarn: 0, crowWarnEnd: 0, gust: 0, cocoa: 0 },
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
    events.push({ type: "drop" });
  }

  // spawns: a flock is warned CROW_WARN seconds before its lead bird enters at the right edge
  while (w.next.crowWarn < course.crows.length && w.t >= course.crows[w.next.crowWarn].t - CROW_WARN) {
    events.push({ type: "crow-warn", y: course.crows[w.next.crowWarn++].y });
  }
  while (w.next.crow < course.crows.length && w.t >= course.crows[w.next.crow].t) {
    const f = course.crows[w.next.crow++];
    for (const b of f.birds) w.crows.push({ x: VIEW_W + CROW.w / 2 + b.dx, y: f.y + b.dy, lane: f.y + b.dy, amp: f.wave, ph: b.ph });
  }
  while (w.next.crowWarnEnd < w.next.crowWarn && w.t >= course.crows[w.next.crowWarnEnd].t + CROW_HANDOFF) w.next.crowWarnEnd++;
  w.crowWarn = course.crows.slice(w.next.crowWarnEnd, w.next.crowWarn).map((f) => ({ y: f.y, at: f.t }));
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
        const mult = multiplier(score.streak);
        const points = onDeliver(score, { lit: house.lit });
        events.push({ type: "deliver", ...center(chimney), lit: house.lit, points, mult });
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

  // crows
  const sleighBox = { x: SLEIGH.x + SLEIGH.hit.dx, y: w.sleigh.y + SLEIGH.hit.dy, w: SLEIGH.hit.w, h: SLEIGH.hit.h };
  w.crows = w.crows.filter((c) => {
    c.x -= (stage.scroll + CROW.speed) * dt;
    c.y = c.lane + c.amp * Math.sin(CROW.wave * w.t + c.ph);
    const rect = { x: c.x - CROW.hit.w / 2, y: c.y - CROW.hit.h / 2, w: CROW.hit.w, h: CROW.hit.h };
    if (w.invuln <= 0 && overlaps(rect, sleighBox)) {
      onHit(score);
      w.invuln = INVULN;
      events.push({ type: "crow-hit", x: c.x, y: c.y });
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

  if (w.t >= stage.duration) w.done = true;
  return events;
}
