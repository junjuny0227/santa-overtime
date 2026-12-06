import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { maxScoreBound } from "../src/game/bound.js";
import { COURSE_SEED } from "../src/config.js";
import { SCORE_CAP } from "../src/ranking/validate.js";
import { ACHIEVEMENTS, COAL_MAX_PER_RUN } from "../src/game/achievements.js";
import { ACTIONS } from "../src/keymap.js";

const sql = readFileSync(new URL("../supabase/school.sql", import.meta.url), "utf8");
const constant = (name) => Number(new RegExp(`${name} constant int := (\\d+)`).exec(sql)[1]);

const PLAYER_RPCS = [
  "me(text)",
  "submit_score(text, int)",
  "top_scores(text)",
  "save_progress(text, text[], int)",
  "set_cosmetics(text, text, text)",
  "set_keys(text, jsonb)",
  "revoke_session(text)",
];

test("score_cap equals SCORE_CAP and covers the bound", () => {
  const cap = constant("score_cap");
  assert.equal(cap, SCORE_CAP);
  assert.ok(cap >= maxScoreBound(COURSE_SEED));
});

test("coal_max_per_run equals COAL_MAX_PER_RUN", () => {
  assert.equal(constant("coal_max_per_run"), COAL_MAX_PER_RUN);
});

test("the SQL reward map matches ACHIEVEMENTS' rewards", () => {
  const rewards = [...sql.matchAll(/'(\w+):(sleigh|hat):(\w+)'/g)].map((m) => `${m[1]}:${m[2]}:${m[3]}`).sort();
  const expected = ACHIEVEMENTS.filter((a) => a.reward).map((a) => `${a.id}:${a.reward.slot}:${a.reward.id}`).sort();
  assert.deepEqual(rewards, expected);
});

test("save_progress knows exactly the ten achievement ids", () => {
  const list = /known_achievements constant text\[\] := array\[([^\]]*)\]/.exec(sql)[1];
  const ids = [...list.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort();
  assert.deepEqual(ids, ACHIEVEMENTS.map((a) => a.id).sort());
});

test("anon gets exactly the seven player RPCs and not login_player", () => {
  const grantedTo = (role) =>
    [...sql.matchAll(new RegExp(`grant execute on function public\\.(\\w+\\([^)]*\\)) to ${role};`, "g"))].map((m) => m[1]).sort();
  assert.deepEqual(grantedTo("anon"), [...PLAYER_RPCS].sort());
  assert.deepEqual(grantedTo("service_role"), ["login_player(bigint, text, text, int, text)"]);
  assert.match(sql, /revoke execute on function public\.login_player\(bigint, text, text, int, text\) from public, anon, authenticated;/);
  for (const rpc of PLAYER_RPCS) {
    assert.ok(sql.includes(`revoke execute on function public.${rpc} from public, authenticated;`), rpc);
  }
});

test("every function is security definer with an empty search_path and is revoked from public", () => {
  const fns = [...sql.matchAll(/create or replace function public\.(\w+)\(([\s\S]*?)\)\s*returns[\s\S]*?\$\$;/g)];
  assert.ok(fns.length >= 7);
  for (const [whole, name] of fns) {
    assert.match(whole, /security definer/, name);
    assert.match(whole, /set search_path = ''/, name);
    assert.match(sql, new RegExp(`revoke execute on function public\\.${name}\\([^)]*\\) from public`), name);
  }
});

test("the old leaderboard is dropped only behind a 사용자 확인 note", () => {
  const head = sql.slice(0, sql.indexOf("create table"));
  assert.match(head, /사용자 확인 후 적용/);
  assert.match(head, /drop table if exists public\.scores;/);
  assert.match(head, /drop function if exists public\.submit_score\(text, text, int\);/);
  assert.match(head, /drop function if exists public\.top_scores\(\);/);
  assert.match(head, /drop function if exists public\.top_scores\(text\);/);
});

test("the first line warns that applying the file deletes the old leaderboard and needs confirming", () => {
  const first = sql.split("\n")[0];
  assert.doesNotMatch(first, /safe to re-run/);
  assert.match(first, /public\.scores/);
  assert.match(first, /확인/);
});

test("top_scores needs a live session: no anon grant without one, auth status for an unknown session", () => {
  assert.doesNotMatch(sql, /grant execute on function public\.top_scores\(\) to/);
  const fn = /create or replace function public\.top_scores\(p_session text\)[\s\S]*?\$\$;/.exec(sql)?.[0];
  assert.ok(fn, "top_scores(p_session text)");
  assert.match(fn, /public\.session_player\(p_session\) is null/);
  assert.match(fn, /'status', 'auth'/);
  assert.match(fn, /'rows'/);
  assert.match(fn, /limit 20/);
});

test("players has a nullable keys jsonb column, added so a re-run stays safe", () => {
  assert.match(sql, /alter table public\.players add column if not exists keys jsonb;/);
  assert.ok(sql.indexOf("add column if not exists keys jsonb") > sql.indexOf("create table if not exists public.players"));
});

test("me returns the player's keys", () => {
  const fn = /create or replace function public\.me\(p_session text\)[\s\S]*?\$\$;/.exec(sql)?.[0];
  assert.ok(fn, "me(p_session text)");
  assert.match(fn, /'keys', v_row\.keys/);
});

test("set_keys knows exactly the ACTIONS and checks each key code's shape", () => {
  const fn = /create or replace function public\.set_keys\(p_session text, p_keys jsonb\)[\s\S]*?\$\$;/.exec(sql)?.[0];
  assert.ok(fn, "set_keys(p_session text, p_keys jsonb)");
  const list = /known_actions constant text\[\] := array\[([^\]]*)\]/.exec(fn)[1];
  assert.deepEqual([...list.matchAll(/'(\w+)'/g)].map((m) => m[1]), ACTIONS);
  assert.ok(fn.includes("'^[A-Za-z0-9]{1,24}$'"));
  assert.match(fn, /pg_catalog\.length\(p_keys::text\) > 1024/);
  assert.match(fn, /'status', 'invalid'/);
  assert.match(fn, /'status', 'auth'/);
});
