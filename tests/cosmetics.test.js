import { test } from "node:test";
import assert from "node:assert/strict";
import { SLEIGHS, HATS, DEFAULT_LOOK, unlocked, cleanLook, lockReason } from "../src/game/cosmetics.js";
import { ACHIEVEMENTS } from "../src/game/achievements.js";

test("defaults are always unlocked; each reward follows its achievement", () => {
  assert.deepEqual(SLEIGHS, ["red", "green", "blue", "gold"]);
  assert.deepEqual(HATS, ["santa", "antler", "soot", "crown"]);
  assert.deepEqual(DEFAULT_LOOK, { sleigh: "red", hat: "santa" });

  const none = unlocked(new Set());
  assert.deepEqual([...none.sleighs], ["red"]);
  assert.deepEqual([...none.hats], ["santa"]);

  for (const a of ACHIEVEMENTS.filter((a) => a.reward)) {
    const got = unlocked(new Set([a.id]));
    const set = a.reward.slot === "sleigh" ? got.sleighs : got.hats;
    assert.ok(set.has(a.reward.id), `${a.id} unlocks ${a.reward.id}`);
    assert.equal(got.sleighs.size + got.hats.size, 3, `${a.id} unlocks only its own reward`);
    assert.equal(lockReason(a.reward.slot, a.reward.id), a.name);
  }

  const all = unlocked(new Set(ACHIEVEMENTS.map((a) => a.id)));
  assert.deepEqual([...all.sleighs].sort(), [...SLEIGHS].sort());
  assert.deepEqual([...all.hats].sort(), [...HATS].sort());
  // every non-default item has exactly one achievement that unlocks it
  for (const id of SLEIGHS.slice(1)) assert.equal(ACHIEVEMENTS.filter((a) => a.reward?.slot === "sleigh" && a.reward.id === id).length, 1, id);
  for (const id of HATS.slice(1)) assert.equal(ACHIEVEMENTS.filter((a) => a.reward?.slot === "hat" && a.reward.id === id).length, 1, id);
});

test("cleanLook falls back on unknown or non-string values", () => {
  assert.deepEqual(cleanLook({ sleigh: "blue", hat: "crown" }), { sleigh: "blue", hat: "crown" });
  assert.deepEqual(cleanLook({ sleigh: "purple", hat: "crown" }), { sleigh: "red", hat: "crown" });
  assert.deepEqual(cleanLook({ sleigh: "gold", hat: 3 }), { sleigh: "gold", hat: "santa" });
  assert.deepEqual(cleanLook({ sleigh: ["blue"], hat: { id: "crown" } }), DEFAULT_LOOK);
  assert.deepEqual(cleanLook({ sleigh: "toString", hat: "__proto__" }), DEFAULT_LOOK);
  for (const raw of [null, undefined, "red", 42, []]) assert.deepEqual(cleanLook(raw), DEFAULT_LOOK);
  // a fresh object every time: the caller may keep it
  assert.notEqual(cleanLook(null), DEFAULT_LOOK);
});
