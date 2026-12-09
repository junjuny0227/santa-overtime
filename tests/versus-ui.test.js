import { test } from "node:test";
import assert from "node:assert/strict";
import { versusErrorText, resultLines, roomLink, rematchView, createVersusUi } from "../src/ui/versus.js";
import { fakeDom, fakeUi } from "./fake-dom.js";

const run = (score, state) => ({ t: 1, y: 60, score, hearts: 3, stage: 0, state });

test("each room error has its message", () => {
  assert.equal(versusErrorText("full"), "방이 꽉 찼어요");
  assert.equal(versusErrorText("notfound"), "방을 찾을 수 없어요");
  assert.equal(versusErrorText("unreachable"), "연결할 수 없어요");
  assert.equal(versusErrorText("nick"), "닉네임은 한글·영문·숫자 1–10자");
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

test("the entry asks for a nickname (prefilled) and passes it to create and join", () => {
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
  vs.showEntry({ nickname: "산타", roomCode: "AB2C" });
  const panel = ui.screens[0];
  const inputs = panel.findAll((n) => n.tagName === "INPUT");
  const [nick, code] = inputs;
  assert.equal(inputs.length, 2);
  assert.equal(nick.getAttribute("aria-label"), "닉네임");
  assert.equal(nick.maxLength, 10);
  assert.equal(nick.value, "산타");
  assert.equal(code.getAttribute("aria-label"), "방 코드");
  assert.equal(code.value, "AB2C");
  const btn = (label) => panel.findAll((n) => n.tagName === "BUTTON" && n.textContent === label)[0];
  btn("방 만들기").click();
  nick.value = "루돌프";
  code.value = "zz9q";
  btn("참가").click();
  code.dispatch("keydown", { key: "Enter", isComposing: false, repeat: false });
  assert.deepEqual(calls, [["create", "산타"], ["join", "루돌프", "zz9q"], ["join", "루돌프", "zz9q"]]);
  vs.showEntry({ nickname: "", error: "nick" });
  assert.ok(panel.textContent.includes("닉네임은 한글·영문·숫자 1–10자"));
});
