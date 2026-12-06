/** The server's score ceiling (score_cap in supabase/school.sql). */
export const SCORE_CAP = 215000;

/** Ranking needs both a project URL and its anon key. */
export function rankingEnabled(config) {
  return Boolean(config?.url && config?.anonKey);
}
