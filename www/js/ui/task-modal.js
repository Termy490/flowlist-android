// FlowList — Task editor modal, custom recurrence and subtasks.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 16. TASK MODAL, CUSTOM RECURRENCE UI & RESIZABLE NOTES
// =========================================================================
let editingDraftMute = false;
let editingDraftCustomColor = "";
let editingSelectedWeekdays = new Set([1]);
let pendingModalSubtasks = [];

function updateMuteBtnUI() {
  const btn = document.getElementById("taskMuteQuickBtn");
  if (!btn) return;
  btn.textContent = editingDraftMute ? "🔕 Muted" : "🔔 Notify";
}

function updateCustomRecurrenceVisibility() {
  const recVal = document.getElementById("taskRecurrenceInput").value;
  const box = document.getElementById("customRecurrenceBox");
  const unitVal = document.getElementById("customRecUnitInput").value;
  const wkWrap = document.getElementById("customRecWeekdaysWrap");

  box.classList.toggle("hidden", recVal !== "custom");
  wkWrap.classList.toggle("hidden", unitVal !== "weeks");

  document.querySelectorAll(".rec-dow-btn").forEach(btn => {
    const dow = Number(btn.dataset.dow);
    const on = editingSelectedWeekdays.has(dow);
    btn.className = "rec-dow-btn px-2 py-1 rounded-md text-[11px] font-medium border transition " +
      (on ? "bg-blue-600 text-white border-blue-500" : "border-[var(--border-subtle)] text-[var(--text-muted)]");
  });
}

function openTaskModal(task = null, defaults = {}) {
  const modal = document.getElementById("taskModal");
  const isEdit = !!task;
  document.getElementById("taskModalTitle").textContent = isEdit ? "Edit Task" : "New Task";
  document.getElementById("deleteTaskBtn").classList.toggle("hidden", !isEdit);

  const statusSel = document.getElementById("taskStatusInput");
  statusSel.innerHTML = STATUS_LIST.map(s => `<option value="${s.id}">${esc(s.label)}</option>`).join("");

  const parentSel = document.getElementById("taskParentInput");
  parentSel.innerHTML = `<option value="">None (Top-level)</option>` +
    tasks.filter(t => !task || t.id !== task.id).map(t => `<option value="${t.id}">${esc(t.title)}</option>`).join("");

  const t = task || {
    id: "",
    title: "",
    status: defaults.status || "not_started",
    priority: defaults.priority || "medium",
    parentId: defaults.parentId || "",
    startDate: defaults.startDate !== undefined ? defaults.startDate : toISODate(new Date()),
    endDate: defaults.endDate !== undefined ? defaults.endDate : (defaults.startDate !== undefined ? defaults.startDate : toISODate(new Date())),
    startTime: defaults.startTime || "",
    endTime: defaults.endTime || "",
    recurrence: "none",
    recurrenceInterval: 1,
    recurrenceUnit: "days",
    recurrenceDays: [1],
    notesHtml: "",
    notifyMuted: false,
    notifyBefore: 15,
    focusPinned: !!defaults.focusPinned,
    customColor: ""
  };

  document.getElementById("taskIdInput").value = t.id || "";
  document.getElementById("taskTitleInput").value = t.title || "";
  statusSel.value = t.status || "not_started";
  document.getElementById("taskPriorityInput").value = t.priority || "medium";
  parentSel.value = t.parentId || "";
  document.getElementById("taskStartDateInput").value = t.startDate || "";
  document.getElementById("taskEndDateInput").value = t.endDate || t.startDate || "";
  document.getElementById("taskStartTimeInput").value = t.startTime || "";
  document.getElementById("taskEndTimeInput").value = t.endTime || "";
  document.getElementById("taskRecurrenceInput").value = t.recurrence || "none";
  document.getElementById("customRecIntervalInput").value = t.recurrenceInterval || 1;
  document.getElementById("customRecUnitInput").value = t.recurrenceUnit || "days";
  document.getElementById("taskNotifyBeforeInput").value = String(t.notifyBefore ?? 15);
  document.getElementById("taskFocusInput").checked = !!t.focusPinned;

  editingDraftMute = !!t.notifyMuted;
  editingDraftCustomColor = t.customColor || "";
  document.getElementById("taskColorInput").value = editingDraftCustomColor || getStatusColor(t.status || "not_started");

  editingSelectedWeekdays = new Set(Array.isArray(t.recurrenceDays) && t.recurrenceDays.length ? t.recurrenceDays : [1]);
  updateMuteBtnUI();
  updateCustomRecurrenceVisibility();

  const notesEl = document.getElementById("taskNotesEditor");
  notesEl.innerHTML = linkifyNotesHTML(t.notesHtml || "");

  pendingModalSubtasks = isEdit ? tasks.filter(c => c.parentId === t.id).map(c => ({ ...c })) : [];
  renderModalSubtasks();

  modal.classList.remove("hidden");
  modal.classList.add("flex");
  setTimeout(() => document.getElementById("taskTitleInput").focus(), 30);
}

function renderModalSubtasks() {
  const list = document.getElementById("modalSubtasksList");
  list.innerHTML = pendingModalSubtasks.map((sub, idx) => `
    <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg app-elevated text-xs">
      <label class="flex items-center gap-2 flex-1 cursor-pointer truncate">
        <input type="checkbox" data-subidx="${idx}" class="sub-done-chk rounded accent-blue-600" ${sub.status === "done" ? "checked" : ""} />
        <span class="${sub.status === "done" ? "line-through text-[var(--text-muted)]" : ""} truncate">${esc(sub.title)}</span>
      </label>
      <button type="button" data-subdel="${idx}" class="text-[var(--text-muted)] hover:text-rose-400">✕</button>
    </div>
  `).join("");

  list.querySelectorAll(".sub-done-chk").forEach(chk => {
    chk.addEventListener("change", () => {
      const s = pendingModalSubtasks[Number(chk.dataset.subidx)];
      if (s) {
        s.status = chk.checked ? "done" : "not_started";
        renderModalSubtasks();
      }
    });
  });
  list.querySelectorAll("[data-subdel]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const idx = Number(btn.dataset.subdel);
      const removed = pendingModalSubtasks.splice(idx, 1)[0];
      if (removed && removed.id && tasks.some(x => x.id === removed.id)) {
        await deleteTaskById(removed.id);
      }
      renderModalSubtasks();
    });
  });
}

function closeTaskModal() {
  const modal = document.getElementById("taskModal");
  modal.classList.add("hidden");
  modal.classList.remove("flex");
}
