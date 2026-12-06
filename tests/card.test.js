import { test } from "node:test";
import assert from "node:assert/strict";
import { shareText, cardGame } from "../src/ui/card.js";
import { GAME_URL } from "../src/config.js";

test("shareText is the two-line share message", () => {
  const text = shareText({ delivered: 37, maxStreak: 9, score: 8450, rank: "정규직 루돌프" });
  assert.equal(
    text,
    `🎅 산타의 야근 — 선물 37개 배송 완료! 최고 콤보 x9, 8450점으로 '정규직 루돌프' 달성. 이겨볼 사람?\n${GAME_URL}`,
  );
});

test("the card scene shows no pickup items", () => {
  const game = cardGame();
  assert.equal(game.world.items.length, 0);
  assert.equal(game.score.item, null);
});
