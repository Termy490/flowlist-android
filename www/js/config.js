// FlowList — Endpoints, public keys and the TEMPORARY shared auto-login account.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 1. PRE-CONFIGURED CLOUD & NATIVE WEB PUSH CREDENTIALS
// =========================================================================
const HARDCODED_SUPABASE_URL = "https://vytlpxhmyffhkgumivrp.supabase.co";
const HARDCODED_SUPABASE_KEY = "sb_publishable_Qtv_lTuhiVBoYacuymdmag_NFJqnrDc";
const HARDCODED_VAPID_PUBLIC_KEY = "BGpQX-WId__-eGUfJhG1ANzZjR7pwNZQgpLmBpKaQ28Lu5Cy8aMOcxMMe6AcQD8VAgjLx82NmUCqMCEZ5mWICTM";
const DEFAULT_NETLIFY_LIVE_URL = "https://clinquant-tiramisu-eea23e.netlify.app";
const NATIVE_SHELL_VERSION = "1.0.1";
// The temporary auto-login account lives in js/data/auth-temp.js.

try {
  localStorage.setItem("flowlist_sb_url", HARDCODED_SUPABASE_URL);
  localStorage.setItem("flowlist_sb_key", HARDCODED_SUPABASE_KEY);
  localStorage.setItem("flowlist_vapid_pub", HARDCODED_VAPID_PUBLIC_KEY);
} catch (_) {}
