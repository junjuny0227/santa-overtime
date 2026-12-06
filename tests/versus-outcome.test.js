import { test } from "node:test";
import assert from "node:assert/strict";
import { peerFinished, outcome, peerStatus, scoreboard, formatScore, VERDICT } from "../src/versus/outcome.js";

const run = (score, state) => ({ t: 1, y: 60, score, hearts: 3, stage: 0, state });

test("the peer is final once out, done, or lost", () => {
  assert.equal(peerFinished(null, false), false);
  assert.equal(peerFinished(run(10, "play"), false), false);
  assert.equal(peerFinished(run(10, "away"), false), false);
  assert.equal(peerFinished(run(10, "out"), false), true);
  assert.equal(peerFinished(run(10, "done"), false), true);
  assert.equal(peerFinished(run(10, "play"), true), true);
  assert.equal(peerFinished(null, true), true, "lost before any state: their score is 0");
});

test("win, lose or draw only once both are final", () => {
  assert.equal(outcome(500, run(400, "play"), false), null);
  assert.equal(outcome(500, run(400, "out"), false), "win");
  assert.equal(outcome(300, run(400, "done"), false), "lose");
  assert.equal(outcome(400, run(400, "done"), false), "draw");
  assert.equal(outcome(300, run(400, "play"), true), "lose", "a lost peer's last score counts");
  assert.equal(outcome(10, null, true), "win");
  assert.deepEqual(VERDICT, { win: "승리", lose: "패배", draw: "무승부" });
});

test("the peer's status text", () => {
  assert.equal(peerStatus(null, false), "");
  assert.equal(peerStatus(run(1, "play"), false), "");
  assert.equal(peerStatus(run(1, "out"), false), "탈락");
  assert.equal(peerStatus(run(1, "done"), false), "완주");
  assert.equal(peerStatus(run(1, "away"), false), "자리 비움");
  assert.equal(peerStatus(run(1, "play"), true), "연결 끊김");
  assert.equal(peerStatus(run(1, "done"), true), "연결 끊김");
  for (const odd of ["constructor", "toString", "__proto__"]) assert.equal(peerStatus(run(1, odd), false), "");
});

test("scores read with thousands separators", () => {
  assert.equal(formatScore(12300), "12,300");
  assert.equal(formatScore(0), "0");
  assert.equal(formatScore(123375), "123,375");
});

test("the scoreboard marks the leader, and nobody on a tie", () => {
  assert.deepEqual(scoreboard(12300, run(11800, "play"), false, "루돌프"), {
    me: { label: "나", score: "12,300", lead: true },
    peer: { label: "루돌프", score: "11,800", lead: false, status: "" },
    hint: "",
  });
  const tie = scoreboard(500, run(500, "out"), false, "루돌프");
  assert.equal(tie.me.lead, false);
  assert.equal(tie.peer.lead, false);
  assert.equal(tie.peer.status, "탈락");
  const lost = scoreboard(0, null, true, "루돌프");
  assert.equal(lost.peer.score, "0");
  assert.equal(lost.peer.status, "연결 끊김");
});

test("the strip shows the exit hint only when leaving is allowed", () => {
  assert.equal(scoreboard(10, { score: 5 }, true, "민").hint, "");
  assert.equal(scoreboard(10, { score: 5 }, true, "민", true).hint, "Esc: 결과 보기");
});
