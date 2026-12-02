// FlowList — Offline outbox: queues cloud writes in localStorage and retries until Supabase accepts them.
// Classic script: shares globals with the other js/ files; see load order in index.html.
//
// Every local change is applied to `tasks`/`prefs` first, then queued here. One entry per record
// (key "tasks:<id>" or "user_prefs"): a newer change to the same record replaces the queued one,
// so the queue never grows beyond the number of records touched while offline.
//
// supabase-js v2 never throws on HTTP/network failure; it returns { error }. Every call below
// checks that, and a failed batch stays queued and is retried with backoff, on reconnect and on resume.

// Identifies this device's writes so realtime echoes of them can be ignored.
const CLIENT_ID = (() => {
  try {
    let id = localStorage.getItem("flowlist_client_id");
    if (!id) {
      id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : uid();
      localStorage.setItem("flowlist_client_id", id);
    }
    return id;
  } catch (_) {
    return uid();
  }
})();

const OUTBOX_KEY = "flowlist_outbox_v1";
const OUTBOX_BATCH = 200;
const OUTBOX_RETRY_MIN_MS = 5000;
const OUTBOX_RETRY_MAX_MS = 5 * 60 * 1000;

let outbox = loadOutbox();
let outboxFlushing = false;
let outboxFlushAgain = false;
let outboxRetryTimer = null;
let outboxRetryDelay = 0;

function loadOutbox() {
  try {
    const raw = JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
}

function saveOutbox() {
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox));
  } catch (_) {}
}

function timeOf(iso) {
  return Date.parse(iso || "") || 0;
}

// Marks a record as edited now, by this device. Merge and echo-filtering rely on these two fields.
function stampRecord(rec) {
  rec.updatedAt = new Date().toISOString();
  rec.updatedBy = CLIENT_ID;
  return rec;
}

function putOutbox(entry) {
  entry.rev = uid();
  outbox = outbox.filter(e => e.key !== entry.key);
  outbox.push(entry);
  saveOutbox();
  flushOutbox();
}

function enqueueTaskUpsert(task) {
  putOutbox({ key: `tasks:${task.id}`, table: "tasks", id: task.id, data: JSON.parse(JSON.stringify(task)), deletedAt: null });
}

function enqueueTaskDelete(task) {
  const data = stampRecord(JSON.parse(JSON.stringify(task)));
  data.deletedAt = data.updatedAt;
  putOutbox({ key: `tasks:${task.id}`, table: "tasks", id: task.id, data, deletedAt: data.deletedAt });
}

function enqueuePrefsUpsert() {
  putOutbox({ key: "user_prefs", table: "user_prefs", data: JSON.parse(JSON.stringify(prefs)) });
}

// A newer change for this record arrived from another device: a queued older write must not overwrite it.
function dropOutboxIfOlder(key, incomingUpdatedAt) {
  const before = outbox.length;
  outbox = outbox.filter(e => !(e.key === key && timeOf(e.data && e.data.updatedAt) <= timeOf(incomingUpdatedAt)));
  if (outbox.length !== before) saveOutbox();
}

function removeSentEntries(sent) {
  const sentRevs = new Set(sent.map(e => e.rev));
  // Only drop entries whose rev is unchanged: a record edited mid-flight stays queued.
  outbox = outbox.filter(e => !sentRevs.has(e.rev));
  saveOutbox();
}

function scheduleOutboxRetry() {
  clearTimeout(outboxRetryTimer);
  outboxRetryDelay = Math.min(Math.max(outboxRetryDelay * 2, OUTBOX_RETRY_MIN_MS), OUTBOX_RETRY_MAX_MS);
  outboxRetryTimer = setTimeout(flushOutbox, outboxRetryDelay);
}

function updateSyncBadgeFromOutbox(failed) {
  if (!cloudReady || !currentUser) return;
  if (failed) setSyncBadge("offline", `Sync pending (${outbox.length})`);
  else if (outbox.length === 0) setSyncBadge("synced", "Cloud Synced");
}

async function sendOutboxBatch(batch) {
  const taskEntries = batch.filter(e => e.table === "tasks");
  for (let i = 0; i < taskEntries.length; i += OUTBOX_BATCH) {
    const chunk = taskEntries.slice(i, i + OUTBOX_BATCH);
    // updated_at is omitted on purpose: the server trigger sets it.
    const rows = chunk.map(e => ({ id: e.id, user_id: currentUser.id, data: e.data, deleted_at: e.deletedAt || null }));
    const { error } = await supabaseClient.from("tasks").upsert(rows);
    if (error) throw error;
    removeSentEntries(chunk);
  }

  const prefsEntry = batch.find(e => e.table === "user_prefs");
  if (prefsEntry) {
    const { error } = await supabaseClient.from("user_prefs").upsert({ user_id: currentUser.id, data: prefsEntry.data });
    if (error) throw error;
    removeSentEntries([prefsEntry]);
  }
}

// Safe to call any time: it no-ops when signed out, and serialises overlapping calls.
async function flushOutbox() {
  if (!cloudReady || !supabaseClient || !currentUser) return;
  if (outboxFlushing) {
    outboxFlushAgain = true;
    return;
  }
  outboxFlushing = true;
  clearTimeout(outboxRetryTimer);
  try {
    do {
      outboxFlushAgain = false;
      if (outbox.length === 0) break;
      await sendOutboxBatch(outbox.slice());
    } while (outboxFlushAgain || outbox.length > 0);
    outboxRetryDelay = 0;
    updateSyncBadgeFromOutbox(false);
  } catch (err) {
    console.warn("Cloud sync failed; will retry:", err && (err.message || err));
    lastCloudError = "Cloud sync failed: " + ((err && err.message) || "network error") + ". Changes are saved on this device and will retry.";
    updateSyncBadgeFromOutbox(true);
    scheduleOutboxRetry();
  } finally {
    outboxFlushing = false;
  }
}

window.addEventListener("online", () => flushOutbox());
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") flushOutbox();
});
