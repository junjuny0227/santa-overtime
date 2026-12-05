import { test } from "node:test";
import assert from "node:assert/strict";
import { createGhostTrack, GHOST_DELAY } from "../src/versus/ghost.js";

test("the ghost is drawn about 150 ms behind the newest sample", () => {
  assert.equal(GHOST_DELAY, 0.15);
});

test("no samples: no height", () => {
  assert.equal(createGhostTrack().yAt(5), null);
});

test("between two samples the height is interpolated at now - delay", () => {
  const g = createGhostTrack();
  g.push(40, 1.0);
  g.push(60, 1.125);
  assert.equal(g.yAt(1.15), 40); // 1.0
  assert.equal(g.yAt(1.2125), 50); // 1.0625: halfway
  assert.equal(g.yAt(1.275), 60); // 1.125
});

test("before the first sample it holds the first, after the last it holds the last (no extrapolation)", () => {
  const g = createGhostTrack();
  g.push(40, 1.0);
  g.push(60, 1.125);
  assert.equal(g.yAt(0.5), 40);
  assert.equal(g.yAt(9), 60);
});

test("a single sample is held", () => {
  const g = createGhostTrack();
  g.push(72, 3);
  assert.equal(g.yAt(3), 72);
  assert.equal(g.yAt(4), 72);
});

test("only recent samples are kept, and reset forgets them", () => {
  const g = createGhostTrack();
  for (let i = 0; i < 100; i++) g.push(i, i / 8);
  assert.ok(g.size() <= 16);
  assert.equal(g.yAt(99 / 8 + 0.15), 99);
  g.reset();
  assert.equal(g.yAt(1), null);
});

test("a sample that arrives out of order is dropped", () => {
  const g = createGhostTrack();
  g.push(40, 2);
  g.push(10, 1);
  assert.equal(g.size(), 1);
});
