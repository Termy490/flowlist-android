// FlowList — Gantt view.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 14. GANTT VIEW
// =========================================================================
function renderGanttView(main) {
  const startISO = addDaysISO(toISODate(currentWeekMonday), -3);
  const totalDays = 21;
  const days = Array.from({ length: totalDays }, (_, i) => {
    const iso = addDaysISO(startISO, i);
    const d = parseISODate(iso);
    return { iso, label: `${d.getDate()}`, dow: ["S", "M", "T", "W", "T", "F", "S"][d.getDay()], isToday: iso === toISODate(new Date()) };
  });

  const scheduled = getFilteredTasks().filter(t => !!t.startDate);

  main.innerHTML = `
    <div class="app-surface rounded-2xl flex-1 flex flex-col overflow-hidden min-h-[480px]">
      <div class="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
        <div class="flex items-center gap-2">
          <button id="ganttPrevBtn" type="button" class="w-7 h-7 rounded-lg app-elevated text-xs">◀</button>
          <button id="ganttTodayBtn" type="button" class="px-2.5 py-1 rounded-lg app-elevated text-xs font-medium">Today</button>
          <button id="ganttNextBtn" type="button" class="w-7 h-7 rounded-lg app-elevated text-xs">▶</button>
          <span class="text-xs font-bold ml-2">21-Day Gantt Timeline (${startISO} → ${days[days.length - 1].iso})</span>
        </div>
      </div>

      <div class="overflow-x-auto flex-1">
        <div class="min-w-[900px]">
          <div class="grid grid-cols-[220px_1fr] border-b border-[var(--border-subtle)] text-[11px] font-medium">
            <div class="p-2.5 border-r border-[var(--border-subtle)]">Task</div>
            <div class="grid" style="grid-template-columns: repeat(${totalDays}, minmax(0, 1fr));">
              ${days.map(d => `
                <div class="py-1.5 text-center border-r border-[var(--border-subtle)]/50 ${d.isToday ? "bg-blue-500/15 text-blue-400 font-bold" : "text-[var(--text-muted)]"}">
                  <div class="text-[9px]">${d.dow}</div>
                  <div>${d.label}</div>
                </div>
              `).join("")}
            </div>
          </div>

          <div id="ganttRowsWrap" class="divide-y divide-[var(--border-subtle)]">
            ${scheduled.map(t => {
              const sIdx = Math.max(0, diffDaysISO(startISO, t.startDate));
              const eIdx = Math.min(totalDays - 1, diffDaysISO(startISO, t.endDate || t.startDate));
              const visible = (t.endDate || t.startDate) >= startISO && t.startDate <= days[totalDays - 1].iso;
              const leftPct = (sIdx / totalDays) * 100;
              const widthPct = ((Math.max(sIdx, eIdx) - sIdx + 1) / totalDays) * 100;
              return `
                <div class="grid grid-cols-[220px_1fr] items-center min-h-[40px] hover:bg-[var(--bg-hover)]/30">
                  <div class="px-3 py-2 text-xs font-medium truncate border-r border-[var(--border-subtle)] cursor-pointer" data-open="${t.id}" data-hover-task="${t.id}">${esc(t.title)}</div>
                  <div class="gantt-row-track relative h-9 grid" style="grid-template-columns: repeat(${totalDays}, minmax(0, 1fr));">
                    ${days.map(d => `<div class="gantt-day-slot border-r border-[var(--border-subtle)]/30 h-full" data-date="${d.iso}"></div>`).join("")}
                    ${visible ? `
                      <div class="absolute top-1.5 h-6 rounded-md px-2 text-[11px] font-semibold text-white flex items-center truncate cursor-pointer shadow-xs"
                           data-open="${t.id}"
                           data-hover-task="${t.id}"
                           style="left:calc(${leftPct}% + 2px); width:calc(${widthPct}% - 4px); background:${getTaskColor(t)};">
                        ${esc(t.title)}
                      </div>
                    ` : ""}
                  </div>
                </div>
              `;
            }).join("")}

            <div class="grid grid-cols-[220px_1fr] items-center min-h-[54px]">
              <div class="px-3 py-2 text-[11px] text-[var(--text-muted)] border-r border-[var(--border-subtle)]">Double-click timeline to add</div>
              <div class="relative h-12 grid" style="grid-template-columns: repeat(${totalDays}, minmax(0, 1fr));">
                ${days.map(d => `<div class="gantt-day-slot border-r border-[var(--border-subtle)]/30 h-full cursor-cell hover:bg-blue-500/10" data-date="${d.iso}"></div>`).join("")}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("ganttPrevBtn")?.addEventListener("click", () => {
    currentWeekMonday.setDate(currentWeekMonday.getDate() - 7);
    renderAll();
  });
  document.getElementById("ganttNextBtn")?.addEventListener("click", () => {
    currentWeekMonday.setDate(currentWeekMonday.getDate() + 7);
    renderAll();
  });
  document.getElementById("ganttTodayBtn")?.addEventListener("click", () => {
    currentWeekMonday = getMondayOf(new Date());
    renderAll();
  });

  main.querySelectorAll("[data-open]").forEach(el => {
    el.addEventListener("click", () => {
      const t = tasks.find(x => x.id === el.dataset.open);
      if (t) openTaskModal(t);
    });
  });

  main.querySelectorAll(".gantt-day-slot").forEach(slot => {
    slot.addEventListener("dblclick", () => {
      openTaskModal(null, { startDate: slot.dataset.date, endDate: slot.dataset.date });
    });
  });

  bindHoverEvents(main);
}
