/**
 * Supabase project URL and publishable (public) key. Empty `url` turns the ranking off and hides its UI.
 * The key is meant to ship in the page: the table is closed to it (RLS, no grants); it can only call
 * submit_score and top_scores (supabase/leaderboard.sql).
 */
export const RANKING = { url: "https://tkndlzjpxbaaeuoozacj.supabase.co", anonKey: "sb_publishable_B1bIB9mRVDEIFbc_UHxU-Q_W2xEs6DY" };

/** DataGSM OAuth client (public; PKCE, no secret). */
export const DATAGSM = {
  clientId: "60a51fb7-2be8-4e88-8b75-33413ebe98b5",
  authorizeUrl: "https://oauth.authorization.datagsm.kr/v1/oauth/authorize",
  scope: "datagsm:account_read datagsm:student_read",
};

/** Edge function that trades a DataGSM authorization code for a game session. */
export const LOGIN_FN = `${RANKING.url}/functions/v1/datagsm-login`;
