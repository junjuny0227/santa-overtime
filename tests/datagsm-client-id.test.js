import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// the game no longer logs in (src/ranking/config.js has no DataGSM client); the edge function stays on the server
const REGISTERED_CLIENT_ID = "08d323ac-b5c6-490c-b207-a63f9d4d9800";

test("the edge function keeps the registered DataGSM client_id", () => {
  const src = readFileSync(new URL("../supabase/functions/datagsm-login/index.ts", import.meta.url), "utf8");
  const m = src.match(/const CLIENT_ID = "([^"]+)"/);
  assert.ok(m, "CLIENT_ID constant not found in index.ts");
  assert.equal(m[1], REGISTERED_CLIENT_ID);
});
