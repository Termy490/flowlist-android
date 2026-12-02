// FlowList — Startup.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// Web only: the service worker keeps the app usable offline and shows push reminders.
// The Android app doesn't use it (clearConflictingWebViewServiceWorkers removes it there).
function registerServiceWorker() {
  if (isNativeAndroidApp() || isAndroidWebViewUA()) return;
  if (!("serviceWorker" in navigator)) return;
  const local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if (location.protocol !== "https:" && !local) return;
  navigator.serviceWorker.register("./service-worker.js").catch(err => {
    console.warn("Service worker not registered:", err);
  });
}

// A tapped web reminder opens its task: either via "?task=<id>" (new tab) or a
// message from the service worker (tab already open).
function initOpenTaskFromReminders() {
  const params = new URLSearchParams(location.search);
  const taskId = params.get("task");
  if (taskId) {
    params.delete("task");
    const query = params.toString();
    history.replaceState(null, "", location.pathname + (query ? "?" + query : "") + location.hash);
    openTaskFromNotification(taskId);
  }
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.addEventListener("message", event => {
      const data = event.data;
      if (data && data.type === "flowlist-open-task" && typeof data.taskId === "string") {
        openTaskFromNotification(data.taskId);
      }
    });
  }
}

function startApp() {
  clearConflictingWebViewServiceWorkers();
  registerServiceWorker();
  loadLocalCache();
  applyPrefsUI();
  bindGlobalEvents();
  renderAll();
  initOpenTaskFromReminders();
  initCloudSync();
  if (isNativeAndroidApp()) {
    initNativeReminders();
  } else {
    // Web only: this loop runs just while the page is open; the APK uses native alarms.
    setInterval(checkDueLocalReminders, 25000);
  }
}

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", startApp);
} else {
  startApp();
}
