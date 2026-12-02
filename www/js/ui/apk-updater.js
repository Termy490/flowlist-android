// FlowList — "Check APK" button: finds the newest signed APK on the GitHub repo's Releases.
// Classic script: shares globals with the other js/ files; see load order in index.html.
// (Replaces the old android-builder.js; its zip/workflow generators were removed because the
// APK is now built by the repo's own GitHub workflow with the keystore in GitHub Secrets.)

async function checkGitHubApkRelease() {
  const repoInput = document.getElementById("githubRepoInput");
  const fb = document.getElementById("apkUpdateFeedback");
  const repo = (repoInput?.value || "").trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\/+$/, "");
  if (!repo || !repo.includes("/")) {
    fb.textContent = "Enter your GitHub repository as username/repo-name first.";
    return;
  }
  prefs.githubRepo = repo;
  savePrefs();

  fb.textContent = "Checking GitHub Releases for latest signed APK...";
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`);
    if (!res.ok) {
      fb.textContent = "No release found yet (make sure the repo is public or GitHub Actions has finished its first build).";
      return;
    }
    const release = await res.json();
    const apkAsset = (release.assets || []).find(a => a.name && a.name.endsWith(".apk"));
    if (!apkAsset) {
      fb.textContent = `Release ${release.tag_name} found, but no .apk asset attached yet.`;
      return;
    }
    fb.innerHTML = `Latest build: <strong>${esc(release.tag_name || release.name)}</strong> · <a href="${esc(apkAsset.browser_download_url)}" target="_blank" rel="noopener" class="text-emerald-400 underline font-semibold">Tap to Download & Update APK</a>`;
  } catch (err) {
    fb.textContent = "Could not reach GitHub API: " + err.message;
  }
}
