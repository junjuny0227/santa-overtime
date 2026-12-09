/**
 * Supabase project URL and publishable (public) key. Empty `url` turns the ranking off and hides its UI.
 * The key is meant to ship in the page: the tables are closed to it (RLS, no policies); it can only call the
 * nickname leaderboard RPCs in supabase/nickname.sql (nick_submit, nick_top).
 */
export const RANKING = { url: "https://tkndlzjpxbaaeuoozacj.supabase.co", anonKey: "sb_publishable_B1bIB9mRVDEIFbc_UHxU-Q_W2xEs6DY" };
