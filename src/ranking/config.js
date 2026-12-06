/**
 * Supabase project URL and publishable (public) key. Empty `url` turns the ranking off and hides its UI.
 * The key is meant to ship in the page: the tables are closed to it (RLS, no policies); it can only call the
 * session-checked RPCs in supabase/school.sql (me, submit_score, top_scores, save_progress, set_cosmetics,
 * revoke_session).
 */
export const RANKING = { url: "https://tkndlzjpxbaaeuoozacj.supabase.co", anonKey: "sb_publishable_B1bIB9mRVDEIFbc_UHxU-Q_W2xEs6DY" };

/** DataGSM OAuth client (public; PKCE, no secret). */
export const DATAGSM = {
  clientId: "08d323ac-b5c6-490c-b207-a63f9d4d9800",
  authorizeUrl: "https://oauth.authorization.datagsm.kr/v1/oauth/authorize",
  scope: "datagsm:account_read datagsm:student_read",
};

/** Edge function that trades a DataGSM authorization code for a game session. */
export const LOGIN_FN = `${RANKING.url}/functions/v1/datagsm-login`;
