/* Supabase connection for login and the leaderboard.
   The publishable key is meant to be public: it only allows what the
   row-level security rules in supabase/schema.sql allow. Never put a
   secret or service_role key here. */
window.MG_CONFIG = {
  supabaseUrl: 'https://eotgoqykmrnevffrzmaa.supabase.co',
  supabaseKey: 'sb_publishable_uDmmuMjliS13Uw5fjlJWmQ_OP22SaR0',
  // Turn on once the Google provider is set up in Supabase -> Authentication -> Sign In / Providers.
  google: false
};
