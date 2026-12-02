// FlowList — Month view.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 13. MONTH VIEW
// =========================================================================
function renderMonthView(main) {
  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const gridStartMonday = getMondayOf(firstOfMonth);
  const gridStartISO = toISODate(gridStartMonday);
  const gridEndISO = addDaysISO(gridStartISO, 41);
  const todayISO = toISODate(new Date());

  const filtered = getFilteredTasks();
  const occs = expandOccurrencesInRange(filtered, gridStartISO, gridEndISO);
  const monthLabel = currentMonthDate.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  const weeks = [];
  for (let w = 0; w < 6; w++) {
    const wStart = addDaysISO(gridStartISO, w * 7);
    const wEnd = addDaysISO(wStart, 6);
    const days = [];
    for (let d = 0; d < 7; d++) {
      const iso = addDaysISO(wStart, d);
      const dt = parseISODate(iso);
      days.push({
        iso,
        dayNum: dt.getDate(),
        inMonth: dt.getMonth() === month,
        isToday: iso === todayISO,
        isSelected: iso === selectedMonthDayISO
      });
    }
    const weekOccs = occs.filter(o => o.occEndISO >= wStart && o.occStartISO <= wEnd);
    weeks.push({ wStart, wEnd, days, weekOccs });
  }

  const selectedDayOccs = expandOccurrencesInRange(filtered, selectedMonthDayISO, selectedMonthDayISO);

  main.innerHTML = `
    <div class="flex flex-col xl:flex-row gap-4 flex-1">
      <div class="app-surface rounded-2xl flex-1 flex flex-col overflow-hidden">
        <div class="flex items-center justify-between px-4 py-3 border-b border-[var(--border-subtle)]">
          <div class="flex items-center gap-2">
            <button id="monthPrevBtn" type="button" class="w-7 h-7 rounded-lg app-elevated text-xs">◀</button>
            <button id="monthTodayBtn" type="button" class="px-2.5 py-1 rounded-lg app-elevated text-xs font-medium">Today</button>
            <button id="monthNextBtn" type="button" class="w-7 h-7 rounded-lg app-elevated text-xs">▶</button>
            <h2 class="text-sm font-bold ml-1">${esc(monthLabel)}</h2>
          </div>
        </div>

        <div class="grid grid-cols-7 border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] text-center py-1.5">
          <div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div><div>Sun</div>
        </div>

        <div class="flex-1 flex flex-col divide-y divide-[var(--border-subtle)]">
          ${weeks.map(wk => {
            const lanes = [];
            wk.weekOccs.forEach(o => {
              const sCol = Math.max(0, diffDaysISO(wk.wStart, o.occStartISO));
              const eCol = Math.min(6, diffDaysISO(wk.wStart, o.occEndISO));
              let placed = false;
              for (const ln of lanes) {
                if (!ln.some(x => !(eCol < x.sCol || sCol > x.eCol))) {
                  ln.push({ ...o, sCol, eCol });
                  placed = true;
                  break;
                }
              }
              if (!placed) lanes.push([{ ...o, sCol, eCol }]);
            });

            return `
              <div class="month-week-row relative min-h-[96px] flex-1" data-wstart="${wk.wStart}">
                <div class="grid grid-cols-7 h-full divide-x divide-[var(--border-subtle)]">
                  ${wk.days.map(d => `
                    <div class="month-day-cell p-1.5 cursor-pointer transition ${!d.inMonth ? "opacity-40" : ""} ${d.isSelected ? "bg-blue-500/10" : "hover:bg-[var(--bg-hover)]/40"}" data-date="${d.iso}">
                      <span class="inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold ${d.isToday ? "bg-blue-600 text-white" : ""}">${d.dayNum}</span>
                    </div>
                  `).join("")}
                </div>
                <div class="absolute inset-x-0 top-8 space-y-1 px-0.5 pointer-events-none">
                  ${lanes.slice(0, 3).map(ln => `
                    <div class="relative h-5">
                      ${ln.map(item => {
                        const leftPct = (item.sCol / 7) * 100;
                        const widthPct = ((item.eCol - item.sCol + 1) / 7) * 100;
                        return `
                          <div class="month-bar pointer-events-auto absolute top-0 h-4 rounded px-1.5 text-[10px] font-semibold text-white truncate cursor-grab flex items-center justify-between"
                               data-taskid="${item.task.id}"
                               data-occstart="${item.occStartISO}"
                               data-hover-task="${item.task.id}"
                               style="left:calc(${leftPct}% + 2px); width:calc(${widthPct}% - 4px); background:${getTaskColor(item.task)};">
                            <span class="truncate">${item.task.startTime ? esc(item.task.startTime) + " " : ""}${esc(item.task.title)}</span>
                          </div>
                        `;
                      }).join("")}
                    </div>
                  `).join("")}
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>

      <aside class="app-surface rounded-2xl p-4 w-full xl:w-72 shrink-0 flex flex-col">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-xs font-bold">Agenda · ${selectedMonthDayISO}</h3>
          <button id="monthAddSelectedBtn" type="button" class="text-xs text-blue-400 font-semibold">+ Add</button>
        </div>
        <div class="space-y-2 flex-1 overflow-y-auto">
          ${selectedDayOccs.length ? selectedDayOccs.map(o => renderCardHTML(o.task)).join("") : `<div class="text-xs text-[var(--text-muted)] py-8 text-center">No tasks on this day. Double-click any date cell to create one.</div>`}
        </div>
      </aside>
    </div>
  `;

  document.getElementById("monthPrevBtn")?.addEventListener("click", () => {
    currentMonthDate = new Date(year, month - 1, 1);
    renderAll();
  });
  document.getElementById("monthNextBtn")?.addEventListener("click", () => {
    currentMonthDate = new Date(year, month + 1, 1);
    renderAll();
  });
  document.getElementById("monthTodayBtn")?.addEventListener("click", () => {
    const now = new Date();
    currentMonthDate = new Date(now.getFullYear(), now.getMonth(), 1);
    selectedMonthDayISO = toISODate(now);
    renderAll();
  });
  document.getElementById("monthAddSelectedBtn")?.addEventListener("click", () => {
    openTaskModal(null, { startDate: selectedMonthDayISO, endDate: selectedMonthDayISO });
  });

  main.querySelectorAll(".month-day-cell").forEach(cell => {
    cell.addEventListener("click", () => {
      selectedMonthDayISO = cell.dataset.date;
      renderAll();
    });
    cell.addEventListener("dblclick", () => {
      openTaskModal(null, { startDate: cell.dataset.date, endDate: cell.dataset.date });
    });
  });

  main.querySelectorAll(".month-bar").forEach(bar => {
    bar.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const task = tasks.find(t => t.id === bar.dataset.taskid);
      if (!task) return;

      const row = bar.closest(".month-week-row");
      const rowRect = row.getBoundingClientRect();
      const clickedCol = Math.min(6, Math.max(0, Math.floor(((e.clientX - rowRect.left) / rowRect.width) * 7)));
      const clickedISO = addDaysISO(row.dataset.wstart, clickedCol);
      const occStartISO = bar.dataset.occstart || task.startDate;
      const grabDayOffset = diffDaysISO(occStartISO, clickedISO);
      const spanDays = Math.max(0, diffDaysISO(task.startDate, task.endDate || task.startDate));

      let moved = false;
      const sx = e.clientX;
      const sy = e.clientY;

      const onMove = ev => {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 4) {
          moved = true;
          document.body.dataset.dragging = "1";
          hideTaskHoverPopup();
        }
      };

      const onUp = async ev => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        delete document.body.dataset.dragging;
        if (!moved) {
          openTaskModal(task);
          return;
        }
        const targetCell = document.elementsFromPoint(ev.clientX, ev.clientY).find(el => el.classList?.contains("month-day-cell"));
        if (targetCell && targetCell.dataset.date) {
          const newOccStart = addDaysISO(targetCell.dataset.date, -grabDayOffset);
          const delta = diffDaysISO(occStartISO, newOccStart);
          task.startDate = addDaysISO(task.startDate, delta);
          task.endDate = addDaysISO(task.startDate, spanDays);
          await saveTask(task);
          renderAll();
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  });

  bindCardInteractions(main);
  bindHoverEvents(main);
}
