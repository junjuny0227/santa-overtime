import { test } from "node:test";
import assert from "node:assert/strict";
import { createIdentity } from "../src/ranking/identity.js";

const fake = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
const broken = {
  getItem() { throw new Error("blocked"); },
  setItem() { throw new Error("blocked"); },
};

test("the token is 32 hex characters, made once and kept", () => {
  const s = fake();
  const a = createIdentity(s);
  const t = a.token();
  assert.match(t, /^[0-9a-f]{32}$/);
  assert.equal(a.token(), t);
  assert.equal(createIdentity(s).token(), t); // a reload
});

test("the token comes from crypto.getRandomValues", () => {
  const id = createIdentity(fake(), (bytes) => bytes.fill(0xab));
  assert.equal(id.token(), "ab".repeat(16));
});

test("a junk stored token is replaced", () => {
  const s = fake();
  s.setItem("santa-overtime:token", "not-a-token");
  assert.match(createIdentity(s).token(), /^[0-9a-f]{32}$/);
});

test("the nickname is remembered", () => {
  const s = fake();
  const a = createIdentity(s);
  assert.equal(a.nickname(), "");
  a.setNickname("산타");
  assert.equal(a.nickname(), "산타");
  assert.equal(createIdentity(s).nickname(), "산타");
});

test("blocked or missing storage never throws and keeps both for this page load", () => {
  for (const s of [broken, null]) {
    const id = createIdentity(s);
    assert.equal(id.nickname(), "");
    const t = id.token();
    assert.match(t, /^[0-9a-f]{32}$/);
    assert.equal(id.token(), t);
    assert.doesNotThrow(() => id.setNickname("루돌프"));
    assert.equal(id.nickname(), "루돌프");
  }
});
