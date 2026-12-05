const NICK_KEY = "santa-overtime:nickname";
const TOKEN_KEY = "santa-overtime:token";
const TOKEN_RE = /^[0-9a-f]{32}$/;

const defaultRandom = (bytes) => globalThis.crypto.getRandomValues(bytes);

/**
 * The player's nickname and the random token that owns it on the server. Storage may be missing or throw
 * (private mode, blocked cookies); then both live in memory for this page load only.
 */
export function createIdentity(storage, getRandomValues = defaultRandom) {
  const read = (key) => {
    try {
      return storage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const write = (key, value) => {
    try {
      storage?.setItem(key, value);
    } catch {
      // blocked storage: kept in memory only
    }
  };

  let nickname = read(NICK_KEY) ?? "";
  let token = null;

  return {
    nickname: () => nickname,
    setNickname(nick) {
      nickname = nick;
      write(NICK_KEY, nick);
    },
    token() {
      if (token) return token;
      const stored = read(TOKEN_KEY);
      if (stored && TOKEN_RE.test(stored)) return (token = stored);
      const bytes = getRandomValues(new Uint8Array(16));
      token = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
      write(TOKEN_KEY, token);
      return token;
    },
  };
}
