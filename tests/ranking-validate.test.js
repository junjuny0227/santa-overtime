import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanNickname, nicknameOk, rankingEnabled } from "../src/ranking/validate.js";

test("nicknames are trimmed", () => {
  assert.equal(cleanNickname("  산타 요정 "), "산타 요정");
  assert.equal(cleanNickname(undefined), "");
});

test("1-10 Hangul syllables, letters, digits, space, _ and -", () => {
  for (const ok of ["산", "산타의야근", "Santa_01", "a-b c", "가나다라마바사아자차", "ABCDEFGHIJ"]) assert.equal(nicknameOk(ok), true, ok);
  for (const bad of ["", "가나다라마바사아자차카", "a!b", "ㅋㅋ", "산타🎅", "a.b", "<b>"]) assert.equal(nicknameOk(bad), false, bad);
});

test("no runs of two or more spaces", () => {
  assert.equal(nicknameOk("a b"), true);
  assert.equal(nicknameOk("a  b"), false);
});

test("leading and trailing spaces are not allowed; callers trim first", () => {
  assert.equal(nicknameOk(" a"), false);
  assert.equal(nicknameOk(cleanNickname(" a")), true);
});

test("common profanity is blocked, case-insensitively and as a substring", () => {
  for (const bad of ["씨발", "x시발x", "병신", "FuCk", "xshitx", "Bitch1"]) assert.equal(nicknameOk(bad), false, bad);
});

test("ranking is on only when the config has a url and an anon key", () => {
  assert.equal(rankingEnabled({ url: "", anonKey: "" }), false);
  assert.equal(rankingEnabled({ url: "https://x.supabase.co", anonKey: "" }), false);
  assert.equal(rankingEnabled({ url: "", anonKey: "k" }), false);
  assert.equal(rankingEnabled(undefined), false);
  assert.equal(rankingEnabled({ url: "https://x.supabase.co", anonKey: "k" }), true);
});
