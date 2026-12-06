import { test } from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../src/versus/session.js";

// A pretend Realtime server: every socket joins at once, and a broadcast reaches the other sockets on its topic.
function broker() {
  const sockets = [];
  class Socket {
    constructor(url) {
      this.url = url;
      this.readyState = 1;
      sockets.push(this);
      queueMicrotask(() => this.onopen?.());
    }
    send(text) {
      const m = JSON.parse(text);
      if (m.event === "phx_join") {
        this.topic = m.topic;
        queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ topic: m.topic, event: "phx_reply", ref: m.ref, payload: { status: "ok", response: {} } }) }));
      } else if (m.event === "broadcast") {
        for (const s of sockets) if (s !== this && s.topic === m.topic && s.readyState === 1) s.onmessage?.({ data: JSON.stringify({ topic: m.topic, event: "broadcast", ref: null, payload: m.payload }) });
      }
    }
    close() {
      this.readyState = 3;
    }
  }
  return Socket;
}

const timers = { setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {} };
const ranking = { url: "https://x.supabase.co", anonKey: "k" };
const flush = () => new Promise((r) => setTimeout(r, 0));

test("a host and a guest meet over the socket, start, and the guest leaves", async () => {
  const WebSocket = broker();
  let t = 0;
  const seen = { host: [], guest: [] };
  const make = (role, me) =>
    createSession({ ranking, WebSocket, timers, now: () => t, role, code: "ABCD", me, sample: () => null, onChange: (room, events) => seen[role].push(...events.map((e) => e.type)) });
  const host = make("host", { id: "h", name: "산타", sleigh: "red", hat: "santa" });
  await flush();
  assert.equal(host.room.phase, "waiting");
  const guest = make("guest", { id: "g", name: "루돌프", sleigh: "gold", hat: "crown" });
  await flush();
  assert.equal(guest.room.phase, "lobby");
  assert.equal(host.room.phase, "lobby");
  assert.equal(host.room.peer.name, "루돌프");
  assert.equal(guest.room.peer.name, "산타");

  t = 1;
  host.dispatch({ type: "start" });
  assert.deepEqual(seen.host.at(-1), "start");
  assert.deepEqual(seen.guest.at(-1), "start");
  assert.equal(guest.room.phase, "play");

  guest.close();
  assert.equal(host.room.lost, true);
  assert.equal(host.room.gone, true);
  assert.ok(host.stats.sent >= 2 && host.stats.received >= 2);
});

test("a socket that cannot connect is unreachable", async () => {
  const states = [];
  const s = createSession({ ranking, WebSocket: function () { throw new Error("blocked"); }, timers, now: () => 0, role: "host", code: "ABCD", me: { id: "h", name: "a", sleigh: "red", hat: "santa" }, sample: () => null, onChange: (room) => states.push(room.phase) });
  assert.equal(s.room.phase, "error");
  assert.equal(s.room.error, "unreachable");
});
