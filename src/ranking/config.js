/**
 * Supabase project URL and publishable (public) key. Empty `url` turns the ranking off and hides its UI.
 * The key is meant to ship in the page: the table is closed to it (RLS, no grants); it can only call
 * submit_score and top_scores (supabase/leaderboard.sql).
 */
export const RANKING = { url: "https://tkndlzjpxbaaeuoozacj.supabase.co", anonKey: "sb_publishable_B1bIB9mRVDEIFbc_UHxU-Q_W2xEs6DY" };
