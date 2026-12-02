// FlowList — Web-only reminders: in-page loop + OS notification fallback.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 18. OS NOTIFICATION-BAR FALLBACK & SILENCE MODAL (NO IN-APP POPUPS)
// =========================================================================
async function showSystemNotificationBarOnly(task) {
  if (isCurrentlySilenced()) return;
  if (isNativeAndroidApp()) return;
  if (!("Notification" in window) || Notification.permission !== "granted") return;

  const bodyText = task.startTime ? `Starts at ${task.startTime}` : "Scheduled for today";
  const tag = task.id || "flowlist-reminder";

  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) return;
        await reg.showNotification(task.title || "Task Reminder", {
          body: bodyText,
          tag,
          renotify: true,
          icon: "./icons/icon-192.png",
          badge: "./icons/badge-96.png",
          // service-worker.js opens this task when the reminder is tapped.
          data: { taskId: task.id || "" }
        });
        return;
      }
    }
    const n = new Notification(task.title || "Task Reminder", { body: bodyText, tag, icon: "./icons/icon-192.png" });
    n.onclick = () => {
      window.focus();
      openTaskFromNotification(task.id);
      n.close();
    };
  } catch (_) {}
}

function checkDueLocalReminders() {
  if (isCurrentlySilenced() || isNativeAndroidApp()) return;
  const now = new Date();
  const todayISO = toISODate(now);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const todayOccs = expandOccurrencesInRange(tasks, todayISO, todayISO);
  for (const occ of todayOccs) {
    const t = occ.task;
    if (t.status === "done" || t.notifyMuted) continue;
    const startMins = t.startTime ? timeToMins(t.startTime) : 9 * 60;
    if (startMins === null) continue;
    const fireMins = startMins - (Number(t.notifyBefore) || 0);
    const key = `${t.id}|${todayISO}|${fireMins}`;
    if (nowMins >= fireMins && nowMins <= fireMins + 2 && !firedLocalReminders.has(key)) {
      firedLocalReminders.add(key);
      showSystemNotificationBarOnly(t);
    }
  }
}
