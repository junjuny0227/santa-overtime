import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, reduce, makeCode, cleanCode, codeOk, CODE_ALPHABET } from "../src/versus/room.js";

const HOST = { id: "h1", nick: "산타" };
const GUEST = { id: "g1", nick: "루돌프" };

// Runs actions through the reducer, keeping what was sent and what happened.
function run(room, ...actions) {
  const sent = [], events = [];
  for (const a of actions) {
    const r = reduce(room, a);
    room = r.room;
    sent.push(...r.send);
    events.push(...r.events);
  }
  return { room, sent, events };
}
const names = (list) => list.map((m) => m.event ?? m.type);
const from = (peer, event, payload = {}, now = 0) => ({ type: "recv", event, payload: { from: peer.id, ...payload }, now });
const sample = (extra = {}) => ({ t: 1, y: 60, score: 100, hearts: 3, stage: 0, state: "play", ...extra });

// a host and a guest in the lobby at t = 1
function lobbyPair() {
  const host = run(createRoom({ role: "host", code: "ABCD", me: HOST }), { type: "joined", now: 0 }, from(GUEST, "hello", { nick: GUEST.nick }, 1)).room;
  const guest = run(createRoom({ role: "guest", code: "ABCD", me: GUEST }), { type: "joined", now: 0 }, from(HOST, "welcome", { nick: HOST.nick, to: GUEST.id }, 1)).room;
  return { host, guest };
}
function playing() {
  const { host, guest } = lobbyPair();
  return { host: run(host, { type: "start", now: 2 }).room, guest: run(guest, from(HOST, "start", {}, 2)).room };
}

test("room codes are 4 characters from an alphabet without look-alikes", () => {
  for (const ch of "0O1IL") assert.ok(!CODE_ALPHABET.includes(ch), ch);
  const code = makeCode((bytes) => bytes.fill(200));
  assert.equal(code.length, 4);
  assert.ok(codeOk(code));
  const seen = new Set();
  let n = 0;
  for (let i = 0; i < 50; i++) seen.add(makeCode((b) => b.map(() => n++ % 256)));
  assert.ok(seen.size > 10);
  assert.equal(cleanCode("  ab cd "), "AB CD");
  assert.equal(cleanCode(" abcd\n"), "ABCD");
  assert.ok(codeOk("ABCD"));
  for (const bad of ["ABC", "ABCDE", "AB0D", "abcd", ""]) assert.ok(!codeOk(bad), bad);
});

test("a host waits after joining; a guest says hello and repeats it every second", () => {
  const h = run(createRoom({ role: "host", code: "ABCD", me: HOST }), { type: "joined", now: 0 });
  assert.equal(h.room.phase, "waiting");
  assert.deepEqual(h.sent, []);
  const g = run(createRoom({ role: "guest", code: "ABCD", me: GUEST }), { type: "joined", now: 0 }, { type: "tick", now: 0.5 }, { type: "tick", now: 1 });
  assert.equal(g.room.phase, "joining");
  assert.deepEqual(g.sent, [
    { event: "hello", payload: { from: "g1", nick: "루돌프" } },
    { event: "hello", payload: { from: "g1", nick: "루돌프" } },
  ]);
});

test("the host welcomes the first guest, and the guest enters the lobby on a welcome addressed to it", () => {
  const h = run(createRoom({ role: "host", code: "ABCD", me: HOST }), { type: "joined", now: 0 }, from(GUEST, "hello", { nick: "루돌프" }, 1));
  assert.equal(h.room.phase, "lobby");
  assert.deepEqual(h.room.peer, { id: "g1", nick: "루돌프" });
  assert.deepEqual(h.sent, [{ event: "welcome", payload: { from: "h1", nick: "산타", to: "g1" } }]);
  assert.deepEqual(names(h.events), ["peer"]);

  const g0 = run(createRoom({ role: "guest", code: "ABCD", me: GUEST }), { type: "joined", now: 0 });
  const other = run(g0.room, from(HOST, "welcome", { nick: "산타", to: "someone-else" }, 1));
  assert.equal(other.room.phase, "joining", "a welcome for another guest is not mine");
  const g = run(g0.room, from(HOST, "welcome", { nick: "산타", to: "g1" }, 1));
  assert.equal(g.room.phase, "lobby");
  assert.deepEqual(g.room.peer, { id: "h1", nick: "산타" });
  assert.deepEqual(names(g.events), ["peer"]);
});

test("a repeated hello from the same guest is welcomed again; a different guest is told the room is full", () => {
  const { host } = lobbyPair();
  const again = run(host, from(GUEST, "hello", { nick: "루돌프" }, 2));
  assert.deepEqual(names(again.sent), ["welcome"]);
  assert.equal(again.room.phase, "lobby");
  const third = { id: "x9", nick: "셋째" };
  const full = run(host, from(third, "hello", { nick: "셋째" }, 2));
  assert.deepEqual(full.sent, [{ event: "full", payload: { from: "h1", to: "x9" } }]);
  assert.deepEqual(full.room.peer, { id: "g1", nick: "루돌프" });

  const g = run(createRoom({ role: "guest", code: "ABCD", me: third }), { type: "joined", now: 0 }, from(HOST, "full", { to: "x9" }, 1));
  assert.equal(g.room.phase, "error");
  assert.equal(g.room.error, "full");
});

test("no welcome within 3 s of joining means the room was not found", () => {
  const g = run(createRoom({ role: "guest", code: "ABCD", me: GUEST }), { type: "joined", now: 10 }, { type: "tick", now: 12.9 });
  assert.equal(g.room.phase, "joining");
  const late = run(g.room, { type: "tick", now: 13 });
  assert.equal(late.room.phase, "error");
  assert.equal(late.room.error, "notfound");
  assert.deepEqual(names(late.events), ["error"]);
});

test("a connection that fails before or while joining is unreachable", () => {
  for (const role of ["host", "guest"]) {
    const r = run(createRoom({ role, code: "ABCD", me: HOST }), { type: "fail", now: 1 });
    assert.equal(r.room.phase, "error");
    assert.equal(r.room.error, "unreachable");
  }
});

test("messages from anyone but the peer are ignored", () => {
  const { guest } = lobbyPair();
  const r = run(guest, from({ id: "x9" }, "start", {}, 2), from({ id: "x9" }, "state", sample(), 2));
  assert.equal(r.room.phase, "lobby");
  assert.deepEqual(r.events, []);
});

test("both sides send hb every 2 s in the lobby", () => {
  const { host } = lobbyPair();
  const r = run(host, { type: "tick", now: 1.5 }, { type: "tick", now: 3 }, { type: "tick", now: 4 }, { type: "tick", now: 5 });
  assert.deepEqual(r.sent, [{ event: "hb", payload: { from: "h1" } }, { event: "hb", payload: { from: "h1" } }]);
});

test("only the host starts, and only with a guest; a start reaches the guest at once", () => {
  const alone = run(run(createRoom({ role: "host", code: "ABCD", me: HOST }), { type: "joined", now: 0 }).room, { type: "start", now: 1 });
  assert.equal(alone.room.phase, "waiting");
  assert.deepEqual(alone.sent, []);

  const { host, guest } = lobbyPair();
  const h = run(host, { type: "start", now: 2 });
  assert.equal(h.room.phase, "play");
  assert.deepEqual(h.sent, [{ event: "start", payload: { from: "h1" } }]);
  assert.deepEqual(names(h.events), ["start"]);
  assert.equal(run(guest, { type: "start", now: 2 }).room.phase, "lobby", "a guest cannot start");
  const g = run(guest, from(HOST, "start", {}, 2));
  assert.equal(g.room.phase, "play");
  assert.deepEqual(names(g.events), ["start"]);
});

test("in play my state goes out at 8 Hz, and the peer's states are kept and passed on", () => {
  const { host } = playing();
  // the session ticks at 8 Hz, and browser timers jitter by a few ms either way: every tick still sends
  const ticks = [];
  for (let i = 0; i < 8; i++) ticks.push({ type: "tick", now: 2 + i / 8 + (i % 2 ? -0.004 : 0.004), mine: sample({ t: i / 80 }) });
  const r = run(host, ...ticks);
  assert.equal(r.sent.length, 8, "8 states in one second, no extra hb");
  const fast = [];
  for (let i = 0; i < 80; i++) fast.push({ type: "tick", now: 2 + i / 80, mine: sample() });
  assert.ok(run(host, ...fast).sent.length <= 11, "faster ticks do not raise the rate much past 8 Hz");
  assert.ok(r.sent.every((m) => m.event === "state" && m.payload.from === "h1"));
  assert.deepEqual(r.sent[0].payload, { from: "h1", ...sample({ t: 0 }) });

  const s = run(r.room, from(GUEST, "state", sample({ y: 33, score: 500 }), 3));
  assert.equal(s.room.peerRun.y, 33);
  assert.equal(s.room.peerRun.score, 500);
  assert.deepEqual(s.events, [{ type: "peerState", s: { t: 1, y: 33, score: 500, hearts: 3, stage: 0, state: "play" } }]);
});

test("an away state goes out at once", () => {
  const { host } = playing();
  const r = run(host, { type: "tick", now: 2, mine: sample() }, { type: "state", now: 2.01, mine: sample({ state: "away" }) });
  assert.deepEqual(r.sent.map((m) => m.payload.state), ["play", "away"]);
});

test("5 s of silence marks the peer lost; hearing them again clears it", () => {
  const { host } = playing();
  const quiet = run(host, { type: "tick", now: 5.9, mine: sample() });
  assert.equal(quiet.room.lost, false);
  const lost = run(quiet.room, { type: "tick", now: 6, mine: sample() });
  assert.equal(lost.room.lost, true);
  assert.deepEqual(names(lost.events), ["lost"]);
  const back = run(lost.room, from(GUEST, "state", sample({ state: "away" }), 7));
  assert.equal(back.room.lost, false);
});

test("silence in the lobby: the host waits for a new guest, the guest sees the error", () => {
  const { host, guest } = lobbyPair();
  const h = run(host, { type: "tick", now: 6 });
  assert.equal(h.room.phase, "waiting");
  assert.equal(h.room.peer, null);
  const g = run(guest, { type: "tick", now: 6 });
  assert.equal(g.room.phase, "error");
  assert.equal(g.room.error, "lost");
});

test("I finish first: my final state goes out, I am in the result, and their later final arrives", () => {
  const { host } = playing();
  const fin = run(host, { type: "finish", now: 50, mine: sample({ score: 900, state: "out" }) });
  assert.equal(fin.room.phase, "result");
  assert.deepEqual(fin.sent.map((m) => [m.event, m.payload.state]), [["state", "out"]]);
  assert.equal(fin.room.mine.score, 900);
  const later = run(fin.room, { type: "tick", now: 51 }, from(GUEST, "state", sample({ score: 1200, state: "play" }), 51), { type: "tick", now: 52 }, from(GUEST, "state", sample({ score: 1300, state: "done" }), 60));
  assert.equal(later.room.peerRun.state, "done");
  assert.equal(later.room.peerRun.score, 1300);
  assert.ok(later.sent.every((m) => m.event === "hb"), "only heartbeats in the result");
  assert.ok(later.sent.length >= 1);
});

test("they finish first: their final is kept while I play on", () => {
  const { guest } = playing();
  const r = run(guest, from(HOST, "state", sample({ score: 300, state: "out" }), 20), { type: "tick", now: 21, mine: sample() });
  assert.equal(r.room.phase, "play");
  assert.equal(r.room.peerRun.state, "out");
  const fin = run(r.room, { type: "finish", now: 22, mine: sample({ score: 800, state: "done" }) });
  assert.equal(fin.room.phase, "result");
  assert.equal(fin.room.peerRun.score, 300);
});

test("rematch: back to the lobby only when both asked, in either order", () => {
  const done = (room, now) => run(room, { type: "finish", now, mine: sample({ state: "done" }) }).room;
  let { host, guest } = playing();
  host = done(host, 10);
  guest = done(guest, 10);

  const h1 = run(host, { type: "rematch", now: 11 });
  assert.equal(h1.room.phase, "result");
  assert.equal(h1.room.rematch.me, true);
  assert.deepEqual(names(h1.sent), ["rematch"]);
  const h2 = run(h1.room, from(GUEST, "rematch", {}, 12));
  assert.equal(h2.room.phase, "lobby");
  assert.deepEqual(h2.room.rematch, { me: false, peer: false });
  assert.equal(h2.room.peerRun, null);
  assert.deepEqual(names(h2.events), ["lobby"]);

  const g1 = run(guest, from(HOST, "rematch", {}, 11));
  assert.equal(g1.room.phase, "result");
  assert.equal(g1.room.rematch.peer, true);
  const g2 = run(g1.room, { type: "rematch", now: 12 });
  assert.equal(g2.room.phase, "lobby");

  // the peer can ask while I am still playing
  const early = run(playing().guest, from(HOST, "rematch", {}, 5), { type: "finish", now: 6, mine: sample() }, { type: "rematch", now: 7 });
  assert.equal(early.room.phase, "lobby");
});

test("leaving sends bye; a bye drops the peer from the lobby or marks them gone mid-race", () => {
  const { host, guest } = lobbyPair();
  const left = run(guest, { type: "leave", now: 3 });
  assert.equal(left.room.phase, "left");
  assert.deepEqual(left.sent, [{ event: "bye", payload: { from: "g1" } }]);

  const h = run(host, from(GUEST, "bye", {}, 3));
  assert.equal(h.room.phase, "waiting");
  assert.equal(h.room.peer, null);
  const g = run(guest, from(HOST, "bye", {}, 3));
  assert.equal(g.room.phase, "error");
  assert.equal(g.room.error, "lost");

  const race = run(playing().host, from(GUEST, "bye", {}, 9));
  assert.equal(race.room.phase, "play");
  assert.equal(race.room.lost, true);
  assert.equal(race.room.gone, true);
  const after = run(race.room, from(GUEST, "hb", {}, 10));
  assert.equal(after.room.lost, true, "a peer who left stays gone");
  assert.equal(run(race.room, { type: "rematch", now: 11 }).room.phase, "play");
});

test("a dropped connection mid-race counts as losing the peer, not an error screen", () => {
  const r = run(playing().host, { type: "fail", now: 9 });
  assert.equal(r.room.phase, "play");
  assert.equal(r.room.lost, true);
});
