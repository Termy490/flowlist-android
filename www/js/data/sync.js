// FlowList — Local cache + Supabase cloud sync and realtime.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 6. LOCAL CACHE & SUPABASE REALTIME SYNC (AUTO + MANUAL ACCOUNT SIGN-IN)
// =========================================================================
function loadLocalCache() {
  try {
    const rawTasks = localStorage.getItem("flowlist_tasks_v3");
    if (rawTasks) {
      const parsed = JSON.parse(rawTasks);
      if (Array.isArray(parsed) && parsed.length > 0) tasks = normalizeTaskList(parsed);
    }
    if (!tasks.length) {
      tasks = createSeedTasks();
    }
    const rawPrefs = localStorage.getItem("flowlist_prefs_v3");
    if (rawPrefs) {
      prefs = { ...prefs, ...JSON.parse(rawPrefs) };
    }
    prefs.tzOffsetMins = new Date().getTimezoneOffset();
  } catch (e) {
    tasks = createSeedTasks();
  }
}

function saveLocalCache() {
  try {
    localStorage.setItem("flowlist_tasks_v3", JSON.stringify(tasks));
    localStorage.setItem("flowlist_prefs_v3", JSON.stringify(prefs));
  } catch (_) {}
  queueNativeAlarmSync();
}

// Local first, then queued for the cloud (js/data/outbox.js). Resolves immediately; the outbox
// retries in the background, so the UI never waits on the network.
async function saveTask(task) {
  stampRecord(task);
  const idx = tasks.findIndex(t => t.id === task.id);
  if (idx >= 0) tasks[idx] = task;
  else tasks.push(task);
  saveLocalCache();
  enqueueTaskUpsert(task);
}

// Soft delete: the cloud row is kept with deleted_at set, so other devices (and a later sign-in
// merge) learn about the deletion instead of resurrecting the task.
async function deleteTaskById(taskId) {
  const victim = tasks.find(t => t.id === taskId);
  tasks.forEach(t => {
    if (t.parentId === taskId) {
      t.parentId = "";
      stampRecord(t);
      enqueueTaskUpsert(t); // children were previously detached locally only
    }
  });
  tasks = tasks.filter(t => t.id !== taskId);
  saveLocalCache();
  if (victim) enqueueTaskDelete(victim);
}

async function savePrefs() {
  prefs.tzOffsetMins = new Date().getTimezoneOffset();
  stampRecord(prefs);
  saveLocalCache();
  applyPrefsUI();
  enqueuePrefsUpsert();
}

function setSyncBadge(state, text) {
  const dot = document.getElementById("syncDot");
  const label = document.getElementById("syncLabel");
  if (!dot || !label) return;
  label.textContent = text;
  dot.className = "w-2 h-2 rounded-full " + (
    state === "synced" ? "bg-emerald-400" :
    state === "syncing" ? "bg-amber-400 animate-pulse" :
    "bg-rose-400"
  );
  updateCloudAccountModalUI();
}

function updateCloudAccountModalUI() {
  const badge = document.getElementById("modalCloudBadge");
  const statusText = document.getElementById("cloudAccountStatusText");
  const signOutBtn = document.getElementById("cloudSignOutBtn");
  const authFeedback = document.getElementById("cloudAuthFeedback");
  if (!badge || !statusText) return;

  if (cloudReady && currentUser) {
    badge.textContent = "Cloud Synced ✓";
    badge.className = "px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/20 text-emerald-400 font-semibold";
    statusText.innerHTML = `Signed in as <strong class="text-[var(--text-main)]">${esc(currentUser.email || currentUser.id)}</strong>. Use this same email on Desktop & Android to sync live.`;
    signOutBtn?.classList.remove("hidden");
    if (authFeedback && lastCloudError === "") authFeedback.textContent = "";
  } else {
    badge.textContent = "Not Synced";
    badge.className = "px-2 py-0.5 rounded-full text-[11px] bg-rose-500/20 text-rose-400 font-semibold";
    statusText.textContent = "Sign in with the same email & password on both Desktop and Android to sync your tasks in real time.";
    signOutBtn?.classList.add("hidden");
    if (authFeedback && lastCloudError) {
      authFeedback.textContent = lastCloudError;
    }
  }
}

function ensureSupabaseClient() {
  if (!supabaseClient && window.supabase && HARDCODED_SUPABASE_URL && HARDCODED_SUPABASE_KEY) {
    supabaseClient = window.supabase.createClient(HARDCODED_SUPABASE_URL, HARDCODED_SUPABASE_KEY);
  }
  return supabaseClient;
}

async function initCloudSync() {
  if (!ensureSupabaseClient()) {
    lastCloudError = "Supabase SDK failed to load (check internet connection).";
    setSyncBadge("offline", "Local Mode");
    return;
  }

  setSyncBadge("syncing", "Connecting...");
  try {
    const { data: sessionRes } = await supabaseClient.auth.getSession();
    if (sessionRes && sessionRes.session && sessionRes.session.user) {
      lastCloudError = "";
      await handleSignedInUser(sessionRes.session.user);
      return;
    }

    // TEMPORARY shared account — see js/data/auth-temp.js.
    const auto = await tryTemporaryAutoLogin(supabaseClient);
    if (auto.user) {
      lastCloudError = "";
      await handleSignedInUser(auto.user);
      return;
    }

    lastCloudError = auto.error;
    setSyncBadge("offline", "Sign In to Sync");
  } catch (err) {
    lastCloudError = "Connection error: " + err.message;
    setSyncBadge("offline", "Local Cache");
  }
}

async function manualCloudSignIn(isSignUp) {
  const email = (document.getElementById("syncEmailInput")?.value || "").trim();
  const password = document.getElementById("syncPasswordInput")?.value || "";
  const fb = document.getElementById("cloudAuthFeedback");
  if (!email || !password) {
    fb.textContent = "Enter both email and password.";
    return;
  }
  if (!ensureSupabaseClient()) {
    fb.textContent = "Supabase client unavailable (check internet).";
    return;
  }

  fb.textContent = isSignUp ? "Creating account..." : "Signing in...";
  try {
    const res = isSignUp
      ? await supabaseClient.auth.signUp({ email, password })
      : await supabaseClient.auth.signInWithPassword({ email, password });

    if (res.error) {
      fb.textContent = res.error.message;
      return;
    }
    if (res.data?.user && res.data?.session) {
      lastCloudError = "";
      fb.textContent = "✅ Signed in! Syncing tasks...";
      await handleSignedInUser(res.data.user);
      fb.textContent = "✅ Cloud Synced!";
    } else {
      fb.textContent = "Account created! Check your email to confirm (or turn OFF 'Confirm email' in Supabase Auth -> Providers -> Email).";
    }
  } catch (err) {
    fb.textContent = "Auth error: " + err.message;
  }
}

async function manualCloudSignOut() {
  if (supabaseClient) {
    await supabaseClient.auth.signOut();
  }
  if (realtimeChannel && supabaseClient) {
    supabaseClient.removeChannel(realtimeChannel);
    realtimeChannel = null;
  }
  currentUser = null;
  cloudReady = false;
  lastCloudError = "Signed out. Enter your email & password to sync.";
  setSyncBadge("offline", "Sign In to Sync");
}

async function handleSignedInUser(user) {
  currentUser = user;
  cloudReady = true;
  setSyncBadge("syncing", "Syncing...");

  // Push queued offline edits/deletes first, so the merge below sees them in the cloud.
  await flushOutbox();

  const { data: cloudTaskRows, error: tasksErr } = await supabaseClient
    .from("tasks")
    .select("id, data, updated_at, deleted_at")
    .eq("user_id", user.id);

  if (tasksErr) {
    console.warn("Cloud task fetch failed:", tasksErr.message);
    lastCloudError = "Could not load cloud tasks: " + tasksErr.message;
  } else if (Array.isArray(cloudTaskRows)) {
    tasks = mergeCloudTasks(tasks, cloudTaskRows);
    saveLocalCache();
  }

  const { data: prefRow, error: prefsErr } = await supabaseClient
    .from("user_prefs")
    .select("data, updated_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (prefsErr) {
    console.warn("Cloud prefs fetch failed:", prefsErr.message);
  } else if (prefRow && prefRow.data && timeOf(prefRow.data.updatedAt || prefRow.updated_at) >= timeOf(prefs.updatedAt)) {
    prefs = { ...prefs, ...prefRow.data, tzOffsetMins: new Date().getTimezoneOffset() };
    saveLocalCache();
  } else {
    enqueuePrefsUpsert(); // no cloud prefs yet, or local ones are newer
  }

  applyPrefsUI();
  renderAll();
  subscribeRealtime(user);

  if (tasksErr || prefsErr) setSyncBadge("offline", "Sync error");
  else updateSyncBadgeFromOutbox(false);
}

// Per-record last-writer-wins on the client edit time (data.updatedAt), falling back to the
// server's updated_at for rows written before that field existed. Local winners are re-queued.
function mergeCloudTasks(localTasks, cloudRows) {
  const localById = new Map(localTasks.map(t => [t.id, t]));
  const merged = [];
  const seen = new Set();

  for (const row of cloudRows) {
    const cloud = normalizeTaskRecord(row.data);
    if (!cloud || cloud.id !== row.id) continue; // invalid or mismatched row: ignore it
    seen.add(row.id);
    const local = localById.get(row.id);
    const cloudTime = timeOf(cloud.updatedAt || row.updated_at);

    if (row.deleted_at) {
      // Deleted elsewhere. Keep it only if this device edited it after the deletion.
      if (local && timeOf(local.updatedAt) > cloudTime) {
        merged.push(local);
        enqueueTaskUpsert(local);
      }
      continue;
    }
    if (local && timeOf(local.updatedAt) > cloudTime) {
      merged.push(local);
      enqueueTaskUpsert(local);
    } else {
      merged.push(cloud);
    }
  }

  const cloudHasRows = cloudRows.length > 0;
  for (const local of localTasks) {
    if (seen.has(local.id)) continue;
    // Untouched sample tasks from a fresh install must not be uploaded into an existing account.
    if (cloudHasRows && String(local.id).startsWith("seed_") && !local.updatedAt) continue;
    merged.push(local);
    enqueueTaskUpsert(local); // only on this device so far
  }
  return merged;
}

function applyIncomingTaskRow(row) {
  const incoming = row && normalizeTaskRecord(row.data);
  if (!incoming || incoming.id !== row.id) return false; // invalid or mismatched row: ignore it
  if (incoming.updatedBy === CLIENT_ID) return false; // echo of this device's own write

  const idx = tasks.findIndex(t => t.id === row.id);
  const local = idx >= 0 ? tasks[idx] : null;
  const incomingTime = incoming.updatedAt || row.updated_at;
  if (local && timeOf(local.updatedAt) > timeOf(incomingTime)) return false; // stale

  dropOutboxIfOlder(`tasks:${row.id}`, incomingTime);
  if (row.deleted_at) {
    if (idx >= 0) tasks.splice(idx, 1);
  } else if (idx >= 0) {
    tasks[idx] = incoming;
  } else {
    tasks.push(incoming);
  }
  return true;
}

function subscribeRealtime(user) {
  if (realtimeChannel) {
    supabaseClient.removeChannel(realtimeChannel);
  }
  realtimeChannel = supabaseClient
    .channel("flowlist-realtime")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "tasks", filter: `user_id=eq.${user.id}` },
      payload => {
        let changed = false;
        if (payload.eventType === "DELETE" && payload.old && payload.old.id) {
          const before = tasks.length;
          tasks = tasks.filter(t => t.id !== payload.old.id); // legacy hard delete
          changed = tasks.length !== before;
        } else if (payload.new) {
          changed = applyIncomingTaskRow(payload.new);
        }
        if (changed) {
          saveLocalCache();
          renderAll();
        }
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "user_prefs", filter: `user_id=eq.${user.id}` },
      payload => {
        const incoming = payload.new && payload.new.data;
        if (!incoming || incoming.updatedBy === CLIENT_ID) return;
        if (timeOf(prefs.updatedAt) > timeOf(incoming.updatedAt)) return;
        dropOutboxIfOlder("user_prefs", incoming.updatedAt);
        prefs = { ...prefs, ...incoming, tzOffsetMins: new Date().getTimezoneOffset() };
        saveLocalCache();
        applyPrefsUI();
        renderAll();
      }
    )
    .subscribe();
}
