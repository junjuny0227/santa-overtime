// The datagsm-login logic, free of Deno and Node: index.ts (Deno) and tests/login-fn.test.js (node:test) inject
// fetch, randomBytes and sha256Hex. Never log or keep the email or the DataGSM tokens: only the display name, the
// DataGSM id, the object type, the grade and the sha256 of our own session token reach the database.

const TOKEN_URL = "https://oauth.authorization.datagsm.kr/v1/oauth/token";
const USERINFO_URL = "https://oauth.resource.datagsm.kr/userinfo";

const isText = (v) => typeof v === "string" && v.length > 0 && v.length <= 2048;

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** Whether this DataGSM account may play: active students (not withdrawn) and teachers. */
export function eligible(info) {
  if (info?.status !== "ACTIVE") return false;
  if (info.objectType === "STUDENT") return Boolean(info.student) && info.student.role !== "WITHDRAWN";
  return info.objectType === "TEACHER";
}

/** The name shown on the leaderboard and in versus: `2103 홍길동` (학번: grade, class, number), `졸업생 홍길동`,
 * `김철수 선생님`. Without a student number it is built from grade, class and number, then `2학년 홍길동`, then the name. */
export function displayName(info) {
  if (info?.objectType === "TEACHER") return `${nameOf(info.teacher)} 선생님`;
  const s = info?.student;
  const name = nameOf(s);
  if (s?.role === "GRADUATE") return `졸업생 ${name}`;
  const no = studentNo(s);
  if (no) return `${no} ${name}`;
  return Number.isInteger(s?.grade) ? `${s.grade}학년 ${name}` : name;
}

function studentNo(s) {
  const given = typeof s?.studentNumber === "string" ? s.studentNumber.trim() : s?.studentNumber;
  if ((Number.isInteger(given) && given > 0) || (typeof given === "string" && /^\d{3,5}$/.test(given))) return String(given);
  const { grade, classNum, number } = s ?? {};
  if ([grade, classNum, number].every(Number.isInteger) && grade > 0 && classNum > 0 && number > 0 && number < 100) {
    return `${grade}${classNum}${String(number).padStart(2, "0")}`;
  }
  return null;
}

function nameOf(person) {
  const name = typeof person?.name === "string" ? person.name.trim() : "";
  return name || "이름 없음";
}

/** What went wrong at the token endpoint, safe to log: the HTTP status, the OAuth error code and the response's
 * top-level keys. Never a value that could hold a token or a description quoting the request. */
export function exchangeReason(status, body) {
  const code = typeof body?.error === "string" && /^[A-Za-z_]{1,40}$/.test(body.error) ? body.error : "-";
  const keys = body && typeof body === "object" ? Object.keys(body).filter((k) => /^[A-Za-z_]{1,30}$/.test(k)).slice(0, 10) : [];
  return `token ${status} ${code} keys=${keys.join(",")}`;
}

/**
 * Trades a DataGSM authorization code (PKCE) for a game session.
 * env: { CLIENT_ID, CLIENT_SECRET, SUPABASE_URL, SERVICE_ROLE_KEY, ALLOWED_REDIRECTS }
 * Returns { status, json } for the HTTP response.
 */
export async function login({ body, env, fetch, randomBytes, sha256Hex }) {
  const { code, code_verifier, redirect_uri } = body && typeof body === "object" ? body : {};
  if (!isText(code) || !isText(code_verifier) || !isText(redirect_uri) || !env.ALLOWED_REDIRECTS.includes(redirect_uri)) {
    return { status: 400, json: { error: "bad_request" } };
  }

  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    // DataGSM reads the token request as JSON: a form body is refused with "grant_type은 필수입니다" (checked live).
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      code,
      client_id: env.CLIENT_ID,
      redirect_uri,
      code_verifier,
      client_secret: env.CLIENT_SECRET,
    }),
  });
  const tokenJson = await tokenRes.json().catch(() => null);
  const accessToken = tokenRes.ok ? tokenJson?.access_token : null;
  if (!isText(accessToken)) return { status: 401, json: { error: "exchange" }, reason: exchangeReason(tokenRes.status, tokenJson) };

  const infoRes = await fetch(USERINFO_URL, { headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" } });
  const info = infoRes.ok ? await infoRes.json() : null;
  if (!info || !Number.isSafeInteger(info.id)) return { status: 502, json: { error: "userinfo" } };

  if (!eligible(info)) return { status: 403, json: { error: "not_allowed" } };

  const display = displayName(info);
  const grade = info.objectType === "STUDENT" && Number.isInteger(info.student?.grade) ? info.student.grade : null;
  const token = hex(randomBytes(32));

  const rpcRes = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/login_player`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: env.SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`,
    },
    body: JSON.stringify({
      p_id: info.id,
      p_display: display,
      p_object_type: info.objectType,
      p_grade: grade,
      p_token_hash: await sha256Hex(token),
    }),
  });
  if (!rpcRes.ok) return { status: 500, json: { error: "store" } };

  return { status: 200, json: { token, player: { display_name: display } } };
}
