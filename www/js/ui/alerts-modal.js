// FlowList — Notifications / silence modal.
// Classic script: shares globals with the other js/ files; see load order in index.html.

function renderAlertsModalContent() {
  updateAlertsHeaderState();
  updateCloudAccountModalUI();
  refreshPermissionStatusUI();

  const heading = document.getElementById("dndStatusHeading");
  const sub = document.getElementById("dndStatusSub");
  const resumeBtn = document.getElementById("resumeAlertsBtn");

  if (prefs.globalMute) {
    heading.textContent = "🔇 All Notifications Muted Indefinitely";
    sub.textContent = "Native Android alarms & push notifications are paused.";
    resumeBtn.classList.remove("hidden");
  } else if (prefs.muteUntil && Date.now() < prefs.muteUntil) {
    const untilStr = new Date(prefs.muteUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    heading.textContent = `🔕 Silenced Until ${untilStr}`;
    sub.textContent = "Alarms & push notifications will resume automatically.";
    resumeBtn.classList.remove("hidden");
  } else {
    heading.textContent = "🔔 Notifications Active";
    sub.textContent = isNativeAndroidApp()
      ? "Using Native Android 17 AlarmManager + Status Bar."
      : "Synced across Desktop & Android push worker.";
    resumeBtn.classList.add("hidden");
  }

  const todayISO = toISODate(new Date());
  const occs = expandOccurrencesInRange(tasks.filter(t => t.status !== "done"), todayISO, todayISO);
  const listEl = document.getElementById("upcomingRemindersList");
  if (!occs.length) {
    listEl.innerHTML = `<div class="text-[var(--text-muted)] py-3">No scheduled tasks remaining for today.</div>`;
  } else {
    listEl.innerHTML = occs.map(o => `
      <div class="flex items-center justify-between px-3 py-2 rounded-lg app-elevated">
        <div class="truncate pr-2">
          <span class="font-semibold">${esc(o.task.title)}</span>
          <span class="text-[var(--text-muted)] font-mono ml-1.5">${esc(o.task.startTime || "09:00")}</span>
        </div>
        <button type="button" data-quickmute="${o.task.id}" class="px-2 py-0.5 rounded app-surface text-[11px] shrink-0">
          ${o.task.notifyMuted ? "🔕 Muted" : "🔔 On"}
        </button>
      </div>
    `).join("");

    listEl.querySelectorAll("[data-quickmute]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const t = tasks.find(x => x.id === btn.dataset.quickmute);
        if (t) {
          t.notifyMuted = !t.notifyMuted;
          await saveTask(t);
          renderAlertsModalContent();
          renderAll();
        }
      });
    });
  }
}
