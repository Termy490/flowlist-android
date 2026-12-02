// FlowList — TEMPORARY shared auto-login. Everything about it lives in this one file.
// Classic script: shares globals with the other js/ files; see load order in index.html.
//
// To replace with real per-user auth later: delete this file and its <script> tag, and remove the
// tryTemporaryAutoLogin() call in initCloudSync() (js/data/sync.js). Manual sign-in already exists.

const AUTO_SYNC_EMAIL = "flowlist.autosync.workspace@example.com";
const AUTO_SYNC_PASSWORD = "FlowList_AutoSync_2026!vytlpxhmyffh";

// Returns { user } on success or { error: "message" } on failure. Never throws.
async function tryTemporaryAutoLogin(client) {
  try {
    const { data: signInData, error: signInErr } = await client.auth.signInWithPassword({
      email: AUTO_SYNC_EMAIL,
      password: AUTO_SYNC_PASSWORD
    });
    if (!signInErr && signInData && signInData.user) return { user: signInData.user };

    const { data: signUpData, error: signUpErr } = await client.auth.signUp({
      email: AUTO_SYNC_EMAIL,
      password: AUTO_SYNC_PASSWORD
    });
    if (!signUpErr && signUpData && signUpData.user && signUpData.session) return { user: signUpData.user };

    return { error: signInErr?.message || signUpErr?.message || "Auto-sync needs 'Confirm email' OFF in Supabase, or sign in below with your account." };
  } catch (err) {
    return { error: "Connection error: " + err.message };
  }
}
