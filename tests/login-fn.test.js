import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { login, eligible, displayName } from "../supabase/functions/datagsm-login/login.js";

const TOKEN_URL = "https://oauth.authorization.datagsm.kr/v1/oauth/token";
const USERINFO_URL = "https://oauth.resource.datagsm.kr/userinfo";
const SUPABASE_URL = "https://example.supabase.co";
const RPC_URL = `${SUPABASE_URL}/rest/v1/rpc/login_player`;
const REDIRECT = "https://junjuny0227.github.io/santa-overtime/";

const env = {
  CLIENT_ID: "client-1",
  CLIENT_SECRET: "secret-1",
  SUPABASE_URL,
  SERVICE_ROLE_KEY: "service-key",
  ALLOWED_REDIRECTS: [REDIRECT, "http://localhost:8080/"],
};

const body = { code: "code-1", code_verifier: "v".repeat(43), redirect_uri: REDIRECT };

const student = {
  id: 42,
  email: "s24001@gsm.hs.kr",
  status: "ACTIVE",
  objectType: "STUDENT",
  student: { name: "홍길동", grade: 2, classNum: 1, number: 3, studentNumber: 2103, role: "GENERAL_STUDENT" },
  teacher: null,
};

const json = (status, data) => ({ ok: status >= 200 && status < 300, status, json: async () => data, text: async () => JSON.stringify(data) });

/** A fetch that answers by URL and records every call. */
function fakeFetch(routes) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const route = routes[String(url)];
    if (!route) throw new Error(`unexpected fetch ${url}`);
    return route(init);
  };
  return { fetch, calls };
}

const sha256Hex = async (s) => createHash("sha256").update(s).digest("hex");
const randomBytes = (n) => new Uint8Array(n).map((_, i) => i);

function happyRoutes(info = student) {
  return {
    [TOKEN_URL]: () => json(200, { access_token: "at-1", token_type: "Bearer", expires_in: 3600, refresh_token: "rt-1" }),
    [USERINFO_URL]: () => json(200, info),
    [RPC_URL]: () => ({ ok: true, status: 204, json: async () => null, text: async () => "" }),
  };
}

test("happy path: JSON exchange with code_verifier and client_secret, bearer userinfo, login_player with sha256(token) and no email, raw token returned", async () => {
  const { fetch, calls } = fakeFetch(happyRoutes());
  const res = await login({ body, env, fetch, randomBytes, sha256Hex });

  assert.equal(res.status, 200);
  const expectedToken = Array.from(randomBytes(32), (b) => b.toString(16).padStart(2, "0")).join("");
  assert.deepEqual(res.json, { token: expectedToken, player: { display_name: "2103 홍길동" } });

  assert.deepEqual(calls.map((c) => c.url), [TOKEN_URL, USERINFO_URL, RPC_URL]);

  const [tokenCall, infoCall, rpcCall] = calls;
  assert.equal(tokenCall.init.method, "POST");
  assert.equal(tokenCall.init.headers["Content-Type"], "application/json");
  assert.equal(tokenCall.init.headers.Authorization, undefined, "secret in the body only, no Basic auth");
  assert.deepEqual(JSON.parse(tokenCall.init.body), {
    grant_type: "authorization_code",
    code: "code-1",
    client_id: "client-1",
    redirect_uri: REDIRECT,
    code_verifier: "v".repeat(43),
    client_secret: "secret-1",
  });

  assert.equal(infoCall.init.headers.Authorization, "Bearer at-1");

  assert.equal(rpcCall.init.method, "POST");
  assert.equal(rpcCall.init.headers.apikey, "service-key");
  assert.equal(rpcCall.init.headers.Authorization, "Bearer service-key");
  const args = JSON.parse(rpcCall.init.body);
  assert.deepEqual(args, {
    p_id: 42,
    p_display: "2103 홍길동",
    p_object_type: "STUDENT",
    p_grade: 2,
    p_token_hash: createHash("sha256").update(expectedToken).digest("hex"),
  });
  assert.ok(!rpcCall.init.body.includes("gsm.hs.kr"), "no email to the database");
  assert.ok(!JSON.stringify(res.json).includes("at-1") && !JSON.stringify(res.json).includes("rt-1"), "no DataGSM tokens returned");
});

test("a redirect_uri off the list is 400 and nothing is fetched", async () => {
  const { fetch, calls } = fakeFetch(happyRoutes());
  const res = await login({ body: { ...body, redirect_uri: "https://evil.example/" }, env, fetch, randomBytes, sha256Hex });
  assert.equal(res.status, 400);
  assert.equal(calls.length, 0);
  for (const bad of [null, {}, { ...body, code: "" }, { ...body, code_verifier: 5 }]) {
    assert.equal((await login({ body: bad, env, fetch, randomBytes, sha256Hex })).status, 400);
  }
  assert.equal(calls.length, 0);
});

test("invalid_grant → 401 exchange", async () => {
  const routes = happyRoutes();
  routes[TOKEN_URL] = () => json(400, { error: "invalid_grant", error_description: "expired" });
  const { fetch, calls } = fakeFetch(routes);
  const res = await login({ body, env, fetch, randomBytes, sha256Hex });
  assert.deepEqual(res, { status: 401, json: { error: "exchange" }, reason: "token 400 invalid_grant keys=error,error_description" });
  assert.equal(calls.length, 1);
});

test("the exchange reason never carries values: a 200 without access_token logs only its keys", async () => {
  const routes = happyRoutes();
  routes[TOKEN_URL] = () => json(200, { data: { access_token: "at-secret" }, error: "x y <script>" });
  const { fetch } = fakeFetch(routes);
  const res = await login({ body, env, fetch, randomBytes, sha256Hex });
  assert.equal(res.status, 401);
  assert.equal(res.reason, "token 200 - keys=data,error");
  assert.ok(!res.reason.includes("at-secret"));
});

test("a failed userinfo is 502 and nothing is stored", async () => {
  const routes = happyRoutes();
  routes[USERINFO_URL] = () => json(401, { error: "invalid_token" });
  const { fetch, calls } = fakeFetch(routes);
  const res = await login({ body, env, fetch, randomBytes, sha256Hex });
  assert.equal(res.status, 502);
  assert.ok(!calls.some((c) => c.url === RPC_URL));
});

test("PENDING teacher, WITHDRAWN student, null objectType → 403", async () => {
  const teacher = { id: 7, status: "ACTIVE", objectType: "TEACHER", student: null, teacher: { name: "김철수", department: "SW" } };
  const outsiders = [
    { ...teacher, status: "PENDING" },
    { ...student, student: { ...student.student, role: "WITHDRAWN" } },
    { ...student, objectType: null, student: null },
  ];
  for (const info of outsiders) {
    assert.equal(eligible(info), false);
    const { fetch, calls } = fakeFetch(happyRoutes(info));
    const res = await login({ body, env, fetch, randomBytes, sha256Hex });
    assert.deepEqual(res, { status: 403, json: { error: "not_allowed" } });
    assert.ok(!calls.some((c) => c.url === RPC_URL));
  }
  assert.equal(eligible(teacher), true);
  assert.equal(eligible(student), true);
  assert.equal(eligible({ ...student, student: { ...student.student, role: "GRADUATE" } }), true);
});

test("displayName: 2103 홍길동 (학번) / built from grade-class-number / 2학년 홍길동 / 졸업생 홍길동 / 김철수 선생님", () => {
  const s = (patch) => ({ ...student, student: { ...student.student, ...patch } });
  assert.equal(displayName(student), "2103 홍길동");
  assert.equal(displayName(s({ studentNumber: "3415" })), "3415 홍길동");
  assert.equal(displayName(s({ studentNumber: null, grade: 3, classNum: 4, number: 15 })), "3415 홍길동");
  assert.equal(displayName(s({ studentNumber: null, grade: 1, classNum: 2, number: 3 })), "1203 홍길동");
  assert.equal(displayName(s({ studentNumber: null, classNum: null })), "2학년 홍길동");
  assert.equal(displayName(s({ studentNumber: null, grade: null })), "홍길동");
  assert.equal(displayName(s({ role: "GRADUATE", grade: 3 })), "졸업생 홍길동");
  assert.equal(displayName({ id: 7, status: "ACTIVE", objectType: "TEACHER", teacher: { name: "김철수" } }), "김철수 선생님");
  assert.equal(displayName(s({ name: "", studentNumber: null, grade: null })), "이름 없음");
});

test("an ACTIVE STUDENT with no student object is not eligible (403, nothing stored)", async () => {
  for (const info of [{ ...student, student: null }, { ...student, student: undefined }]) {
    assert.equal(eligible(info), false);
    const { fetch, calls } = fakeFetch(happyRoutes(info));
    const res = await login({ body, env, fetch, randomBytes, sha256Hex });
    assert.deepEqual(res, { status: 403, json: { error: "not_allowed" } });
    assert.ok(!calls.some((c) => c.url === RPC_URL));
  }
});
