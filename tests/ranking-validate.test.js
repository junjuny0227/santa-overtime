import { test } from "node:test";
import assert from "node:assert/strict";
import { rankingEnabled } from "../src/ranking/validate.js";

test("ranking is on only when the config has a url and an anon key", () => {
  assert.equal(rankingEnabled({ url: "", anonKey: "" }), false);
  assert.equal(rankingEnabled({ url: "https://x.supabase.co", anonKey: "" }), false);
  assert.equal(rankingEnabled({ url: "", anonKey: "k" }), false);
  assert.equal(rankingEnabled(undefined), false);
  assert.equal(rankingEnabled({ url: "https://x.supabase.co", anonKey: "k" }), true);
});
