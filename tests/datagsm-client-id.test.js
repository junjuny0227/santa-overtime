import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DATAGSM } from "../src/ranking/config.js";

test("the client's DataGSM client_id matches the edge function's CLIENT_ID", () => {
  const src = readFileSync(new URL("../supabase/functions/datagsm-login/index.ts", import.meta.url), "utf8");
  const m = src.match(/const CLIENT_ID = "([^"]+)"/);
  assert.ok(m, "CLIENT_ID constant not found in index.ts");
  assert.equal(DATAGSM.clientId, m[1]);
});
