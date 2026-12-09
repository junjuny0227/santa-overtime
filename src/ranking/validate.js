// Mirrors the checks in supabase/nickname.sql (nick_submit) for instant feedback; the server has the last word.
const NICK_RE = /^[가-힣A-Za-z0-9 _-]{1,10}$/;
const BAD_WORDS = [
  "시발", "씨발", "씨바", "병신", "븅신", "개새", "좆", "지랄", "존나", "니미", "느금", "엠창",
  "fuck", "shit", "bitch", "cunt", "nigg", "asshole",
];

/** The server's score ceiling (score_cap in supabase/nickname.sql and supabase/school.sql). */
export const SCORE_CAP = 215000;

export function cleanNickname(raw) {
  return String(raw ?? "").trim();
}

/** A trimmed nickname: 1-10 Hangul syllables, letters, digits, space, _ or -, no double spaces, no profanity. */
export function nicknameOk(nick) {
  if (!NICK_RE.test(nick) || nick !== nick.trim() || nick.includes("  ")) return false;
  const lower = nick.toLowerCase();
  return !BAD_WORDS.some((w) => lower.includes(w));
}

/** Ranking needs both a project URL and its anon key. */
export function rankingEnabled(config) {
  return Boolean(config?.url && config?.anonKey);
}
