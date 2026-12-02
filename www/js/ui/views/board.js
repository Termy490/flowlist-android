// FlowList — Board view.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 10. BOARD VIEW
// =========================================================================
function renderBoardView(main) {
  const filtered = getFilteredTasks();
  main.innerHTML = `
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 flex-1 min-h-[70vh]">
      ${STATUS_LIST.map(st => {
        const colTasks = filtered.filter(t => t.status === st.id);
        const color = getStatusColor(st.id);
        return `
          <div class="board-col app-surface rounded-2xl p-3 flex flex-col min-h-[260px]" data-status="${st.id}">
            <div class="flex items-center justify-between mb-3 px-1">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full" style="background:${color}"></span>
                <h3 class="text-xs font-bold">${esc(st.label)}</h3>
                <span class="text-[11px] text-[var(--text-muted)]">${colTasks.length}</span>
              </div>
              <button type="button" class="board-quick-add text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] px-1.5 py-0.5 rounded" data-status="${st.id}" title="Add task">＋</button>
            </div>
            <div class="board-col-drop flex-1 space-y-2" data-status="${st.id}">
              ${colTasks.map(t => renderCardHTML(t)).join("")}
            </div>
          </div>
        `;
      }).join("")}
    </div>
  `;

  main.querySelectorAll(".board-quick-add").forEach(btn => {
    btn.addEventListener("click", () => openTaskModal(null, { status: btn.dataset.status }));
  });

  main.querySelectorAll(".board-col").forEach(col => {
    col.addEventListener("dblclick", e => {
      if (e.target.closest(".task-card")) return;
      openTaskModal(null, { status: col.dataset.status });
    });

    col.addEventListener("dragover", e => {
      e.preventDefault();
      col.classList.add("ring-1", "ring-blue-500");
    });
    col.addEventListener("dragleave", () => col.classList.remove("ring-1", "ring-blue-500"));
    col.addEventListener("drop", async e => {
      e.preventDefault();
      col.classList.remove("ring-1", "ring-blue-500");
      const id = e.dataTransfer.getData("text/plain");
      const t = tasks.find(x => x.id === id);
      if (t) {
        t.status = col.dataset.status;
        await saveTask(t);
        renderAll();
      }
    });
  });

  bindCardInteractions(main);
  bindHoverEvents(main);
}

function renderCardHTML(t) {
  const parent = t.parentId ? tasks.find(p => p.id === t.parentId) : null;
  const noteText = stripHtmlToText(t.notesHtml);
  const color = getTaskColor(t);
  return `
    <div class="task-card app-elevated rounded-xl p-3 cursor-pointer hover:bg-[var(--bg-hover)] transition group" draggable="true" data-id="${t.id}" data-hover-task="${t.id}">
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-1.5 min-w-0">
          <span class="w-2 h-2 rounded-full shrink-0" style="background:${color}"></span>
          <span class="text-xs font-semibold truncate">${esc(t.title)}</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${t.notifyMuted ? `<span class="text-[10px]" title="Notifications muted">🔕</span>` : ""}
          ${t.focusPinned ? `<span class="text-[10px]">⭐</span>` : ""}
        </div>
      </div>
      ${parent ? `<div class="text-[11px] text-[var(--text-muted)] truncate mt-0.5">↳ ${esc(parent.title)}</div>` : ""}
      ${noteText ? `<p class="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-1.5">${esc(noteText)}</p>` : ""}
      <div class="flex items-center justify-between gap-2 mt-2 text-[10px] text-[var(--text-muted)]">
        <span class="capitalize">${esc(t.priority || "medium")}</span>
        <span class="font-mono">${t.startDate ? esc(t.startDate.slice(5)) : ""}${t.startTime ? " " + esc(t.startTime) : ""}</span>
      </div>
    </div>
  `;
}

function bindCardInteractions(container) {
  container.querySelectorAll(".task-card").forEach(card => {
    card.addEventListener("dragstart", e => {
      document.body.dataset.dragging = "1";
      hideTaskHoverPopup();
      e.dataTransfer.setData("text/plain", card.dataset.id);
    });
    card.addEventListener("dragend", () => {
      delete document.body.dataset.dragging;
    });
    card.addEventListener("click", () => {
      const t = tasks.find(x => x.id === card.dataset.id);
      if (t) openTaskModal(t);
    });
  });
}
