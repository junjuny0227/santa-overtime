import { test } from "node:test";
import assert from "node:assert/strict";
import { createLocalProgress, createServerProgress } from "../src/game/progress.js";
import { DEFAULT_KEYS, cleanKeys } from "../src/keymap.js";

const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)) };
};

test("unlock/addCoal/setLook persist across createLocalProgress calls on the same storage", async () => {
  const st = memStorage();
  const p = createLocalProgress(st);
  assert.equal(p.coalTotal, 0);
  p.unlock(["first", "boss"]);
  p.addCoal(3);
  p.addCoal(4);
  p.setLook({ sleigh: "gold", hat: "crown" });
  await p.flush();
  const q = createLocalProgress(st);
  assert.deepEqual([...q.achievements].sort(), ["boss", "first"]);
  assert.equal(q.coalTotal, 7);
  assert.deepEqual(q.look, { sleigh: "gold", hat: "crown" });
});

test("a throwing storage keeps everything in memory", () => {
  const boom = { getItem() { throw new Error("x"); }, setItem() { throw new Error("x"); } };
  const p = createLocalProgress(boom);
  p.unlock(["first"]);
  p.addCoal(2);
  p.setLook({ sleigh: "blue", hat: "none" });
  assert.ok(p.achievements.has("first"));
  assert.equal(p.coalTotal, 2);
  assert.deepEqual(p.look, { sleigh: "blue", hat: "none" });
  assert.doesNotThrow(() => createLocalProgress(undefined).unlock(["x"]));
});

test("corrupt stored JSON falls back to defaults", () => {
  const st = { getItem: () => "{nope", setItem() {} };
  const p = createLocalProgress(st);
  assert.equal(p.coalTotal, 0);
  assert.equal(p.achievements.size, 0);
});

test("a stored look with an unknown hat or sleigh loads as the default", () => {
  const st = { getItem: () => JSON.stringify({ look: { sleigh: "pink", hat: "none" } }), setItem() {} };
  assert.deepEqual(createLocalProgress(st).look, { sleigh: "red", hat: "santa" });
});

function fakeApi() {
  const calls = [];
  const answer = (name) => async (...args) => {
    calls.push([name, ...args]);
    return { status: "ok" };
  };
  return { calls, saveProgress: answer("saveProgress"), setCosmetics: answer("setCosmetics"), setKeys: answer("setKeys") };
}
const PLAYER = { display_name: "2학년 홍길동", sleigh: "gold", hat: "party", achievements: ["first", "perfect10"], coal_total: 5, best: 900 };

test("server progress starts from me(), flush sends the run's new ids and coal once", async () => {
  const api = fakeApi();
  const p = createServerProgress({ api, session: "s1", player: PLAYER });
  assert.deepEqual([...p.achievements].sort(), ["first", "perfect10"]);
  assert.equal(p.coalTotal, 5);
  assert.deepEqual(p.look, { sleigh: "gold", hat: "santa" }, "an unknown hat from the server is cleaned");
  p.unlock(["clear", "first"]);
  p.addCoal(2);
  p.addCoal(1);
  assert.ok(p.achievements.has("clear"));
  assert.equal(p.coalTotal, 8);
  assert.deepEqual(api.calls, [], "nothing is sent mid-run");
  assert.deepEqual(await p.flush(), { status: "ok" });
  assert.deepEqual(api.calls, [["saveProgress", "s1", ["clear"], 3]]);
  await p.flush();
  assert.equal(api.calls.length, 1, "already sent");
});

test("flush with nothing new sends nothing", async () => {
  const api = fakeApi();
  const p = createServerProgress({ api, session: "s1", player: PLAYER });
  p.unlock(["first"]);
  p.addCoal(0);
  assert.deepEqual(await p.flush(), { status: "none" });
  assert.deepEqual(api.calls, []);
});

test("a failed flush keeps the run's progress for the next one and reports it unsent", async () => {
  const api = fakeApi();
  let status = "auth";
  api.saveProgress = async (...args) => (api.calls.push(["saveProgress", ...args]), { status });
  const p = createServerProgress({ api, session: "s1", player: { display_name: "x" } });
  assert.deepEqual(p.look, { sleigh: "red", hat: "santa" });
  assert.equal(p.coalTotal, 0);
  p.unlock(["clear"]);
  p.addCoal(2);
  assert.deepEqual(await p.flush(), { status: "auth" });
  assert.deepEqual(p.unsent(), { unlocked: ["clear"], coal: 2 });
  status = "ok";
  await p.flush();
  assert.deepEqual(api.calls.at(-1), ["saveProgress", "s1", ["clear"], 2]);
  assert.deepEqual(p.unsent(), { unlocked: [], coal: 0 });
});

test("setLook saves the look on the server at once", () => {
  const api = fakeApi();
  const p = createServerProgress({ api, session: "s1", player: PLAYER });
  p.setLook({ sleigh: "blue", hat: "crown" });
  assert.deepEqual(p.look, { sleigh: "blue", hat: "crown" });
  assert.deepEqual(api.calls, [["setCosmetics", "s1", "blue", "crown"]]);
});

test("server keys: null from me() is the defaults, a saved map is cleaned", () => {
  const api = fakeApi();
  assert.deepEqual(createServerProgress({ api, session: "s1", player: { ...PLAYER, keys: null } }).keys, DEFAULT_KEYS);
  assert.deepEqual(createServerProgress({ api, session: "s1", player: PLAYER }).keys, DEFAULT_KEYS);
  const p = createServerProgress({ api, session: "s1", player: { ...PLAYER, keys: { bear: ["KeyA"] } } });
  assert.deepEqual(p.keys.bear, ["KeyA"]);
  assert.deepEqual(p.keys, cleanKeys({ bear: ["KeyA"] }));
});

test("server setKeys cleans the map and saves it with api.setKeys", async () => {
  const api = fakeApi();
  const p = createServerProgress({ api, session: "s1", player: PLAYER });
  const raw = { bear: ["KeyQ", "KeyQ", "Enter"], up: ["KeyW"] };
  assert.deepEqual(await p.setKeys(raw), { status: "ok" });
  assert.deepEqual(p.keys, cleanKeys(raw));
  assert.deepEqual(api.calls, [["setKeys", "s1", cleanKeys(raw)]]);
});

test("local setKeys persists across createLocalProgress calls on the same storage", () => {
  const st = memStorage();
  const p = createLocalProgress(st);
  assert.deepEqual(p.keys, DEFAULT_KEYS);
  assert.equal(p.setKeys({ bear: ["KeyQ"] }), undefined);
  assert.deepEqual(p.keys, cleanKeys({ bear: ["KeyQ"] }));
  assert.deepEqual(createLocalProgress(st).keys, cleanKeys({ bear: ["KeyQ"] }));
});

test("stored keys that are junk load as the defaults", () => {
  const st = { getItem: () => JSON.stringify({ keys: "junk" }), setItem() {} };
  assert.deepEqual(createLocalProgress(st).keys, DEFAULT_KEYS);
});
