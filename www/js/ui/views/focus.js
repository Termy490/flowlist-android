// FlowList — Focus view.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 11. FOCUS VIEW
// =========================================================================
function renderFocusView(main) {
  const todayISO = toISODate(new Date());
  const filtered = getFilteredTasks();
  const todayOccs = expandOccurrencesInRange(filtered, todayISO, todayISO);
  const todayIds = new Set(todayOccs.map(o => o.task.id));

  const focusTasks = filtered.filter(t => t.status !== "done" && (t.focusPinned || t.priority === "high" || todayIds.has(t.id)));
  const laterTasks = filtered.filter(t => t.status !== "done" && !focusTasks.includes(t));

  main.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 flex-1">
      <section class="focus-zone app-surface rounded-2xl p-4 flex flex-col min-h-[340px]" data-focus="1">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-sm font-bold">⭐ Today & High Focus (${focusTasks.length})</h2>
          <span class="text-[11px] text-[var(--text-muted)]">${todayISO}</span>
        </div>
        <div class="space-y-2 flex-1">
          ${focusTasks.length ? focusTasks.map(t => renderCardHTML(t)).join("") : `<div class="text-xs text-[var(--text-muted)] py-10 text-center">Double-click anywhere here to add a focus task.</div>`}
        </div>
      </section>

      <section class="focus-zone app-surface rounded-2xl p-4 flex flex-col min-h-[340px]" data-focus="0">
        <div class="flex items-center justify-between mb-3">
          <h2 class="text-sm font-bold">Next Up (${laterTasks.length})</h2>
        </div>
        <div class="space-y-2 flex-1">
          ${laterTasks.length ? laterTasks.map(t => renderCardHTML(t)).join("") : `<div class="text-xs text-[var(--text-muted)] py-10 text-center">Double-click anywhere here to add an upcoming task.</div>`}
        </div>
      </section>
    </div>
  `;

  main.querySelectorAll(".focus-zone").forEach(zone => {
    zone.addEventListener("dblclick", e => {
      if (e.target.closest(".task-card")) return;
      const pinned = zone.dataset.focus === "1";
      openTaskModal(null, {
        focusPinned: pinned,
        priority: pinned ? "high" : "medium",
        startDate: pinned ? todayISO : ""
      });
    });
  });

  bindCardInteractions(main);
  bindHoverEvents(main);
}
