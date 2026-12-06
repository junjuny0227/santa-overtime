// Supabase Edge Function `datagsm-login` (Deno): CORS and the wiring; the logic is in login.js.
// Secrets come from the function's environment only (DATAGSM_CLIENT_SECRET, SUPABASE_SERVICE_ROLE_KEY).
// Nothing here logs request bodies, tokens or the email.
import { login } from "./login.js";

const CLIENT_ID = "08d323ac-b5c6-490c-b207-a63f9d4d9800";
const ALLOWED_REDIRECTS = ["https://junjuny0227.github.io/santa-overtime/", "http://localhost:8080/"];
const ALLOWED_ORIGINS = ["https://junjuny0227.github.io", "http://localhost:8080"];

function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin || !ALLOWED_ORIGINS.includes(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  const cors = corsHeaders(req.headers.get("Origin"));
  const reply = (status: number, json: unknown) =>
    new Response(JSON.stringify(json), { status, headers: { ...cors, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return reply(405, { error: "method" });

  const env = {
    CLIENT_ID,
    CLIENT_SECRET: Deno.env.get("DATAGSM_CLIENT_SECRET") ?? "",
    SUPABASE_URL: Deno.env.get("SUPABASE_URL") ?? "",
    SERVICE_ROLE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    ALLOWED_REDIRECTS,
  };
  if (!env.CLIENT_SECRET || !env.SUPABASE_URL || !env.SERVICE_ROLE_KEY) {
    console.error("datagsm-login: missing configuration");
    return reply(500, { error: "config" });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "bad_request" });
  }

  try {
    const { status, json, reason } = await login({ body, env, fetch, randomBytes, sha256Hex });
    if (reason) console.error(`datagsm-login: ${reason}`);
    return reply(status, json);
  } catch {
    // No error details: a JSON parse error message can quote the upstream body, which holds tokens.
    console.error("datagsm-login: unexpected failure");
    return reply(502, { error: "upstream" });
  }
});
