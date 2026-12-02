// FlowList — Global DOM event bindings.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 19. GLOBAL EVENT LISTENERS & INITIALIZATION
// =========================================================================
function bindGlobalEvents() {
  document.getElementById("searchInput").addEventListener("input", e => {
    searchQuery = e.target.value.trim();
    renderAll();
  });
  document.getElementById("priorityFilter").addEventListener("change", e => {
    activePriorityFilter = e.target.value;
    renderAll();
  });

  document.querySelectorAll(".view-tab").forEach(btn => {
    btn.addEventListener("click", () => {
      prefs.activeView = btn.dataset.view;
      savePrefs();
      renderAll();
    });
  });

  document.getElementById("newTaskBtn").addEventListener("click", () => openTaskModal(null, {}));
  document.getElementById("closeTaskModalBtn").addEventListener("click", closeTaskModal);
  document.getElementById("cancelTaskBtn").addEventListener("click", closeTaskModal);

  document.getElementById("taskMuteQuickBtn").addEventListener("click", () => {
    editingDraftMute = !editingDraftMute;
    updateMuteBtnUI();
  });

  document.getElementById("taskRecurrenceInput").addEventListener("change", updateCustomRecurrenceVisibility);
  document.getElementById("customRecUnitInput").addEventListener("change", updateCustomRecurrenceVisibility);
  document.querySelectorAll(".rec-dow-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const dow = Number(btn.dataset.dow);
      if (editingSelectedWeekdays.has(dow) && editingSelectedWeekdays.size > 1) {
        editingSelectedWeekdays.delete(dow);
      } else {
        editingSelectedWeekdays.add(dow);
      }
      updateCustomRecurrenceVisibility();
    });
  });

  document.getElementById("taskColorInput").addEventListener("input", e => {
    editingDraftCustomColor = e.target.value;
  });
  document.getElementById("taskClearColorBtn").addEventListener("click", () => {
    editingDraftCustomColor = "";
    const st = document.getElementById("taskStatusInput").value;
    document.getElementById("taskColorInput").value = getStatusColor(st);
  });

  const notesEditor = document.getElementById("taskNotesEditor");
  notesEditor.addEventListener("click", e => {
    const a = e.target.closest("a");
    if (a && a.href) {
      e.preventDefault();
      window.open(a.href, "_blank", "noopener,noreferrer");
    }
  });
  notesEditor.addEventListener("contextmenu", e => {
    const a = e.target.closest("a");
    if (a) {
      e.preventDefault();
      rightClickedAnchor = a;
      const pop = document.getElementById("linkRenamePopover");
      const inp = document.getElementById("linkRenameInput");
      inp.value = a.textContent || a.href;
      pop.style.left = `${Math.min(window.innerWidth - 300, e.clientX)}px`;
      pop.style.top = `${Math.min(window.innerHeight - 130, e.clientY)}px`;
      pop.classList.remove("hidden");
      inp.focus();
    }
  });
  notesEditor.addEventListener("blur", () => {
    notesEditor.innerHTML = linkifyNotesHTML(notesEditor.innerHTML);
  });

  document.getElementById("linkRenameCancel").addEventListener("click", () => {
    document.getElementById("linkRenamePopover").classList.add("hidden");
    rightClickedAnchor = null;
  });
  document.getElementById("linkRenameSave").addEventListener("click", () => {
    if (rightClickedAnchor) {
      const val = document.getElementById("linkRenameInput").value.trim();
      if (val) rightClickedAnchor.textContent = val;
    }
    document.getElementById("linkRenamePopover").classList.add("hidden");
    rightClickedAnchor = null;
  });

  const addSubFromInput = () => {
    const inp = document.getElementById("newSubtaskInput");
    const val = inp.value.trim();
    if (!val) return;
    pendingModalSubtasks.push({
      id: uid(),
      title: val,
      status: "not_started",
      priority: "medium",
      startDate: "",
      endDate: "",
      startTime: "",
      endTime: "",
      recurrence: "none",
      notesHtml: "",
      notifyMuted: false,
      notifyBefore: 15
    });
    inp.value = "";
    renderModalSubtasks();
  };
  document.getElementById("addSubtaskBtn").addEventListener("click", addSubFromInput);
  document.getElementById("newSubtaskInput").addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      addSubFromInput();
    }
  });

  document.getElementById("taskForm").addEventListener("submit", async e => {
    e.preventDefault();
    const existingId = document.getElementById("taskIdInput").value;
    const id = existingId || uid();
    const startDate = document.getElementById("taskStartDateInput").value;
    let endDate = document.getElementById("taskEndDateInput").value || startDate;
    if (startDate && endDate && endDate < startDate) endDate = startDate;

    const notesEl = document.getElementById("taskNotesEditor");
    const cleanNotesHtml = linkifyNotesHTML(notesEl.innerHTML);

    const taskObj = {
      id,
      title: document.getElementById("taskTitleInput").value.trim() || "Untitled Task",
      status: document.getElementById("taskStatusInput").value,
      priority: document.getElementById("taskPriorityInput").value,
      parentId: document.getElementById("taskParentInput").value || "",
      startDate,
      endDate,
      startTime: document.getElementById("taskStartTimeInput").value || "",
      endTime: document.getElementById("taskEndTimeInput").value || "",
      recurrence: document.getElementById("taskRecurrenceInput").value,
      recurrenceInterval: Math.max(1, Number(document.getElementById("customRecIntervalInput").value) || 1),
      recurrenceUnit: document.getElementById("customRecUnitInput").value,
      recurrenceDays: Array.from(editingSelectedWeekdays).sort((a, b) => a - b),
      notesHtml: cleanNotesHtml,
      notifyMuted: editingDraftMute,
      notifyBefore: Number(document.getElementById("taskNotifyBeforeInput").value) || 0,
      focusPinned: document.getElementById("taskFocusInput").checked,
      customColor: editingDraftCustomColor,
      order: existingId ? (tasks.find(x => x.id === existingId)?.order ?? tasks.length) : tasks.length + 1
    };

    await saveTask(taskObj);

    for (const sub of pendingModalSubtasks) {
      sub.parentId = id;
      await saveTask(sub);
    }

    closeTaskModal();
    renderAll();
  });

  document.getElementById("deleteTaskBtn").addEventListener("click", async () => {
    const id = document.getElementById("taskIdInput").value;
    if (id) {
      await deleteTaskById(id);
      closeTaskModal();
      renderAll();
    }
  });

  const openAlertsModal = (tab = "silence") => {
    const modal = document.getElementById("alertsModal");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    switchAlertTab(tab);
    renderAlertsModalContent();
  };
  document.getElementById("alertsBtn").addEventListener("click", () => openAlertsModal("silence"));
  document.getElementById("syncStatusBtn").addEventListener("click", () => openAlertsModal("push"));
  document.getElementById("closeAlertsModalBtn").addEventListener("click", () => {
    const modal = document.getElementById("alertsModal");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  });

  const switchAlertTab = tabName => {
    document.getElementById("alertTabSilence").classList.toggle("hidden", tabName !== "silence");
    document.getElementById("alertTabPush").classList.toggle("hidden", tabName !== "push");
    document.getElementById("alertTabAndroid").classList.toggle("hidden", tabName !== "android");
    document.querySelectorAll(".alert-tab-btn").forEach(b => {
      const active = b.dataset.alerttab === tabName;
      b.className = "alert-tab-btn py-2.5 shrink-0 " +
        (active ? "font-semibold border-b-2 border-blue-500 text-blue-400" : "font-medium text-[var(--text-muted)]");
    });
  };
  document.querySelectorAll(".alert-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => switchAlertTab(btn.dataset.alerttab));
  });

  document.querySelectorAll(".dnd-preset-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      const mode = btn.dataset.mute;
      if (mode === "60") {
        prefs.globalMute = false;
        prefs.muteUntil = Date.now() + 60 * 60 * 1000;
      } else if (mode === "tomorrow") {
        const tom = new Date();
        tom.setDate(tom.getDate() + 1);
        tom.setHours(9, 0, 0, 0);
        prefs.globalMute = false;
        prefs.muteUntil = tom.getTime();
      } else if (mode === "forever") {
        prefs.globalMute = true;
        prefs.muteUntil = null;
      }
      await savePrefs();
      renderAlertsModalContent();
    });
  });
  document.getElementById("resumeAlertsBtn").addEventListener("click", async () => {
    prefs.globalMute = false;
    prefs.muteUntil = null;
    await savePrefs();
    renderAlertsModalContent();
  });

  document.getElementById("cloudSignInBtn")?.addEventListener("click", () => manualCloudSignIn(false));
  document.getElementById("cloudSignUpBtn")?.addEventListener("click", () => manualCloudSignIn(true));
  document.getElementById("cloudSignOutBtn")?.addEventListener("click", manualCloudSignOut);

  document.getElementById("enableDevicePushBtn").addEventListener("click", enablePushOnThisDevice);
  document.getElementById("sendRealPushTestBtn").addEventListener("click", sendRealPushTest);
  document.getElementById("copyChromeNotifUrlBtn")?.addEventListener("click", e => {
    const ta = document.createElement("textarea");
    ta.value = "chrome://settings/content/notifications";
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      e.currentTarget.textContent = "✓ Copied! Paste in Chrome's address bar";
    } catch (_) {}
    ta.remove();
  });

  document.getElementById("checkApkUpdateBtn")?.addEventListener("click", checkGitHubApkRelease);

  document.getElementById("customizeBtn").addEventListener("click", () => {
    const modal = document.getElementById("customizeModal");
    const wrap = document.getElementById("statusColorPickers");
    wrap.innerHTML = STATUS_LIST.map(st => `
      <label class="flex items-center justify-between p-2 rounded-lg app-elevated">
        <span>${esc(st.label)}</span>
        <input type="color" data-stcolor="${st.id}" value="${getStatusColor(st.id)}" class="w-6 h-6 rounded border-0 bg-transparent cursor-pointer" />
      </label>
    `).join("");
    wrap.querySelectorAll("[data-stcolor]").forEach(inp => {
      inp.addEventListener("input", () => {
        prefs.statusColors = prefs.statusColors || {};
        prefs.statusColors[inp.dataset.stcolor] = inp.value;
        savePrefs();
        renderAll();
      });
    });
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  });
  document.getElementById("closeCustomizeModalBtn").addEventListener("click", () => {
    const modal = document.getElementById("customizeModal");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  });
  document.getElementById("themeToggleBtn").addEventListener("click", async () => {
    prefs.theme = prefs.theme === "light" ? "dark" : "light";
    await savePrefs();
  });
  document.getElementById("resetColorsBtn").addEventListener("click", async () => {
    prefs.statusColors = {};
    await savePrefs();
    renderAll();
  });
}
