import { test } from "node:test";
import assert from "node:assert/strict";
import { STAGES } from "../src/game/stages.js";
import { buildCourse } from "../src/game/spawn.js";
import { GIFT_KINDS, COAL_SHARE, nextGift } from "../src/game/gifts.js";

test("orders: own Rng, about 15% coal, the rest bear/train", () => {
  const orders = STAGES.flatMap((s) => buildCourse(s, 1225).houses.map((h) => h.order));
  assert.ok(orders.length > 100);
  assert.ok(orders.every((o) => GIFT_KINDS.includes(o)));
  const share = (k) => orders.filter((o) => o === k).length / orders.length;
  assert.equal(COAL_SHARE, 0.15);
  assert.ok(share("coal") > 0.08 && share("coal") < 0.22, `coal ${share("coal")}`);
  assert.ok(share("bear") >= 0.3, `bear ${share("bear")}`);
  assert.ok(share("train") >= 0.3, `train ${share("train")}`);
});

test("nextGift cycles bear, train, coal, bear", () => {
  assert.deepEqual(["bear", "train", "coal"].map(nextGift), ["train", "coal", "bear"]);
});
