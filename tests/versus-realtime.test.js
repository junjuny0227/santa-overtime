import { test } from "node:test";
import assert from "node:assert/strict";
import { createRealtime, realtimeUrl } from "../src/versus/realtime.js";

// A WebSocket stand-in: records what the client sends and lets the test play the server.
class FakeSocket {
  static last = null;
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.sent = [];
    this.closed = false;
    FakeSocket.last = this;
  }
  send(text) {
    this.sent.push(JSON.parse(text));
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  serve(msg) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

function fakeTimers() {
  const t = { now: 0, jobs: [], id: 0 };
  const add = (fn, ms, every) => (t.jobs.push({ id: ++t.id, fn, at: t.now + ms, ms, every }), t.id);
  t.setInterval = (fn, ms) => add(fn, ms, true);
  t.setTimeout = (fn, ms) => add(fn, ms, false);
  t.clearInterval = t.clearTimeout = (id) => (t.jobs = t.jobs.filter((j) => j.id !== id));
  t.advance = (ms) => {
    const end = t.now + ms;
    for (;;) {
      const next = t.jobs.filter((j) => j.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      t.now = next.at;
      if (next.every) next.at += next.ms;
      else t.jobs = t.jobs.filter((j) => j !== next);
      next.fn();
    }
    t.now = end;
  };
  return t;
}

function connect() {
  const timers = fakeTimers(), statuses = [], messages = [];
  const rt = createRealtime({
    url: "wss://x.supabase.co/realtime/v1/websocket?apikey=k&vsn=1.0.0",
    topic: "santa-ABCD",
    WebSocket: FakeSocket,
    timers,
    onStatus: (s) => statuses.push(s),
    onMessage: (event, payload) => messages.push([event, payload]),
  });
  return { rt, ws: FakeSocket.last, timers, statuses, messages };
}

const joinOk = (ws) => ws.serve({ topic: "realtime:santa-ABCD", event: "phx_reply", ref: ws.sent[0].ref, payload: { status: "ok", response: {} } });

test("the socket URL is the project's realtime endpoint with the key and the 1.0.0 serializer", () => {
  assert.equal(
    realtimeUrl("https://abc.supabase.co", "sb_publishable_x"),
    "wss://abc.supabase.co/realtime/v1/websocket?apikey=sb_publishable_x&vsn=1.0.0",
  );
});

test("on open it joins a public broadcast topic without self echo, ack or presence", () => {
  const { ws } = connect();
  assert.equal(ws.sent.length, 0);
  ws.open();
  assert.deepEqual(ws.sent[0], {
    topic: "realtime:santa-ABCD",
    event: "phx_join",
    payload: { config: { broadcast: { self: false, ack: false }, presence: { key: "" }, private: false } },
    ref: "1",
    join_ref: "1",
  });
});

test("an ok join reply reports joined; broadcasts go out in the Phoenix broadcast frame", () => {
  const { rt, ws, statuses } = connect();
  ws.open();
  assert.equal(rt.send("hb", { from: "a" }), false, "nothing is sent before the join is confirmed");
  joinOk(ws);
  assert.deepEqual(statuses, ["joined"]);
  assert.equal(rt.send("hb", { from: "a" }), true);
  const m = ws.sent.at(-1);
  assert.deepEqual({ ...m, ref: undefined }, {
    topic: "realtime:santa-ABCD",
    event: "broadcast",
    payload: { type: "broadcast", event: "hb", payload: { from: "a" } },
    ref: undefined,
    join_ref: "1",
  });
  assert.notEqual(m.ref, ws.sent[0].ref, "every push has its own ref");
  assert.equal(rt.sent, 1);
});

test("incoming broadcasts reach onMessage; other topics and system frames do not", () => {
  const { ws, messages } = connect();
  ws.open();
  joinOk(ws);
  ws.serve({ topic: "realtime:santa-ABCD", event: "broadcast", ref: null, payload: { type: "broadcast", event: "state", payload: { y: 40 } } });
  ws.serve({ topic: "realtime:santa-ZZZZ", event: "broadcast", ref: null, payload: { type: "broadcast", event: "state", payload: { y: 1 } } });
  ws.serve({ topic: "realtime:santa-ABCD", event: "system", ref: null, payload: { status: "ok" } });
  ws.serve({ topic: "phoenix", event: "phx_reply", ref: "9", payload: { status: "ok", response: {} } });
  ws.onmessage({ data: "not json" });
  assert.deepEqual(messages, [["state", { y: 40 }]]);
});

test("a heartbeat goes to the phoenix topic every 25 s while open, and stops on close", () => {
  const { rt, ws, timers } = connect();
  ws.open();
  joinOk(ws);
  timers.advance(24_999);
  assert.equal(ws.sent.filter((m) => m.event === "heartbeat").length, 0);
  timers.advance(1);
  timers.advance(25_000);
  const beats = ws.sent.filter((m) => m.event === "heartbeat");
  assert.equal(beats.length, 2);
  assert.deepEqual({ ...beats[0], ref: undefined }, { topic: "phoenix", event: "heartbeat", payload: {}, ref: undefined });
  rt.close();
  assert.equal(ws.closed, true);
  timers.advance(60_000);
  assert.equal(ws.sent.filter((m) => m.event === "heartbeat").length, 2);
});

test("a refused join reports error and closes the socket", () => {
  const { ws, statuses } = connect();
  ws.open();
  ws.serve({ topic: "realtime:santa-ABCD", event: "phx_reply", ref: "1", payload: { status: "error", response: { reason: "Unauthorized" } } });
  assert.deepEqual(statuses, ["error"]);
  assert.equal(ws.closed, true);
});

test("no join reply within 5 s is an error", () => {
  const { ws, statuses, timers } = connect();
  ws.open();
  timers.advance(4_999);
  assert.deepEqual(statuses, []);
  timers.advance(1);
  assert.deepEqual(statuses, ["error"]);
  assert.equal(ws.closed, true);
});

test("a socket error or close, or a channel error, is reported once as closed", () => {
  for (const kill of [(ws) => ws.onerror?.({}), (ws) => ws.onclose?.({}), (ws) => ws.serve({ topic: "realtime:santa-ABCD", event: "phx_error", ref: "1", payload: {} })]) {
    const { ws, statuses, rt } = connect();
    ws.open();
    joinOk(ws);
    kill(ws);
    ws.onclose?.({});
    assert.deepEqual(statuses, ["joined", "closed"]);
    assert.equal(rt.send("hb", {}), false);
  }
});

test("closing it ourselves reports nothing and a constructor that throws is a closed status", () => {
  const { ws, statuses, rt } = connect();
  ws.open();
  joinOk(ws);
  rt.close();
  ws.onclose?.({});
  assert.deepEqual(statuses, ["joined"]);

  const got = [];
  createRealtime({ url: "bad", topic: "t", WebSocket: function () { throw new Error("no"); }, timers: fakeTimers(), onStatus: (s) => got.push(s), onMessage() {} });
  assert.deepEqual(got, ["closed"]);
});
