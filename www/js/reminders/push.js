// FlowList — Permission UI, Web Push subscription and test sends.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 17. NATIVE ANDROID APK ALARMS, WEB PUSH & GITHUB BUILDER ZIP GENERATOR
// =========================================================================
function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function refreshPermissionStatusUI() {
  const badge = document.getElementById("permStatusBadge");
  const deniedHelp = document.getElementById("permDeniedHelp");
  const reasonEl = document.getElementById("permDeniedReason");
  const engineDesc = document.getElementById("pushEngineDesc");
  const diagEl = document.getElementById("nativeBridgeDiag");
  if (!badge || !deniedHelp) return;

  const cap = window.Capacitor;
  const LN = getCapacitorLocalNotifications();
  if (diagEl) {
    const capPlat = cap ? (typeof cap.getPlatform === "function" ? cap.getPlatform() : (cap.platform || "present")) : "none";
    const hasPlugin = !!LN;
    diagEl.textContent = `Bridge: ${cap ? "Capacitor(" + capPlat + ")" : "Web"} · LocalNotif: ${hasPlugin ? "Ready" : "No"} · Host: ${location.host || "local"}`;
  }

  if (LN) {
    if (engineDesc) {
      engineDesc.textContent = "Running inside Android Native APK Shell: using Android AlarmManager + Status-Bar Channels (works even when closed).";
    }
    try {
      const p = await LN.checkPermissions();
      if (p.display === "granted") {
        badge.textContent = "Android Native Allowed ✓";
        badge.className = "px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/20 text-emerald-400 font-semibold";
        deniedHelp.classList.add("hidden");
      } else {
        badge.textContent = "Tap Enable Below";
        badge.className = "px-2 py-0.5 rounded-full text-[11px] bg-amber-500/20 text-amber-300 font-semibold";
        deniedHelp.classList.add("hidden");
      }
    } catch (_) {}
    return;
  }

  const inIframe = (() => {
    try { return window.self !== window.top; } catch (_) { return true; }
  })();

  if (!("Notification" in window)) {
    badge.textContent = isAndroidWebViewUA() ? "Android Bridge Missing" : "Unsupported in this window";
    badge.className = "px-2 py-0.5 rounded-full text-[11px] bg-rose-500/20 text-rose-400 font-semibold";
    deniedHelp.classList.remove("hidden");
    if (reasonEl) {
      reasonEl.textContent = isAndroidWebViewUA()
        ? "Android WebView detected, but Capacitor's native bridge wasn't attached on this page load:"
        : "This browser context does not expose the OS Notification API.";
    }
    return;
  }

  if (inIframe) {
    badge.textContent = "Blocked (Preview Iframe)";
    badge.className = "px-2 py-0.5 rounded-full text-[11px] bg-rose-500/20 text-rose-400 font-semibold";
    deniedHelp.classList.remove("hidden");
    if (reasonEl) reasonEl.textContent = "You are viewing this inside an embedded iframe — open your Netlify HTTPS link or install the Android 17 APK.";
    return;
  }

  const perm = Notification.permission;
  if (perm === "granted") {
    badge.textContent = "Allowed ✓";
    badge.className = "px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/20 text-emerald-400 font-semibold";
    deniedHelp.classList.add("hidden");
  } else if (perm === "denied") {
    badge.textContent = "Blocked in Chrome Settings";
    badge.className = "px-2 py-0.5 rounded-full text-[11px] bg-rose-500/20 text-rose-400 font-semibold";
    deniedHelp.classList.remove("hidden");
    if (reasonEl) reasonEl.textContent = "Chrome returned 'denied' immediately (Incognito mode, global Chrome block, or site block):";
  } else {
    badge.textContent = "Ready to prompt";
    badge.className = "px-2 py-0.5 rounded-full text-[11px] bg-amber-500/20 text-amber-300 font-semibold";
    deniedHelp.classList.add("hidden");
  }
}

async function enablePushOnThisDevice() {
  const feedback = document.getElementById("pushActionFeedback");

  const LN = getCapacitorLocalNotifications();
  if (LN) {
    try {
      feedback.textContent = "Requesting Android 17 / One UI 9.0 status-bar permission...";
      const req = await LN.requestPermissions();
      await refreshPermissionStatusUI();
      if (req.display !== "granted") {
        feedback.textContent = "Permission denied. In One UI 9.0, open App Info -> Notifications -> Allow.";
        return;
      }
      if (LN.checkExactNotificationSetting) {
        try {
          const exact = await LN.checkExactNotificationSetting();
          if (exact && exact.exact_alarm !== "granted" && LN.changeExactNotificationSetting) {
            await LN.changeExactNotificationSetting();
          }
        } catch (_) {}
      }
      await ensureNativeChannel();
      await syncNativeAndroidAlarms();
      feedback.textContent = "✅ Native Android 17 status-bar alarms active! Tap 'Send Notification-Bar Test'.";
    } catch (err) {
      feedback.textContent = "Native permission error: " + err.message;
    }
    return;
  }

  const inIframe = (() => {
    try { return window.self !== window.top; } catch (_) { return true; }
  })();

  if (inIframe) {
    refreshPermissionStatusUI();
    feedback.textContent = "Cannot enable inside an embedded preview iframe. Open your https://...netlify.app URL or use the Android 17 APK.";
    return;
  }

  if (!("Notification" in window)) {
    refreshPermissionStatusUI();
    feedback.textContent = isAndroidWebViewUA()
      ? "Android WebView is missing the Capacitor bridge — check the 'Bridge:' line above and let me know what it says!"
      : "OS Notifications are not supported in this window.";
    return;
  }

  feedback.textContent = "Requesting OS notification-bar permission...";
  const perm = await Notification.requestPermission();
  refreshPermissionStatusUI();
  if (perm !== "granted") {
    feedback.textContent = "Chrome returned '" + perm + "'. Check Incognito mode or paste chrome://settings/content/notifications.";
    return;
  }

  if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
    feedback.textContent = "OS notifications allowed, but PushManager requires HTTPS + service-worker.js on Netlify.";
    return;
  }

  try {
    feedback.textContent = "Registering service worker & subscribing with VAPID key...";
    const reg = await navigator.serviceWorker.register("./service-worker.js");
    await navigator.serviceWorker.ready;

    const appServerKey = urlBase64ToUint8Array(HARDCODED_VAPID_PUBLIC_KEY);
    const existingSub = await reg.pushManager.getSubscription();
    if (existingSub) {
      try { await existingSub.unsubscribe(); } catch (_) {}
    }

    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: appServerKey
    });

    const subJson = sub.toJSON();
    if (!cloudReady || !supabaseClient || !currentUser) {
      await initCloudSync();
    }
    if (!currentUser) {
      feedback.textContent = "Push subscribed in browser, but sign in to your Cloud Sync Account above first.";
      return;
    }

    const { error } = await supabaseClient.from("push_subscriptions").upsert(
      {
        user_id: currentUser.id,
        endpoint: subJson.endpoint,
        p256dh: subJson.keys.p256dh,
        auth: subJson.keys.auth,
        device_label: navigator.userAgent.slice(0, 80)
      },
      { onConflict: "endpoint" }
    );

    if (error) {
      feedback.textContent = "Database save error: " + error.message;
    } else {
      feedback.textContent = "✅ System Notification-Bar Push enabled! Click 'Send Notification-Bar Test'.";
    }
  } catch (err) {
    feedback.textContent = "Service worker error: Make sure service-worker.js is in your Netlify folder (" + err.message + ").";
  }
}

async function sendRealPushTest() {
  const feedback = document.getElementById("pushActionFeedback");

  const LN = getCapacitorLocalNotifications();
  if (LN) {
    try {
      const p = await LN.checkPermissions();
      if (p.display !== "granted") {
        feedback.textContent = "Tap 'Enable Status-Bar Alerts' first.";
        return;
      }
      await ensureNativeChannel();
      await LN.schedule({
        notifications: [
          {
            id: 999001,
            title: "FlowList Native Android Ready!",
            body: "Delivered directly to your Android 17 / One UI 9.0 notification bar.",
            channelId: "flowlist_reminders_v1",
            schedule: { at: new Date(Date.now() + 1500), allowWhileIdle: true }
          }
        ]
      });
      feedback.textContent = "✅ Scheduled! Check your Android status bar in ~1 second.";
    } catch (err) {
      feedback.textContent = "Native test error: " + err.message;
    }
    return;
  }

  if (!("Notification" in window) || Notification.permission !== "granted") {
    refreshPermissionStatusUI();
    feedback.textContent = "Allow OS notifications first by clicking 'Enable Status-Bar Alerts'.";
    return;
  }

  feedback.textContent = "Sending real Web Push to your OS / Android notification bar...";

  if (!supabaseClient) {
    await initCloudSync();
  }

  try {
    const { data: sessionRes } = supabaseClient ? await supabaseClient.auth.getSession() : { data: null };
    const jwt = sessionRes?.session?.access_token;
    if (!jwt) {
      feedback.textContent = "Sign in to your Cloud Sync Account above first.";
      return;
    }

    const res = await fetch(`${HARDCODED_SUPABASE_URL}/functions/v1/send-push-reminders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${jwt}`,
        "apikey": HARDCODED_SUPABASE_KEY
      },
      body: JSON.stringify({ test: true })
    });
    const data = await res.json();
    if (res.ok) {
      if ((data.sent ?? 0) > 0) {
        feedback.textContent = `✅ Sent to OS notification bar on ${data.sent} registered device(s)!`;
      } else {
        feedback.textContent = "0 devices registered yet — click 'Enable Status-Bar Alerts' first.";
      }
    } else {
      feedback.textContent = `Push worker error: ${data.error || res.statusText}`;
    }
  } catch (err) {
    feedback.textContent = "Push worker request failed: " + err.message;
  }
}
