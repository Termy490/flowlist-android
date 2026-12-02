// FlowList — Filtering, hover popup, header pills and the view router.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 8. FILTERING & HOVER FULL-TEXT POPUP
// =========================================================================
function getFilteredTasks() {
  return tasks.filter(t => {
    if (activeStatusFilter !== "all" && t.status !== activeStatusFilter) return false;
    if (activePriorityFilter !== "all" && t.priority !== activePriorityFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const titleMatch = (t.title || "").toLowerCase().includes(q);
      const noteMatch = stripHtmlToText(t.notesHtml).toLowerCase().includes(q);
      if (!titleMatch && !noteMatch) return false;
    }
    return true;
  });
}

function showTaskHoverPopup(task, clientX, clientY) {
  const popup = document.getElementById("taskHoverPopup");
  if (!popup || !task) return;

  const parent = task.parentId ? tasks.find(p => p.id === task.parentId) : null;
  const children = tasks.filter(c => c.parentId === task.id);
  const noteText = stripHtmlToText(task.notesHtml);
  const recText = getRecurrenceSummary(task);

  let scheduleParts = [];
  if (task.startDate) {
    scheduleParts.push(
      task.endDate && task.endDate !== task.startDate
        ? `${task.startDate} → ${task.endDate}`
        : task.startDate
    );
  }
  if (task.startTime) {
    scheduleParts.push(task.endTime ? `${task.startTime}–${task.endTime}` : task.startTime);
  }

  popup.innerHTML = `
    <div class="text-xs font-bold leading-snug break-words">${esc(task.title)}</div>
    ${parent ? `<div class="text-[11px] text-[var(--text-muted)] mt-0.5">↳ ${esc(parent.title)}</div>` : ""}
    <div class="flex items-center gap-1.5 flex-wrap mt-1.5">
      <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold text-white" style="background:${getTaskColor(task)}">${esc(getStatusLabel(task.status))}</span>
      <span class="px-2 py-0.5 rounded-full text-[10px] app-elevated capitalize">${esc(task.priority || "medium")}</span>
      ${task.notifyMuted ? `<span class="text-[10px] text-[var(--text-muted)]">🔕 Muted</span>` : ""}
    </div>
    ${scheduleParts.length ? `<div class="text-[11px] text-[var(--text-muted)] mt-1.5 font-mono">${esc(scheduleParts.join(" · "))}</div>` : ""}
    ${recText ? `<div class="text-[11px] text-blue-400 mt-0.5">↻ ${esc(recText)}</div>` : ""}
    ${noteText ? `<div class="text-[11px] text-[var(--text-main)]/90 mt-2 whitespace-pre-wrap break-words border-t border-[var(--border-subtle)] pt-1.5">${esc(noteText)}</div>` : ""}
    ${children.length ? `
      <div class="mt-2 border-t border-[var(--border-subtle)] pt-1.5 space-y-0.5">
        ${children.map(c => `<div class="text-[11px] text-[var(--text-muted)] flex items-center gap-1"><span>${c.status === "done" ? "✓" : "•"}</span><span>${esc(c.title)}</span></div>`).join("")}
      </div>
    ` : ""}
  `;

  positionHoverPopup(clientX, clientY);
  popup.classList.add("visible");
}

function positionHoverPopup(clientX, clientY) {
  const popup = document.getElementById("taskHoverPopup");
  if (!popup) return;
  const pad = 14;
  const rect = popup.getBoundingClientRect();
  let x = clientX + 14;
  let y = clientY + 14;
  if (x + rect.width > window.innerWidth - pad) {
    x = Math.max(pad, clientX - rect.width - 14);
  }
  if (y + rect.height > window.innerHeight - pad) {
    y = Math.max(pad, clientY - rect.height - 14);
  }
  popup.style.left = `${x}px`;
  popup.style.top = `${y}px`;
}

function hideTaskHoverPopup() {
  const popup = document.getElementById("taskHoverPopup");
  if (popup) popup.classList.remove("visible");
}

function bindHoverEvents(container) {
  container.querySelectorAll("[data-hover-task]").forEach(el => {
    el.addEventListener("mouseenter", e => {
      if (document.body.dataset.dragging === "1") return;
      const t = tasks.find(x => x.id === el.dataset.hoverTask);
      if (t) showTaskHoverPopup(t, e.clientX, e.clientY);
    });
    el.addEventListener("mousemove", e => {
      if (document.body.dataset.dragging === "1") {
        hideTaskHoverPopup();
        return;
      }
      positionHoverPopup(e.clientX, e.clientY);
    });
    el.addEventListener("mouseleave", hideTaskHoverPopup);
  });
}

// =========================================================================
// 9. RENDER TOP CONTROLS & ACTIVE VIEW ROUTER
// =========================================================================
function applyPrefsUI() {
  const html = document.documentElement;
  if (prefs.theme === "light") {
    html.classList.add("light");
    html.classList.remove("dark");
  } else {
    html.classList.add("dark");
    html.classList.remove("light");
  }
  const ghInp = document.getElementById("githubRepoInput");
  if (ghInp && prefs.githubRepo && !ghInp.value) {
    ghInp.value = prefs.githubRepo;
  }
  if (isNativeAndroidApp()) {
    document.getElementById("nativeShellBadge")?.classList.remove("hidden");
  }
  updateAlertsHeaderState();
}

function isCurrentlySilenced() {
  if (prefs.globalMute) return true;
  if (prefs.muteUntil && Date.now() < prefs.muteUntil) return true;
  return false;
}

function updateAlertsHeaderState() {
  const icon = document.getElementById("alertsBellIcon");
  const lbl = document.getElementById("alertsBtnLabel");
  if (!icon || !lbl) return;
  if (isCurrentlySilenced()) {
    icon.textContent = "🔕";
    lbl.textContent = "Silenced";
  } else {
    icon.textContent = "🔔";
    lbl.textContent = "Alerts";
  }
}

function renderHeaderPills() {
  document.querySelectorAll(".view-tab").forEach(btn => {
    const isActive = btn.dataset.view === prefs.activeView;
    btn.className = "view-tab px-3 py-1.5 rounded-full text-xs font-medium transition " +
      (isActive ? "bg-blue-600 text-white shadow-xs" : "text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-hover)]");
  });

  const pillsWrap = document.getElementById("statusPills");
  const allBtnActive = activeStatusFilter === "all";
  let html = `
    <button data-status="all" class="status-pill px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
      allBtnActive ? "border-blue-500 bg-blue-500/15 text-blue-400" : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
    }">All ${tasks.length}</button>
  `;

  for (const st of STATUS_LIST) {
    const count = tasks.filter(t => t.status === st.id).length;
    const active = activeStatusFilter === st.id;
    const color = getStatusColor(st.id);
    html += `
      <button data-status="${st.id}" class="status-pill inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border transition ${
        active ? "border-blue-500 bg-blue-500/15 text-[var(--text-main)]" : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]"
      }">
        <span class="w-2 h-2 rounded-full" style="background:${color}"></span>
        <span>${esc(st.label)}</span>
        <span class="opacity-65">${count}</span>
      </button>
    `;
  }
  pillsWrap.innerHTML = html;

  pillsWrap.querySelectorAll(".status-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      activeStatusFilter = btn.dataset.status;
      renderAll();
    });
  });
}

function renderAll() {
  hideTaskHoverPopup();
  renderHeaderPills();
  const main = document.getElementById("mainContainer");
  const view = prefs.activeView || "week";

  if (view === "board") renderBoardView(main);
  else if (view === "focus") renderFocusView(main);
  else if (view === "week") renderWeekView(main);
  else if (view === "month") renderMonthView(main);
  else if (view === "gantt") renderGanttView(main);
  else if (view === "list") renderListView(main);
}
