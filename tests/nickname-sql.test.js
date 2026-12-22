import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { maxScoreBound } from "../src/game/bound.js";
import { COURSE_SEED } from "../src/config.js";
import { SCORE_CAP } from "../src/ranking/validate.js";

const sql = readFileSync(new URL("../supabase/nickname.sql", import.meta.url), "utf8");
const fn = (name) => new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`).exec(sql)?.[0];

const SCHOOL_RPCS = [
  "me(text)",
  "submit_score(text, int)",
  "top_scores(text)",
  "save_progress(text, text[], int)",
  "set_cosmetics(text, text, text)",
  "set_keys(text, jsonb)",
  "revoke_session(text)",
];

test("nick_scores exists with RLS on and no direct access for anon or authenticated", () => {
  assert.match(sql, /create table if not exists public\.nick_scores \(/);
  assert.match(sql, /alter table public\.nick_scores enable row level security;/);
  assert.match(sql, /revoke all on table public\.nick_scores from anon, authenticated;/);
  assert.match(sql, /create unique index if not exists \w+ on public\.nick_scores \(lower\(nickname\)\);/);
});

test("both functions are security definer with an empty search_path", () => {
  for (const name of ["nick_submit", "nick_top"]) {
    const body = fn(name);
    assert.ok(body, name);
    assert.match(body, /security definer/, name);
    assert.match(body, /set search_path = ''/, name);
  }
  assert.match(fn("nick_submit"), /^create or replace function public\.nick_submit\(p_nickname text, p_token text, p_score int, p_max_streak int default null, p_delivered int default null\)/);
  assert.match(fn("nick_top"), /^create or replace function public\.nick_top\(p_limit int default 20\)/);
});

test("score_cap is 215000, equals SCORE_CAP and covers the bound", () => {
  const cap = Number(/score_cap constant int := (\d+);/.exec(fn("nick_submit"))[1]);
  assert.equal(cap, 215000);
  assert.equal(cap, SCORE_CAP);
  assert.ok(cap >= maxScoreBound(COURSE_SEED));
});

test("nick_submit answers ok, taken, invalid and too_fast, the latter within 10 seconds", () => {
  const body = fn("nick_submit");
  for (const s of ["ok", "taken", "invalid", "too_fast"]) assert.ok(body.includes(`'status', '${s}'`), s);
  assert.match(body, /last_submit > pg_catalog\.now\(\) - interval '10 seconds'/);
  assert.match(body, /extensions\.digest\(p_token, 'sha256'\)/);
  assert.doesNotMatch(body, /public\.scores\b/);
});

test("nick_submit renames the row a token already owns instead of adding a second one", () => {
  const body = fn("nick_submit");
  assert.match(body, /select \* into v_own from public\.nick_scores s where s\.token_hash = v_hash/);
  assert.match(body, /set nickname = v_nick,/);
  assert.match(body, /where s\.nickname = v_own\.nickname/);
  assert.match(body, /greatest\(s\.score, p_score\)/);
  assert.equal((body.match(/insert into public\.nick_scores/g) || []).length, 1);
});

test("nick_submit stores the combo and gift count with the best score, and the old three-argument overload is dropped", () => {
  const body = fn("nick_submit");
  assert.ok(sql.includes("drop function if exists public.nick_submit(text, text, int);"));
  assert.match(body, /insert into public\.nick_scores \(nickname, token_hash, score, achieved_at, last_submit, max_streak, delivered\)/);
  assert.match(body, /max_streak = case when p_score > s\.score then p_max_streak else s\.max_streak end,/);
  assert.match(body, /delivered = case when p_score > s\.score then p_delivered else s\.delivered end,/);
  assert.match(body, /or p_max_streak < 0/);
  assert.match(body, /or p_delivered < 0/);
});

test("nick_top(p_limit) defaults to the TOP 20 and caps at 1000, best first, earlier first on ties", () => {
  const body = fn("nick_top");
  assert.match(body, /^create or replace function public\.nick_top\(p_limit int default 20\)/);
  assert.match(body, /returns table \(nickname text, score int\)/);
  assert.match(body, /order by s\.score desc, s\.achieved_at asc/);
  assert.match(body, /limit least\(greatest\(coalesce\(p_limit, 20\), 1\), 1000\);/);
  assert.match(sql, /drop function if exists public\.nick_top\(\);/);
});

test("anon gets execute on exactly the three nick RPCs", () => {
  const granted = [...sql.matchAll(/grant execute on function public\.(\w+\([^)]*\)) to (\w+);/g)].map((m) => `${m[1]} ${m[2]}`).sort();
  assert.deepEqual(granted, ["nick_me(text) anon", "nick_submit(text, text, int, int, int) anon", "nick_top(int) anon"]);
  assert.ok(sql.includes("revoke execute on function public.nick_submit(text, text, int, int, int) from public, authenticated;"));
  assert.ok(sql.includes("revoke execute on function public.nick_top(int) from public, authenticated;"));
  assert.ok(sql.includes("revoke execute on function public.nick_me(text) from public, authenticated;"));
});

test("nick_me answers ok with the token's best and rank, invalid for a bad token, none when it owns no row", () => {
  const body = fn("nick_me");
  assert.ok(body, "nick_me");
  assert.match(body, /^create or replace function public\.nick_me\(p_token text\)/);
  assert.match(body, /security definer/);
  assert.match(body, /set search_path = ''/);
  for (const s of ["ok", "invalid", "none"]) assert.ok(body.includes(`'status', '${s}'`), s);
  assert.match(body, /extensions\.digest\(p_token, 'sha256'\)/);
  assert.match(body, /order by s\.score desc, s\.achieved_at asc\s+limit 1;/);
  assert.match(body, /s\.score > v_row\.score or \(s\.score = v_row\.score and s\.achieved_at < v_row\.achieved_at\)/);
});

test("anon loses execute on the seven school RPCs", () => {
  for (const rpc of SCHOOL_RPCS) {
    assert.match(sql, new RegExp(`revoke execute on function public\\.${rpc.replace(/[()[\]]/g, "\\$&")} from [\\w, ]*\\banon\\b[\\w, ]*;`), rpc);
  }
});

test("nothing school-related is dropped: the only drops are the old nick_top() and nick_submit(text, text, int) overloads", () => {
  const drops = sql.match(/\bdrop\b[^;]*/gi) || [];
  assert.deepEqual(drops, ["drop function if exists public.nick_submit(text, text, int)", "drop function if exists public.nick_top()"]);
  assert.doesNotMatch(sql, /\btruncate\b/i);
  assert.doesNotMatch(sql, /\bdelete\s+from\b/i);
});

test("the header says the order to apply it in and that the school tables stay", () => {
  const head = sql.slice(0, sql.indexOf("create "));
  assert.match(head, /school\.sql/);
  assert.match(head, /학교 테이블은 남긴다/);
});
