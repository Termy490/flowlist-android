// FlowList — Android (Capacitor LocalNotifications) reminder scheduler.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 3. CAPACITOR ANDROID 17 / ONE UI 9.0 NATIVE BRIDGE (DIRECT + PROXY)
// =========================================================================
function isAndroidWebViewUA() {
  const ua = navigator.userAgent || "";
  return /; wv\)/i.test(ua) || (/Android/i.test(ua) && /Version\/[\d.]+/i.test(ua));
}

function isNativeAndroidApp() {
  const cap = window.Capacitor;
  if (!cap) return false;
  try {
    if (typeof cap.isNativePlatform === "function" && cap.isNativePlatform()) return true;
    if (cap.isNative === true) return true;
    if (typeof cap.getPlatform === "function" && cap.getPlatform() === "android") return true;
    if (cap.platform === "android") return true;
  } catch (_) {}
  return false;
}

function getCapacitorLocalNotifications() {
  const cap = window.Capacitor;
  if (!cap || !isNativeAndroidApp()) return null;

  if (cap.Plugins && cap.Plugins.LocalNotifications) {
    return cap.Plugins.LocalNotifications;
  }

  if (typeof cap.registerPlugin === "function") {
    try {
      const registered = cap.registerPlugin("LocalNotifications");
      if (registered) return registered;
    } catch (_) {}
  }

  if (typeof cap.nativePromise === "function") {
    return {
      checkPermissions: () => cap.nativePromise("LocalNotifications", "checkPermissions", {}),
      requestPermissions: () => cap.nativePromise("LocalNotifications", "requestPermissions", {}),
      checkExactNotificationSetting: () => cap.nativePromise("LocalNotifications", "checkExactNotificationSetting", {}),
      changeExactNotificationSetting: () => cap.nativePromise("LocalNotifications", "changeExactNotificationSetting", {}),
      createChannel: opts => cap.nativePromise("LocalNotifications", "createChannel", opts),
      getPending: () => cap.nativePromise("LocalNotifications", "getPending", {}),
      cancel: opts => cap.nativePromise("LocalNotifications", "cancel", opts),
      schedule: opts => cap.nativePromise("LocalNotifications", "schedule", opts)
    };
  }

  return null;
}

async function clearConflictingWebViewServiceWorkers() {
  if (!isNativeAndroidApp() && !isAndroidWebViewUA()) return;
  if (!("serviceWorker" in navigator)) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    if (regs && regs.length > 0) {
      await Promise.all(regs.map(r => r.unregister()));
      if (!sessionStorage.getItem("flowlist_sw_cleared_once")) {
        sessionStorage.setItem("flowlist_sw_cleared_once", "1");
        window.location.reload();
      }
    }
  } catch (_) {}
}

async function ensureNativeChannel() {
  const LN = getCapacitorLocalNotifications();
  if (!LN || !LN.createChannel) return;
  try {
    await LN.createChannel({
      id: "flowlist_reminders_v1",
      name: "Task Reminders",
      description: "Exact task reminders in Android status bar",
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true
    });
  } catch (_) {}
}

function hashStringToInt(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h % 2147480000) + 100;
}

function queueNativeAlarmSync() {
  if (!isNativeAndroidApp()) return;
  clearTimeout(nativeSyncTimer);
  nativeSyncTimer = setTimeout(() => {
    syncNativeAndroidAlarms();
  }, 650);
}

// Reminder window and cap. Android allows ~500 pending alarms per app;
// 200 leaves headroom and covers 14 days of busy recurring schedules.
const NATIVE_REMINDER_DAYS = 14;
const NATIVE_REMINDER_MAX = 200;
let nativeSyncRunning = false;
let nativeSyncAgain = false;

// Serialises syncs so two overlapping cancel+schedule passes can't interleave
// (e.g. a local edit and a realtime echo arriving together).
async function syncNativeAndroidAlarms() {
  if (!isNativeAndroidApp()) return;
  if (nativeSyncRunning) {
    nativeSyncAgain = true;
    return;
  }
  nativeSyncRunning = true;
  try {
    do {
      nativeSyncAgain = false;
      await syncNativeAndroidAlarmsOnce();
    } while (nativeSyncAgain);
  } finally {
    nativeSyncRunning = false;
  }
}

async function syncNativeAndroidAlarmsOnce() {
  const LN = getCapacitorLocalNotifications();
  if (!LN) return;

  try {
    // Cancel first, even if permission was revoked, so stale alarms never linger.
    const pending = await LN.getPending();
    if (pending && Array.isArray(pending.notifications) && pending.notifications.length > 0) {
      await LN.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) });
    }

    const perm = await LN.checkPermissions();
    if (perm.display !== "granted") return;
    await ensureNativeChannel();

    if (isCurrentlySilenced()) return;

    const now = new Date();
    const startISO = toISODate(now);
    const endISO = addDaysISO(startISO, NATIVE_REMINDER_DAYS);
    const occs = expandOccurrencesInRange(tasks, startISO, endISO);
    const toSchedule = [];

    for (const occ of occs) {
      const t = occ.task;
      if (t.status === "done" || t.notifyMuted) continue;

      const [y, m, d] = occ.occStartISO.split("-").map(Number);
      let hr = 9, mn = 0;
      if (t.startTime) {
        const parts = t.startTime.split(":").map(Number);
        if (!isNaN(parts[0]) && !isNaN(parts[1])) {
          hr = parts[0];
          mn = parts[1];
        }
      }

      const eventDate = new Date(y, m - 1, d, hr, mn, 0, 0);
      const beforeMs = (Number(t.notifyBefore) || 0) * 60000;
      const fireAt = new Date(eventDate.getTime() - beforeMs);

      if (fireAt.getTime() <= Date.now() + 3000) continue;

      toSchedule.push({
        id: hashStringToInt(`${t.id}|${occ.occStartISO}|${t.startTime || "09:00"}`),
        title: t.title || "Task Reminder",
        body: t.startTime ? `Starts at ${t.startTime}` : "Scheduled for today",
        channelId: "flowlist_reminders_v1",
        schedule: {
          at: fireAt,
          allowWhileIdle: true
        },
        extra: { taskId: t.id }
      });
    }

    // Soonest first, so the cap drops far-future reminders rather than tomorrow's.
    toSchedule.sort((a, b) => a.schedule.at - b.schedule.at);
    if (toSchedule.length > 0) {
      await LN.schedule({ notifications: toSchedule.slice(0, NATIVE_REMINDER_MAX) });
    }
  } catch (err) {
    console.warn("Native alarm sync warning:", err);
  }
}

// Asks for POST_NOTIFICATIONS on first launch and, once, sends the user to the
// exact-alarm setting (Android 12+). Later launches just re-check silently.
async function ensureNativeReminderPermissions() {
  const LN = getCapacitorLocalNotifications();
  if (!LN) return false;
  try {
    let perm = await LN.checkPermissions();
    if (perm.display === "prompt" || perm.display === "prompt-with-rationale") {
      perm = await LN.requestPermissions();
    }
    if (perm.display !== "granted") return false;

    if (LN.checkExactNotificationSetting && LN.changeExactNotificationSetting
        && !localStorage.getItem("flowlist_exact_alarm_asked")) {
      const exact = await LN.checkExactNotificationSetting();
      if (exact && exact.exact_alarm !== "granted") {
        localStorage.setItem("flowlist_exact_alarm_asked", "1");
        await LN.changeExactNotificationSetting();
      }
    }
    await ensureNativeChannel();
    return true;
  } catch (err) {
    console.warn("Native permission check failed:", err);
    return false;
  }
}

function openTaskFromNotification(taskId) {
  if (!taskId) return;
  const task = tasks.find(t => t.id === taskId);
  if (task) openTaskModal(task);
}

// Native-only: permissions, tap-to-open, and reschedule on resume.
// Edits and syncs already reschedule via saveLocalCache() -> queueNativeAlarmSync().
async function initNativeReminders() {
  if (!isNativeAndroidApp()) return;
  const LN = getCapacitorLocalNotifications();
  if (!LN) return;

  if (typeof LN.addListener === "function") {
    try {
      // The plugin retains this event until a listener exists, so a tap that
      // cold-starts the app is still delivered here once the page loads.
      await LN.addListener("localNotificationActionPerformed", action => {
        const extra = action && action.notification && action.notification.extra;
        openTaskFromNotification(extra && extra.taskId);
      });
    } catch (err) {
      console.warn("Notification tap listener failed:", err);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") queueNativeAlarmSync();
  });

  await ensureNativeReminderPermissions();
  queueNativeAlarmSync();
}
