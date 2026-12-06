import { test } from "node:test";
import assert from "node:assert/strict";
import { makeVerifier, makeState, challengeFor, authorizeUrl, beginLogin, readCallback, redirectUriFor } from "../src/auth/pkce.js";

const grv = (b) => globalThis.crypto.getRandomValues(b);
const mem = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), size: () => m.size };
};
const redirectUri = "https://example.test/";

test("makeVerifier is 43 base64url chars", () => {
  const v = makeVerifier(grv);
  assert.match(v, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(v, makeVerifier(grv));
  assert.match(makeState(grv), /^[A-Za-z0-9_-]{43}$/);
});

test("challengeFor matches RFC 7636 appendix B", async () => {
  const c = await challengeFor("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk", globalThis.crypto.subtle);
  assert.equal(c, "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
});

test("authorizeUrl has every parameter, scope space-encoded, method S256", () => {
  const u = authorizeUrl({ clientId: "cid", redirectUri, state: "st", challenge: "ch", scope: "a:b c:d" });
  const url = new URL(u);
  const p = url.searchParams;
  assert.equal(p.get("response_type"), "code");
  assert.equal(p.get("client_id"), "cid");
  assert.equal(p.get("redirect_uri"), redirectUri);
  assert.equal(p.get("state"), "st");
  assert.equal(p.get("code_challenge"), "ch");
  assert.equal(p.get("code_challenge_method"), "S256");
  assert.equal(p.get("scope"), "a:b c:d");
  assert.ok(u.includes("scope=a%3Ab%20c%3Ad"), u);
});

async function begin(storage) {
  const url = new URL(await beginLogin({ storage, crypto: globalThis.crypto, redirectUri }));
  return url.searchParams;
}

test("readCallback: ok path clears storage", async () => {
  const s = mem();
  const p = await begin(s);
  assert.equal(s.size(), 2);
  const r = readCallback(`?code=abc&state=${p.get("state")}`, s);
  assert.equal(r.ok, true);
  assert.equal(r.code, "abc");
  assert.match(r.verifier, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await challengeFor(r.verifier, globalThis.crypto.subtle), p.get("code_challenge"));
  assert.equal(s.size(), 0);
});

test("readCallback: state mismatch → invalid_state", async () => {
  const s = mem();
  await begin(s);
  assert.deepEqual(readCallback("?code=abc&state=nope", s), { ok: false, error: "invalid_state" });
  assert.equal(s.size(), 0);
});

test("readCallback: error=access_denied → access_denied", async () => {
  const s = mem();
  const p = await begin(s);
  assert.deepEqual(readCallback(`?error=access_denied&state=${p.get("state")}`, s), { ok: false, error: "access_denied" });
  assert.equal(s.size(), 0);
});

test("readCallback: missing code → missing_code", async () => {
  const s = mem();
  const p = await begin(s);
  assert.deepEqual(readCallback(`?state=${p.get("state")}`, s), { ok: false, error: "missing_code" });
  assert.equal(s.size(), 0);
});

test("readCallback: second read → already_handled", async () => {
  const s = mem();
  const p = await begin(s);
  const search = `?code=abc&state=${p.get("state")}`;
  assert.equal(readCallback(search, s).ok, true);
  assert.deepEqual(readCallback(search, s), { ok: false, error: "already_handled" });
});

test("readCallback: no params → not_callback and keeps pending", async () => {
  const s = mem();
  await begin(s);
  assert.deepEqual(readCallback("", s), { ok: false, error: "not_callback" });
  assert.deepEqual(readCallback("?foo=1", s), { ok: false, error: "not_callback" });
  assert.equal(s.size(), 2);
});

test("redirectUriFor drops a trailing index.html so the URI matches the registered one", () => {
  const site = "https://junjuny0227.github.io";
  assert.equal(redirectUriFor(site, "/santa-overtime/"), "https://junjuny0227.github.io/santa-overtime/");
  assert.equal(redirectUriFor(site, "/santa-overtime/index.html"), "https://junjuny0227.github.io/santa-overtime/");
  assert.equal(redirectUriFor("http://localhost:8080", "/"), "http://localhost:8080/");
  assert.equal(redirectUriFor("http://localhost:8080", "/index.html"), "http://localhost:8080/");
  assert.equal(redirectUriFor(site, "/santa-overtime/notindex.html"), "https://junjuny0227.github.io/santa-overtime/notindex.html");
});
