import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, reduce, makeCode, cleanCode, codeOk, cleanRun, peerCard, CODE_ALPHABET } from "../src/versus/room.js";

const HOST = { id: "h1", name: "산타", sleigh: "red", hat: "santa" };
const GUEST = { id: "g1", name: "루돌프", sleigh: "blue", hat: "antler" };
// what each says about itself in a hello or welcome
const card = ({ name, sleigh, hat }) => ({ name, sleigh, hat });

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
// start, state and hb carry the race round; these tests are in round 1 unless they say otherwise
const ROUNDED = new Set(["start", "state", "hb"]);
const from = (peer, event, payload = {}, now = 0) => ({
  type: "recv",
  event,
  payload: { from: peer.id, ...(ROUNDED.has(event) ? { round: 1 } : {}), ...payload },
  now,
});
const sample = (extra = {}) => ({ t: 1, y: 60, score: 100, hearts: 3, stage: 0, state: "play", ...extra });

// a host and a guest in the lobby at t = 1
function lobbyPair() {
  const host = run(createRoom({ role: "host", code: "ABCD", me: HOST }), { type: "joined", now: 0 }, from(GUEST, "hello", card(GUEST), 1)).room;
  const guest = run(createRoom({ role: "guest", code: "ABCD", me: GUEST }), { type: "joined", now: 0 }, from(HOST, "welcome", { ...card(HOST), to: GUEST.id }, 1)).room;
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
    { event: "hello", payload: { from: "g1", name: "루돌프", sleigh: "blue", hat: "antler" } },
    { event: "hello", payload: { from: "g1", name: "루돌프", sleigh: "blue", hat: "antler" } },
  ]);
});

test("the host welcomes the first guest, and the guest enters the lobby on a welcome addressed to it", () => {
  const h = run(createRoom({ role: "host", code: "ABCD", me: HOST }), { type: "joined", now: 0 }, from(GUEST, "hello", card(GUEST), 1));
  assert.equal(h.room.phase, "lobby");
  assert.deepEqual(h.room.peer, { id: "g1", name: "루돌프", look: { sleigh: "blue", hat: "antler" } });
  assert.deepEqual(h.sent, [{ event: "welcome", payload: { from: "h1", name: "산타", sleigh: "red", hat: "santa", to: "g1" } }]);
  assert.deepEqual(names(h.events), ["peer"]);

  const g0 = run(createRoom({ role: "guest", code: "ABCD", me: GUEST }), { type: "joined", now: 0 });
  const other = run(g0.room, from(HOST, "welcome", { ...card(HOST), to: "someone-else" }, 1));
  assert.equal(other.room.phase, "joining", "a welcome for another guest is not mine");
  const g = run(g0.room, from(HOST, "welcome", { ...card(HOST), to: "g1" }, 1));
  assert.equal(g.room.phase, "lobby");
  assert.deepEqual(g.room.peer, { id: "h1", name: "산타", look: { sleigh: "red", hat: "santa" } });
  assert.deepEqual(names(g.events), ["peer"]);
});

test("a repeated hello from the same guest is welcomed again; a different guest is told the room is full", () => {
  const { host } = lobbyPair();
  const again = run(host, from(GUEST, "hello", card(GUEST), 2));
  assert.deepEqual(names(again.sent), ["welcome"]);
  assert.equal(again.room.phase, "lobby");
  const third = { id: "x9", name: "셋째", sleigh: "red", hat: "santa" };
  const full = run(host, from(third, "hello", card(third), 2));
  assert.deepEqual(full.sent, [{ event: "full", payload: { from: "h1", to: "x9" } }]);
  assert.deepEqual(full.room.peer, { id: "g1", name: "루돌프", look: { sleigh: "blue", hat: "antler" } });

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
  const hb = { event: "hb", payload: { from: "h1", round: 0, phase: "lobby" } };
  assert.deepEqual(r.sent, [hb, hb]);
});

test("only the host starts, and only with a guest; a start reaches the guest at once", () => {
  const alone = run(run(createRoom({ role: "host", code: "ABCD", me: HOST }), { type: "joined", now: 0 }).room, { type: "start", now: 1 });
  assert.equal(alone.room.phase, "waiting");
  assert.deepEqual(alone.sent, []);

  const { host, guest } = lobbyPair();
  const h = run(host, { type: "start", now: 2 });
  assert.equal(h.room.phase, "play");
  assert.deepEqual(h.sent, [{ event: "start", payload: { from: "h1", round: 1 } }]);
  assert.equal(h.room.round, 1);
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
  assert.deepEqual(r.sent[0].payload, { from: "h1", round: 1, ...sample({ t: 0 }) });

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
  const fin = run(host, from(GUEST, "state", sample({ score: 700 }), 49.9), { type: "finish", now: 50, mine: sample({ score: 900, state: "out" }) });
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

// ---- lost one-shot messages: broadcast is at-most-once, so the repeated hb/state must make up for them

// what `side` sent, delivered to `room` at `now` (each a recv action)
const deliver = (sent, sender, now) => sent.map((m) => ({ type: "recv", event: m.event, payload: m.payload, now }));
// tick a room from t0 to t1 at the session's 8 Hz, collecting what it sends
function tickFor(room, t0, t1, mine) {
  const actions = [];
  for (let t = t0; t <= t1 + 1e-9; t += 1 / 8) actions.push({ type: "tick", now: t, mine });
  return run(room, ...actions);
}

test("a lost start: the guest starts on the host's first race state", () => {
  const { host, guest } = lobbyPair();
  const h = run(host, { type: "start", now: 2 }); // its start never arrives
  const states = tickFor(h.room, 2, 2.2, sample());
  assert.ok(states.sent.some((m) => m.event === "state" && m.payload.round === 1));
  const g = run(guest, ...deliver(states.sent, HOST, 2.3));
  assert.equal(g.room.phase, "play");
  assert.equal(g.room.round, 1);
  assert.deepEqual(names(g.events)[0], "start");
  assert.equal(g.room.peerRun.state, "play", "the state that started it is kept too");
  // an old round's state (from before a rematch) starts nothing
  const old = run(lobbyPair().guest, from(HOST, "state", { ...sample(), round: 0 }, 3));
  assert.equal(old.room.phase, "lobby");
});

test("a lost final state: the result-phase hb repeats my final run within 2 s", () => {
  let { host, guest } = playing();
  host = run(host, from(GUEST, "state", sample({ score: 50 }), 9)).room;
  const fin = run(guest, from(HOST, "state", sample(), 9.5), { type: "finish", now: 10, mine: sample({ score: 777, state: "out" }) });
  // the final state is dropped; then the guest's result heartbeats
  const hbs = tickFor(fin.room, 10.125, 12, null);
  const hb = hbs.sent.find((m) => m.event === "hb");
  assert.ok(hb, "an hb within 2 s");
  assert.equal(hb.payload.phase, "result");
  assert.deepEqual(hb.payload.final, sample({ score: 777, state: "out" }));
  const h = run(host, ...deliver([hb], GUEST, 12));
  assert.equal(h.room.peerRun.state, "out");
  assert.equal(h.room.peerRun.score, 777);
  // applying it again changes nothing
  const again = run(h.room, ...deliver([hb], GUEST, 14));
  assert.deepEqual(again.room.peerRun, h.room.peerRun);
  assert.deepEqual(again.events, []);
});

function bothInResult() {
  let { host, guest } = playing();
  host = run(host, from(GUEST, "state", sample(), 9), { type: "finish", now: 10, mine: sample({ state: "done" }) }).room;
  guest = run(guest, from(HOST, "state", sample(), 9), { type: "finish", now: 10, mine: sample({ state: "done" }) }).room;
  return { host, guest };
}

test("a lost rematch (the host's): the host's lobby hb brings the guest back to the lobby", () => {
  let { host, guest } = bothInResult();
  const g = run(guest, { type: "rematch", now: 11 });
  host = run(host, ...deliver(g.sent, GUEST, 11)).room;
  const h = run(host, { type: "rematch", now: 12 }); // its rematch never arrives
  assert.equal(h.room.phase, "lobby");
  assert.equal(g.room.phase, "result");
  const hbs = tickFor(h.room, 12.125, 14.2, null);
  const back = run(g.room, ...deliver(hbs.sent, HOST, 14.2));
  assert.equal(back.room.phase, "lobby");
});

test("a lost rematch (the guest's): the guest's lobby hb brings the host back to the lobby", () => {
  let { host, guest } = bothInResult();
  const h = run(host, { type: "rematch", now: 11 });
  guest = run(guest, ...deliver(h.sent, HOST, 11)).room;
  const g = run(guest, { type: "rematch", now: 12 }); // dropped
  assert.equal(g.room.phase, "lobby");
  assert.equal(h.room.phase, "result");
  const hbs = tickFor(g.room, 12.125, 14.2, null);
  assert.equal(run(h.room, ...deliver(hbs.sent, GUEST, 14.2)).room.phase, "lobby");
});

test("a lost rematch asked first: its flag in the next result hb is enough", () => {
  let { host, guest } = bothInResult();
  const h = run(host, { type: "rematch", now: 11 }); // dropped
  const hbs = tickFor(h.room, 11.125, 13.2, null);
  assert.ok(hbs.sent.some((m) => m.event === "hb" && m.payload.rematch === true));
  guest = run(guest, ...deliver(hbs.sent.filter((m) => m.event === "hb"), HOST, 13.2)).room;
  assert.equal(guest.rematch.peer, true);
  assert.equal(run(guest, { type: "rematch", now: 14 }).room.phase, "lobby");
});

test("a lost rematch and then a start: a guest still on the result screen joins the new round", () => {
  let { host, guest } = bothInResult();
  const g = run(guest, { type: "rematch", now: 11 });
  host = run(host, ...deliver(g.sent, GUEST, 11), { type: "rematch", now: 12 }).room; // host's rematch dropped
  const h = run(host, { type: "start", now: 12.5 });
  assert.equal(h.room.round, 2);
  // the explicit start reaches the guest on the result screen
  const viaStart = run(g.room, ...deliver(h.sent, HOST, 12.6));
  assert.equal(viaStart.room.phase, "play");
  assert.equal(viaStart.room.round, 2);
  // or, with the start lost too, the first state of round 2 does
  const states = tickFor(h.room, 12.5, 12.8, sample());
  const viaState = run(g.room, ...deliver(states.sent, HOST, 12.9));
  assert.equal(viaState.room.phase, "play");
  assert.equal(viaState.room.round, 2);
});

// ---- a disconnect decides a result for good

test("a result decided by a disconnect stays decided when the peer is heard again", () => {
  const { host } = bothInResult();
  const quiet = run(host, { type: "tick", now: 14.1 });
  assert.equal(quiet.room.lost, true);
  assert.equal(quiet.room.gone, true);
  assert.ok(quiet.sent.some((m) => m.event === "bye"), "they are told, in case they can still hear");
  const before = quiet.room.peerRun;
  const later = run(quiet.room, from(GUEST, "hb", { phase: "result", final: sample({ score: 99999, state: "done" }), rematch: true }, 15), from(GUEST, "state", sample({ score: 99999 }), 15));
  assert.equal(later.room.lost, true);
  assert.deepEqual(later.room.peerRun, before);
  assert.equal(run(later.room, { type: "rematch", now: 16 }).room.rematch.me, false, "no rematch with a peer who is gone");

  // finishing while the peer is already lost settles it the same way
  const { host: h2 } = playing();
  const lost = run(h2, { type: "tick", now: 8, mine: sample() }, { type: "finish", now: 9, mine: sample({ state: "out" }) });
  assert.equal(lost.room.gone, true);
});

// ---- hostile payloads

test("a peer's run is cleaned: finite numbers in range, a known state, else dropped", () => {
  assert.deepEqual(cleanRun(sample()), sample());
  for (const bad of [
    { y: "50" },
    { score: NaN },
    { score: Infinity },
    { t: -Infinity },
    { hearts: null },
    { state: "constructor" },
    { state: "__proto__" },
    { state: 1 },
  ])
    assert.equal(cleanRun(sample(bad)), null, JSON.stringify(bad));
  assert.equal(cleanRun(null), null);
  assert.equal(cleanRun("x"), null);
  assert.deepEqual(cleanRun(sample({ y: 9999, score: 1e12, hearts: 99, stage: 7, t: -3 })), sample({ y: 180, score: 215000, hearts: 3, stage: 2, t: 0 }));
  assert.deepEqual(cleanRun(sample({ y: -4, score: -5.5, hearts: -1, stage: -1 })), sample({ y: 0, score: 0, hearts: 0, stage: 0 }));
  assert.equal(cleanRun(sample({ score: 12.7 })).score, 12);
});

test("hello and welcome carry name and look", () => {
  const h = run(createRoom({ role: "host", code: "ABCD", me: HOST }), { type: "joined", now: 0 }, from(GUEST, "hello", card(GUEST), 1));
  const welcome = h.sent.find((m) => m.event === "welcome").payload;
  assert.deepEqual(welcome, { from: "h1", name: "산타", sleigh: "red", hat: "santa", to: "g1" });
  assert.ok(!("nick" in welcome));
  const g = run(createRoom({ role: "guest", code: "ABCD", me: GUEST }), { type: "joined", now: 0 });
  assert.deepEqual(g.sent[0].payload, { from: "g1", name: "루돌프", sleigh: "blue", hat: "antler" });
  assert.deepEqual(h.room.peer.look, { sleigh: "blue", hat: "antler" });
});

test("a peer card's name follows the nickname rule (else 친구); an unknown hat is the default", () => {
  assert.deepEqual(peerCard({ name: "가".repeat(40), sleigh: "gold", hat: "tophat" }), { name: "친구", look: { sleigh: "gold", hat: "santa" } });
  assert.deepEqual(peerCard({ name: "  김산타  ", sleigh: "green", hat: "crown" }), { name: "김산타", look: { sleigh: "green", hat: "crown" } });
  assert.equal(peerCard({ name: "Santa_99" }).name, "Santa_99");
  assert.equal(peerCard({ name: "가".repeat(10) }).name, "가".repeat(10));
  assert.equal(peerCard({ name: "가".repeat(11) }).name, "친구", "11 characters");
  assert.equal(peerCard({ name: "개새끼" }).name, "친구", "a bad word");
  assert.equal(peerCard({ name: "xFuCkx" }).name, "친구", "a bad word, any case");
  assert.equal(peerCard({ name: "a  b" }).name, "친구", "double space");
  for (const name of ["", "   ", 42, undefined, null, ["x"]]) assert.equal(peerCard({ name }).name, "친구", JSON.stringify(name));
  assert.deepEqual(peerCard(undefined), { name: "친구", look: { sleigh: "red", hat: "santa" } });
  assert.equal(peerCard({ name: "<b>x</b>" }).name, "친구", "markup is not a nickname");
  const h = run(run(createRoom({ role: "host", code: "ABCD", me: HOST }), { type: "joined", now: 0 }).room, from(GUEST, "hello", { name: "x".repeat(40), sleigh: 5, hat: "crown" }, 1));
  assert.deepEqual(h.room.peer, { id: "g1", name: "친구", look: { sleigh: "red", hat: "crown" } });
  const g = run(run(createRoom({ role: "guest", code: "ABCD", me: GUEST }), { type: "joined", now: 0 }).room, from(HOST, "welcome", { name: "산타", to: "g1" }, 1));
  assert.deepEqual(g.room.peer, { id: "h1", name: "산타", look: { sleigh: "red", hat: "santa" } });
});

test("hostile race messages are dropped and never reach the game", () => {
  const { host } = playing();
  const r = run(
    host,
    from(GUEST, "state", sample({ y: "50" }), 3),
    from(GUEST, "state", sample({ score: NaN }), 3),
    from(GUEST, "state", sample({ score: Infinity }), 3),
    from(GUEST, "state", sample({ state: "constructor" }), 3),
    from(GUEST, "state", { ...sample(), round: "1" }, 3),
    { type: "recv", event: "state", payload: { ...sample(), round: 1, from: { id: "g1" } }, now: 3 },
  );
  assert.equal(r.room.peerRun, null);
  assert.deepEqual(r.events, []);
  const ok = run(r.room, from(GUEST, "state", sample({ y: 1e6, score: 1e9 }), 4));
  assert.deepEqual(ok.events, [{ type: "peerState", s: sample({ y: 180, score: 215000 }) }]);
});

test("a peer whose run is already final is not settled away by a quiet spell: they come back and rematch works", () => {
  let { host } = bothInResult();
  host = run(host, from(GUEST, "state", sample({ score: 400, state: "done" }), 10.5)).room;
  const quiet = run(host, { type: "tick", now: 16 });
  assert.equal(quiet.room.lost, true);
  assert.equal(quiet.room.gone, false, "the result cannot flip any more: nothing to lock");
  assert.ok(!quiet.sent.some((m) => m.event === "bye"));
  const back = run(quiet.room, from(GUEST, "hb", { phase: "result", final: sample({ score: 400, state: "done" }), rematch: true }, 17));
  assert.equal(back.room.lost, false);
  assert.equal(back.room.rematch.peer, true);
  assert.equal(run(back.room, { type: "rematch", now: 18 }).room.phase, "lobby");
});

test("a side that settled the peer away sends no more hb, so a peer that missed the bye times out too", () => {
  const { host } = bothInResult();
  const settled = run(host, { type: "tick", now: 14.1 });
  assert.equal(settled.room.gone, true);
  const later = tickFor(settled.room, 14.2, 30, null);
  assert.deepEqual(later.sent.filter((m) => m.event === "hb"), []);
});
