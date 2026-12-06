import { test } from "node:test";
import assert from "node:assert/strict";
import { versusErrorText, resultLines, roomLink, rematchView, createVersusUi } from "../src/ui/versus.js";
import { fakeDom, fakeUi } from "./fake-dom.js";

const run = (score, state) => ({ t: 1, y: 60, score, hearts: 3, stage: 0, state });

test("each room error has its message", () => {
  assert.equal(versusErrorText("full"), "방이 꽉 찼어요");
  assert.equal(versusErrorText("notfound"), "방을 찾을 수 없어요");
  assert.equal(versusErrorText("unreachable"), "연결할 수 없어요");
  assert.equal(versusErrorText("lost"), "상대와 연결이 끊겼어요");
  assert.equal(versusErrorText(null), "");
});

test("the room link carries the code", () => {
  assert.equal(roomLink("https://example.com/santa-overtime/", "AB2C"), "https://example.com/santa-overtime/?room=AB2C");
});

test("result lines: their live score while they play, then the verdict", () => {
  const playing = resultLines(12300, run(8200, "play"), false, "루돌프");
  assert.deepEqual(playing.peer, { label: "루돌프", score: "8,200", note: "상대 진행 중..." });
  assert.equal(playing.verdict, null);
  assert.equal(playing.me.score, "12,300");

  const won = resultLines(12300, run(11800, "out"), false, "루돌프");
  assert.equal(won.verdict, "win");
  assert.equal(won.peer.note, "탈락");

  const cut = resultLines(100, run(900, "play"), true, "루돌프");
  assert.equal(cut.verdict, "lose");
  assert.equal(cut.peer.note, "(연결 끊김)");

  assert.equal(resultLines(500, run(500, "done"), false, "루돌프").verdict, "draw");
  assert.equal(resultLines(500, run(500, "done"), false, "루돌프").peer.note, "완주");
});

test("the rematch button and note: waiting, the friend asking, or the friend gone", () => {
  assert.deepEqual(rematchView({ me: false, peer: false }, false), { label: "다시 대결", disabled: false, note: "" });
  assert.deepEqual(rematchView({ me: false, peer: true }, false), { label: "다시 대결", disabled: false, note: "친구가 다시 대결을 원해요" });
  assert.deepEqual(rematchView({ me: true, peer: false }, false), { label: "상대 기다리는 중...", disabled: true, note: "" });
  assert.deepEqual(rematchView({ me: false, peer: true }, true), { label: "상대가 나갔어요", disabled: true, note: "" });
  assert.deepEqual(rematchView({ me: true, peer: false }, true), { label: "상대가 나갔어요", disabled: true, note: "" });
});

test("the entry has no nickname field; create and join work without one", () => {
  const root = fakeDom(), ui = fakeUi(root);
  const calls = [];
  const vs = createVersusUi(root, ui, {
    onCreate: (...a) => calls.push(["create", ...a]),
    onJoin: (...a) => calls.push(["join", ...a]),
    onCopyLink() {},
    onStart() {},
    onLeave() {},
    onRematch() {},
  });
  vs.showEntry({ roomCode: "AB2C" });
  const panel = ui.screens[0];
  const inputs = panel.findAll((n) => n.tagName === "INPUT");
  assert.equal(inputs.length, 1, "only the room code");
  assert.equal(inputs[0].getAttribute("aria-label"), "방 코드");
  assert.equal(inputs[0].value, "AB2C");
  assert.ok(!panel.textContent.includes("닉네임"));
  const btn = (label) => panel.findAll((n) => n.tagName === "BUTTON" && n.textContent === label)[0];
  btn("방 만들기").click();
  inputs[0].value = "zz9q";
  btn("참가").click();
  inputs[0].dispatch("keydown", { key: "Enter", isComposing: false, repeat: false });
  assert.deepEqual(calls, [["create"], ["join", "zz9q"], ["join", "zz9q"]]);
});
