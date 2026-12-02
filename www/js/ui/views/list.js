// FlowList — List view.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 15. LIST VIEW
// =========================================================================
function renderListView(main) {
  const filtered = [...getFilteredTasks()].sort((a, b) => (a.order || 0) - (b.order || 0));

  main.innerHTML = `
    <div id="listViewSurface" class="app-surface rounded-2xl flex-1 overflow-hidden flex flex-col min-h-[460px]">
      <div class="overflow-x-auto flex-1">
        <table class="w-full text-left border-collapse text-xs">
          <thead>
            <tr class="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
              <th class="py-3 px-4">Task</th>
              <th class="py-3 px-3">Status</th>
              <th class="py-3 px-3">Priority</th>
              <th class="py-3 px-3">Schedule</th>
              <th class="py-3 px-3">Repeat</th>
              <th class="py-3 px-3 text-right">Alerts</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--border-subtle)]">
            ${filtered.map(t => {
              const recTxt = getRecurrenceSummary(t);
              return `
                <tr class="list-row hover:bg-[var(--bg-hover)]/60 cursor-pointer transition" data-id="${t.id}" data-hover-task="${t.id}">
                  <td class="py-2.5 px-4 font-semibold">
                    <div class="flex items-center gap-2">
                      <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${getTaskColor(t)}"></span>
                      <span>${esc(t.title)}</span>
                    </div>
                  </td>
                  <td class="py-2.5 px-3">${esc(getStatusLabel(t.status))}</td>
                  <td class="py-2.5 px-3 capitalize">${esc(t.priority || "medium")}</td>
                  <td class="py-2.5 px-3 font-mono text-[11px] text-[var(--text-muted)]">
                    ${t.startDate ? esc(t.startDate) : "—"} ${t.startTime ? esc(t.startTime) : ""}
                  </td>
                  <td class="py-2.5 px-3 text-[11px] text-[var(--text-muted)]">${esc(recTxt || "—")}</td>
                  <td class="py-2.5 px-3 text-right">
                    <button type="button" class="list-mute-btn px-2 py-1 rounded-md app-elevated text-[11px]" data-muteid="${t.id}">
                      ${t.notifyMuted ? "🔕 Muted" : "🔔 On"}
                    </button>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
        ${!filtered.length ? `<div class="text-xs text-[var(--text-muted)] py-14 text-center">Double-click anywhere in this list to create a task.</div>` : ""}
      </div>
    </div>
  `;

  main.querySelectorAll(".list-row").forEach(row => {
    row.addEventListener("click", e => {
      if (e.target.closest(".list-mute-btn")) return;
      const t = tasks.find(x => x.id === row.dataset.id);
      if (t) openTaskModal(t);
    });
  });

  main.querySelectorAll(".list-mute-btn").forEach(btn => {
    btn.addEventListener("click", async e => {
      e.stopPropagation();
      const t = tasks.find(x => x.id === btn.dataset.muteid);
      if (t) {
        t.notifyMuted = !t.notifyMuted;
        await saveTask(t);
        renderAll();
      }
    });
  });

  document.getElementById("listViewSurface")?.addEventListener("dblclick", e => {
    if (e.target.closest(".list-row")) return;
    openTaskModal(null, {});
  });

  bindHoverEvents(main);
}
