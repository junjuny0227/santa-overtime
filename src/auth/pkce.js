import { DATAGSM } from "../ranking/config.js";

const STATE_KEY = "santa-overtime:oauth-state";
const VERIFIER_KEY = "santa-overtime:oauth-verifier";

function base64url(bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const randomToken = (getRandomValues) => base64url(getRandomValues(new Uint8Array(32)));

/** RFC 7636 code verifier: 32 random bytes as 43 base64url chars. */
export const makeVerifier = randomToken;

/** Random anti-CSRF `state`, same shape as the verifier. */
export const makeState = randomToken;

/** S256 code challenge for a verifier. */
export async function challengeFor(verifier, subtle) {
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/**
 * The redirect URI for this page: origin + path with a trailing "index.html" dropped, so /santa-overtime/index.html
 * sends the registered /santa-overtime/. The authorize redirect and the token exchange must both use it.
 */
export function redirectUriFor(origin, pathname) {
  return origin + pathname.replace(/(^|\/)index\.html$/, "$1");
}

export function authorizeUrl({ clientId, redirectUri, state, challenge, scope }) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    scope,
  });
  return `${DATAGSM.authorizeUrl}?${params.toString().replace(/\+/g, "%20")}`;
}

/**
 * Stores a fresh state + verifier in `storage` (sessionStorage) and returns the DataGSM URL to navigate to.
 * `crypto` is a WebCrypto object (getRandomValues + subtle).
 */
export async function beginLogin({ storage, crypto, redirectUri }) {
  const getRandomValues = (bytes) => crypto.getRandomValues(bytes);
  const state = makeState(getRandomValues);
  const verifier = makeVerifier(getRandomValues);
  const challenge = await challengeFor(verifier, crypto.subtle);
  storage.setItem(STATE_KEY, state);
  storage.setItem(VERIFIER_KEY, verifier);
  return authorizeUrl({ clientId: DATAGSM.clientId, redirectUri, state, challenge, scope: DATAGSM.scope });
}

/**
 * Reads the OAuth redirect (`search` is location.search). Pending state/verifier are always cleared, except
 * for not_callback, so a callback URL can be used once.
 */
export function readCallback(search, storage) {
  const params = new URLSearchParams(search);
  const code = params.get("code");
  const state = params.get("state");
  const error = params.get("error");
  if (code === null && state === null && error === null) return { ok: false, error: "not_callback" };

  let savedState = null;
  let verifier = null;
  try {
    savedState = storage.getItem(STATE_KEY);
    verifier = storage.getItem(VERIFIER_KEY);
  } catch {
    // unreadable storage behaves like nothing pending
  }
  try {
    storage.removeItem(STATE_KEY);
    storage.removeItem(VERIFIER_KEY);
  } catch {
    // nothing more to do
  }

  if (!savedState || !verifier) return { ok: false, error: "already_handled" };
  if (state !== savedState) return { ok: false, error: "invalid_state" };
  if (error !== null) return { ok: false, error: "access_denied" };
  if (!code) return { ok: false, error: "missing_code" };
  return { ok: true, code, verifier };
}
