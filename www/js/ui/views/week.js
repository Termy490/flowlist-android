// FlowList — Week view.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 12. WEEK VIEW
// =========================================================================
function computeWeekOverlapZIndices(timedItems) {
  const baseRank = item => {
    let score = item.isRecurring ? 0 : 1000;
    score += Math.max(0, 500 - item.spanDays * 50);
    const dur = (timeToMins(item.task.endTime) || 60) - (timeToMins(item.task.startTime) || 0);
    score += Math.max(0, 300 - Math.round(dur / 5));
    return score;
  };

  const order = Array.isArray(prefs.weekZOrder) ? [...prefs.weekZOrder] : [];
  const sortedInitial = [...timedItems].sort((a, b) => baseRank(a) - baseRank(b));
  for (const it of sortedInitial) {
    if (!order.includes(it.occKey)) order.push(it.occKey);
  }
  prefs.weekZOrder = order;

  const zMap = {};
  const presentSet = new Set(timedItems.map(i => i.occKey));
  let z = 2;
  for (const key of order) {
    if (presentSet.has(key)) {
      zMap[key] = z++;
    }
  }
  return zMap;
}

function rectsOverlap(a, b) {
  return a.startCol <= b.endCol && b.startCol <= a.endCol && a.topPx < b.bottomPx && b.topPx < a.bottomPx;
}

function cycleOverlappingWeekTasks(clickedEl, clientX, clientY, renderedRects) {
  const hitEls = document.elementsFromPoint(clientX, clientY).filter(el => el.classList && el.classList.contains("week-event-block"));
  if (hitEls.length < 2) return false;

  const hitKeysTopDown = hitEls.map(el => el.dataset.occkey).filter(Boolean);
  if (hitKeysTopDown.length < 2) return false;

  const topKey = hitKeysTopDown[0];
  const otherHitKeys = hitKeysTopDown.slice(1);

  const keys = renderedRects.map(r => r.occKey);
  const currentRank = new Map();
  prefs.weekZOrder.forEach((k, idx) => currentRank.set(k, idx));
  keys.forEach((k, idx) => {
    if (!currentRank.has(k)) currentRank.set(k, 10000 + idx);
  });

  const adj = new Map(keys.map(k => [k, new Set()]));
  const indeg = new Map(keys.map(k => [k, 0]));
  const addEdge = (below, above) => {
    if (below === above) return;
    if (!adj.get(below).has(above)) {
      adj.get(below).add(above);
      indeg.set(above, (indeg.get(above) || 0) + 1);
    }
  };

  for (const k of otherHitKeys) {
    addEdge(topKey, k);
  }
  for (let i = otherHitKeys.length - 1; i > 0; i--) {
    addEdge(otherHitKeys[i], otherHitKeys[i - 1]);
  }

  const canReach = (src, dst) => {
    const visited = new Set([src]);
    const q = [src];
    while (q.length) {
      const cur = q.shift();
      if (cur === dst) return true;
      for (const nxt of adj.get(cur) || []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          q.push(nxt);
        }
      }
    }
    return false;
  };

  for (let i = 0; i < renderedRects.length; i++) {
    for (let j = i + 1; j < renderedRects.length; j++) {
      const A = renderedRects[i];
      const B = renderedRects[j];
      if (!rectsOverlap(A, B)) continue;
      const rankA = currentRank.get(A.occKey) ?? 0;
      const rankB = currentRank.get(B.occKey) ?? 0;
      const [low, high] = rankA <= rankB ? [A.occKey, B.occKey] : [B.occKey, A.occKey];
      if (!canReach(high, low)) {
        addEdge(low, high);
      }
    }
  }

  const ready = keys.filter(k => (indeg.get(k) || 0) === 0);
  ready.sort((a, b) => (currentRank.get(a) ?? 0) - (currentRank.get(b) ?? 0));

  const result = [];
  while (ready.length) {
    const cur = ready.shift();
    result.push(cur);
    for (const nxt of adj.get(cur) || []) {
      indeg.set(nxt, indeg.get(nxt) - 1);
      if (indeg.get(nxt) === 0) {
        ready.push(nxt);
        ready.sort((a, b) => (currentRank.get(a) ?? 0) - (currentRank.get(b) ?? 0));
      }
    }
  }

  if (result.length === keys.length) {
    const visibleSet = new Set(keys);
    const preservedHidden = (prefs.weekZOrder || []).filter(k => !visibleSet.has(k));
    prefs.weekZOrder = [...preservedHidden, ...result];
    saveLocalCache();
    return true;
  }
  return false;
}

function renderWeekView(main) {
  const prevScroll = document.getElementById("weekGridScroll")?.scrollTop ?? null;
  const monISO = toISODate(currentWeekMonday);
  const sunISO = addDaysISO(monISO, 6);
  const todayISO = toISODate(new Date());

  const weekDays = [];
  const dayNames = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  for (let i = 0; i < 7; i++) {
    const iso = addDaysISO(monISO, i);
    const d = parseISODate(iso);
    weekDays.push({ iso, name: dayNames[i], dayNum: d.getDate(), isToday: iso === todayISO });
  }

  const filtered = getFilteredTasks();
  const occurrences = expandOccurrencesInRange(filtered, monISO, sunISO);
  const spanOccs = occurrences.filter(o => !o.task.startTime);
  const timedOccs = occurrences.filter(o => !!o.task.startTime);
  const unscheduled = filtered.filter(t => !t.startDate);

  const lanes = [];
  spanOccs.forEach(occ => {
    const sCol = Math.max(0, diffDaysISO(monISO, occ.occStartISO));
    const eCol = Math.min(6, diffDaysISO(monISO, occ.occEndISO));
    let placed = false;
    for (const lane of lanes) {
      if (!lane.some(item => !(eCol < item.sCol || sCol > item.eCol))) {
        lane.push({ ...occ, sCol, eCol });
        placed = true;
        break;
      }
    }
    if (!placed) lanes.push([{ ...occ, sCol, eCol }]);
  });

  const totalHours = END_HOUR - START_HOUR;
  const gridHeight = totalHours * HOUR_HEIGHT;
  const zMap = computeWeekOverlapZIndices(timedOccs);

  const renderedRects = timedOccs.map(occ => {
    const sCol = Math.max(0, diffDaysISO(monISO, occ.occStartISO));
    const eCol = Math.min(6, diffDaysISO(monISO, occ.occEndISO));
    const sMins = timeToMins(occ.task.startTime) ?? 9 * 60;
    const eMins = timeToMins(occ.task.endTime) ?? (sMins + 60);
    const durMins = Math.max(15, eMins - sMins);
    const topPx = Math.max(0, ((sMins - START_HOUR * 60) / 60) * HOUR_HEIGHT);
    const heightPx = Math.max(22, (durMins / 60) * HOUR_HEIGHT);
    return {
      ...occ,
      startCol: sCol,
      endCol: eCol,
      sMins,
      eMins,
      topPx,
      heightPx,
      bottomPx: topPx + heightPx
    };
  });

  const monthTitle = currentWeekMonday.toLocaleDateString(undefined, { month: "long", year: "numeric" });

  main.innerHTML = `
    <div class="flex flex-col lg:flex-row gap-3 flex-1 min-h-0">
      <div class="app-surface rounded-2xl flex-1 flex flex-col overflow-hidden min-h-[540px]">
        <div class="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border-subtle)] flex-wrap gap-2">
          <div class="flex items-center gap-2">
            <button id="weekPrevBtn" type="button" class="w-7 h-7 rounded-lg app-elevated hover:bg-[var(--bg-hover)] text-xs">◀</button>
            <button id="weekTodayBtn" type="button" class="px-2.5 py-1 rounded-lg app-elevated hover:bg-[var(--bg-hover)] text-xs font-medium">Today</button>
            <button id="weekNextBtn" type="button" class="w-7 h-7 rounded-lg app-elevated hover:bg-[var(--bg-hover)] text-xs">▶</button>
            <span class="text-sm font-bold ml-1">${esc(monthTitle)}</span>
          </div>
          <div class="text-[11px] text-[var(--text-muted)]">Shift + Click overlap to cycle · Shift + Drag for 1m precision</div>
        </div>

        <div class="overflow-x-auto flex-1 flex flex-col min-h-0">
          <div class="min-w-[680px] flex-1 flex flex-col min-h-0">
            <div class="grid grid-cols-[56px_repeat(7,1fr)] border-b border-[var(--border-subtle)] bg-[var(--bg-panel)]">
              <div class="p-2 text-[10px] text-[var(--text-muted)] text-right pr-2">GMT</div>
              ${weekDays.map(d => `
                <div class="py-2 px-2 text-center border-l border-[var(--border-subtle)] ${d.isToday ? "bg-blue-500/10" : ""}">
                  <div class="text-[11px] text-[var(--text-muted)]">${d.name}</div>
                  <div class="text-sm font-bold ${d.isToday ? "text-blue-400" : ""}">${d.dayNum}</div>
                </div>
              `).join("")}
            </div>

            <div id="weekSpanBand" class="relative grid grid-cols-[56px_1fr] border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 overflow-y-auto" style="height:${prefs.weekSpanHeight || 84}px">
              <div class="text-[10px] text-[var(--text-muted)] flex items-start justify-end pr-2 pt-2 select-none">Span</div>
              <div id="weekSpanTrack" class="relative grid grid-cols-7 min-h-full py-1">
                ${weekDays.map((d, idx) => `<div class="week-span-day-col border-l border-[var(--border-subtle)] h-full" data-col="${idx}" data-date="${d.iso}"></div>`).join("")}
                <div class="absolute inset-x-0 top-1.5 space-y-1 pointer-events-none px-0.5">
                  ${lanes.map(lane => `
                    <div class="relative h-6">
                      ${lane.map(item => {
                        const leftPct = (item.sCol / 7) * 100;
                        const widthPct = ((item.eCol - item.sCol + 1) / 7) * 100;
                        const color = getTaskColor(item.task);
                        return `
                          <div class="week-span-pill pointer-events-auto absolute top-0 h-5 rounded-md px-2 text-[11px] font-semibold text-white flex items-center justify-between cursor-grab truncate shadow-xs"
                               data-taskid="${item.task.id}"
                               data-occstart="${item.occStartISO}"
                               data-hover-task="${item.task.id}"
                               style="left:calc(${leftPct}% + 2px); width:calc(${widthPct}% - 4px); background:${color};">
                            <span class="truncate">${esc(item.task.title)}</span>
                            ${item.task.notifyMuted ? `<span class="text-[9px] ml-1">🔕</span>` : ""}
                          </div>
                        `;
                      }).join("")}
                    </div>
                  `).join("")}
                </div>
              </div>
            </div>
            <div id="weekSpanResizer" class="h-1.5 cursor-ns-resize bg-transparent hover:bg-blue-500/40 transition border-b border-[var(--border-subtle)]" title="Drag to resize Span area"></div>

            <div id="weekGridScroll" class="flex-1 overflow-y-auto isolate relative max-h-[62vh]">
              <div class="grid grid-cols-[56px_1fr]" style="height:${gridHeight}px">
                <div class="relative select-none">
                  ${Array.from({ length: totalHours }, (_, i) => {
                    const hr = String(START_HOUR + i).padStart(2, "0") + ":00";
                    return `<div class="text-[10px] font-mono text-[var(--text-muted)] text-right pr-2 -translate-y-1.5" style="height:${HOUR_HEIGHT}px">${i === 0 ? "" : hr}</div>`;
                  }).join("")}
                </div>

                <div id="weekTimedCanvas" class="relative grid grid-cols-7" style="height:${gridHeight}px">
                  ${weekDays.map((d, colIdx) => `
                    <div class="week-day-col relative border-l border-[var(--border-subtle)] ${d.isToday ? "bg-blue-500/[0.03]" : ""}" data-col="${colIdx}" data-date="${d.iso}">
                      ${Array.from({ length: totalHours }, (_, hIdx) => `
                        <div class="week-hour-cell border-b border-[var(--border-subtle)]/60" style="height:${HOUR_HEIGHT}px" data-hour="${START_HOUR + hIdx}" data-date="${d.iso}"></div>
                      `).join("")}
                    </div>
                  `).join("")}

                  ${renderedRects.map(r => {
                    const leftPct = (r.startCol / 7) * 100;
                    const widthPct = ((r.endCol - r.startCol + 1) / 7) * 100;
                    const color = getTaskColor(r.task);
                    const parent = r.task.parentId ? tasks.find(p => p.id === r.task.parentId) : null;
                    const children = tasks.filter(c => c.parentId === r.task.id);
                    const noteTxt = stripHtmlToText(r.task.notesHtml);
                    const timeRange = `${r.task.startTime || ""}${r.task.endTime ? "–" + r.task.endTime : ""}`;
                    const zIdx = zMap[r.occKey] || 2;

                    return `
                      <div class="week-event-block"
                           data-taskid="${r.task.id}"
                           data-occkey="${r.occKey}"
                           data-occstart="${r.occStartISO}"
                           data-startcol="${r.startCol}"
                           data-endcol="${r.endCol}"
                           data-hover-task="${r.task.id}"
                           style="left:calc(${leftPct}% + 3px); width:calc(${widthPct}% - 6px); top:${r.topPx}px; height:${r.heightPx}px; background:${color}; z-index:${zIdx};">
                        <div class="week-event-top-resize-handle" data-resize="top"></div>
                        <div class="text-xs font-bold leading-tight truncate flex items-center justify-between gap-1">
                          <span class="truncate">${esc(r.task.title)}</span>
                          ${r.task.notifyMuted ? `<span class="text-[10px] shrink-0">🔕</span>` : ""}
                        </div>
                        ${parent && r.heightPx >= 44 ? `<div class="text-[10px] text-white/80 truncate mt-0.5">↳ ${esc(parent.title)}</div>` : ""}
                        ${noteTxt && r.heightPx >= 58 ? `<div class="text-[11px] text-white/90 line-clamp-2 mt-1 leading-snug">${esc(noteTxt)}</div>` : ""}
                        ${children.length && r.heightPx >= 86 ? `
                          <div class="mt-1 space-y-0.5">
                            ${children.slice(0, 2).map(c => `<div class="text-[10px] text-white/85 truncate">• ${esc(c.title)}</div>`).join("")}
                          </div>
                        ` : ""}
                        <div class="week-time-corner absolute bottom-1 right-2 text-[10px] font-mono font-semibold text-white/90 pointer-events-none">${esc(timeRange)}</div>
                        <div class="week-event-resize-handle" data-resize="bottom"></div>
                      </div>
                    `;
                  }).join("")}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <aside id="weekUnscheduledZone" class="app-surface rounded-2xl p-3 w-full lg:w-60 shrink-0 flex flex-col max-h-[68vh]">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-xs font-bold">Unscheduled (${unscheduled.length})</h3>
          <button id="addUnscheduledBtn" type="button" class="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)]">＋</button>
        </div>
        <div class="space-y-2 overflow-y-auto flex-1">
          ${unscheduled.length ? unscheduled.map(t => renderCardHTML(t)).join("") : `<div class="text-[11px] text-[var(--text-muted)] py-8 text-center">Double-click here to add an unscheduled task.</div>`}
        </div>
      </aside>
    </div>
  `;

  const scrollEl = document.getElementById("weekGridScroll");
  if (scrollEl) {
    scrollEl.scrollTop = prevScroll !== null ? prevScroll : HOUR_HEIGHT * 2;
  }

  attachWeekInteractions(main, monISO, renderedRects);
  bindCardInteractions(document.getElementById("weekUnscheduledZone"));
  bindHoverEvents(main);
}

function attachWeekInteractions(main, monISO, renderedRects) {
  document.getElementById("weekPrevBtn")?.addEventListener("click", () => {
    currentWeekMonday.setDate(currentWeekMonday.getDate() - 7);
    renderAll();
  });
  document.getElementById("weekNextBtn")?.addEventListener("click", () => {
    currentWeekMonday.setDate(currentWeekMonday.getDate() + 7);
    renderAll();
  });
  document.getElementById("weekTodayBtn")?.addEventListener("click", () => {
    currentWeekMonday = getMondayOf(new Date());
    renderAll();
  });
  document.getElementById("addUnscheduledBtn")?.addEventListener("click", () => openTaskModal(null, { startDate: "" }));

  document.getElementById("weekUnscheduledZone")?.addEventListener("dblclick", e => {
    if (e.target.closest(".task-card")) return;
    openTaskModal(null, { startDate: "" });
  });

  main.querySelectorAll(".week-span-day-col").forEach(col => {
    col.addEventListener("dblclick", () => {
      openTaskModal(null, { startDate: col.dataset.date, endDate: col.dataset.date });
    });
  });

  const canvas = document.getElementById("weekTimedCanvas");
  canvas?.addEventListener("dblclick", e => {
    if (e.target.closest(".week-event-block")) return;
    const rect = canvas.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width - 1, e.clientX - rect.left));
    const relY = Math.max(0, e.clientY - rect.top);
    const colIdx = Math.min(6, Math.floor((relX / rect.width) * 7));
    const dateISO = addDaysISO(monISO, colIdx);
    const rawMins = START_HOUR * 60 + (relY / HOUR_HEIGHT) * 60;
    const startMins = snapQuarterHour(rawMins, e.shiftKey);
    const endMins = Math.min(23 * 60 + 59, startMins + 60);
    openTaskModal(null, {
      startDate: dateISO,
      endDate: dateISO,
      startTime: minsToTime(startMins),
      endTime: minsToTime(endMins)
    });
  });

  const spanResizer = document.getElementById("weekSpanResizer");
  const spanBand = document.getElementById("weekSpanBand");
  spanResizer?.addEventListener("pointerdown", e => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = spanBand.offsetHeight;
    const onMove = ev => {
      const nextH = Math.max(48, Math.min(260, startH + (ev.clientY - startY)));
      spanBand.style.height = `${nextH}px`;
      prefs.weekSpanHeight = nextH;
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      savePrefs();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  const spanTrack = document.getElementById("weekSpanTrack");
  main.querySelectorAll(".week-span-pill").forEach(pill => {
    pill.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const task = tasks.find(t => t.id === pill.dataset.taskid);
      if (!task) return;

      const trackRect = spanTrack.getBoundingClientRect();
      const clickedCol = Math.min(6, Math.max(0, Math.floor(((e.clientX - trackRect.left) / trackRect.width) * 7)));
      const occStartISO = pill.dataset.occstart || task.startDate;
      const grabDayOffset = diffDaysISO(occStartISO, addDaysISO(monISO, clickedCol));
      const spanDays = Math.max(0, diffDaysISO(task.startDate, task.endDate || task.startDate));

      let moved = false;
      const startX = e.clientX;
      const startY = e.clientY;

      const onMove = ev => {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 4) {
          moved = true;
          document.body.dataset.dragging = "1";
          hideTaskHoverPopup();
        }
        if (!moved) return;
        const colNow = Math.min(6, Math.max(0, Math.floor(((ev.clientX - trackRect.left) / trackRect.width) * 7)));
        const newStartCol = colNow - grabDayOffset;
        const clampedVisStart = Math.max(0, Math.min(6, newStartCol));
        const clampedVisEnd = Math.max(clampedVisStart, Math.min(6, newStartCol + spanDays));
        pill.style.left = `calc(${(clampedVisStart / 7) * 100}% + 2px)`;
        pill.style.width = `calc(${((clampedVisEnd - clampedVisStart + 1) / 7) * 100}% - 4px)`;
      };

      const onUp = async ev => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        delete document.body.dataset.dragging;

        if (!moved) {
          openTaskModal(task);
          return;
        }
        const colNow = Math.min(6, Math.max(0, Math.floor(((ev.clientX - trackRect.left) / trackRect.width) * 7)));
        const newStartISO = addDaysISO(monISO, colNow - grabDayOffset);
        task.startDate = newStartISO;
        task.endDate = addDaysISO(newStartISO, spanDays);
        await saveTask(task);
        renderAll();
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  });

  const livePill = document.getElementById("liveTimePill");

  main.querySelectorAll(".week-event-block").forEach(block => {
    block.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      e.stopPropagation();

      const task = tasks.find(t => t.id === block.dataset.taskid);
      if (!task) return;

      const resizeDir = e.target.dataset.resize || null;
      const canvasRect = canvas.getBoundingClientRect();
      const blockRect = block.getBoundingClientRect();

      const grabOffsetY = e.clientY - blockRect.top;
      const pointerColAtGrab = Math.min(6, Math.max(0, Math.floor(((e.clientX - canvasRect.left) / canvasRect.width) * 7)));
      const occStartISO = block.dataset.occstart || task.startDate;
      const grabDayOffset = diffDaysISO(occStartISO, addDaysISO(monISO, pointerColAtGrab));
      const spanDays = Math.max(0, diffDaysISO(task.startDate, task.endDate || task.startDate));

      const origStartMins = timeToMins(task.startTime) ?? 9 * 60;
      const origEndMins = timeToMins(task.endTime) ?? (origStartMins + 60);
      const durationMins = Math.max(15, origEndMins - origStartMins);

      let curStartMins = origStartMins;
      let curEndMins = origEndMins;
      let curNewStartISO = occStartISO;
      let moved = false;
      const downX = e.clientX;
      const downY = e.clientY;

      const onMove = ev => {
        if (!moved && Math.hypot(ev.clientX - downX, ev.clientY - downY) > 4) {
          moved = true;
          document.body.dataset.dragging = "1";
          hideTaskHoverPopup();
          block.classList.add("dragging");
        }
        if (!moved) return;

        const freeMode = ev.shiftKey;
        const freshCanvasRect = canvas.getBoundingClientRect();

        if (resizeDir === "bottom") {
          const relBottomY = Math.max(0, Math.min(freshCanvasRect.height, ev.clientY - freshCanvasRect.top));
          const rawEnd = START_HOUR * 60 + (relBottomY / HOUR_HEIGHT) * 60;
          curEndMins = Math.max(curStartMins + (freeMode ? 5 : 15), Math.min(23 * 60 + 59, snapQuarterHour(rawEnd, freeMode)));
        } else if (resizeDir === "top") {
          const relTopY = Math.max(0, Math.min(freshCanvasRect.height, ev.clientY - freshCanvasRect.top));
          const rawStart = START_HOUR * 60 + (relTopY / HOUR_HEIGHT) * 60;
          curStartMins = Math.max(START_HOUR * 60, Math.min(curEndMins - (freeMode ? 5 : 15), snapQuarterHour(rawStart, freeMode)));
        } else {
          const upperBorderY = ev.clientY - grabOffsetY - freshCanvasRect.top;
          const rawStart = START_HOUR * 60 + (upperBorderY / HOUR_HEIGHT) * 60;
          const snappedStart = snapQuarterHour(rawStart, freeMode);
          curStartMins = Math.max(START_HOUR * 60, Math.min(24 * 60 - durationMins, snappedStart));
          curEndMins = Math.min(23 * 60 + 59, curStartMins + durationMins);

          const pointerColNow = Math.min(6, Math.max(0, Math.floor(((ev.clientX - freshCanvasRect.left) / freshCanvasRect.width) * 7)));
          const targetStartCol = pointerColNow - grabDayOffset;
          curNewStartISO = addDaysISO(monISO, targetStartCol);

          const visStartCol = Math.max(0, Math.min(6, targetStartCol));
          const visEndCol = Math.max(visStartCol, Math.min(6, targetStartCol + spanDays));
          block.style.left = `calc(${(visStartCol / 7) * 100}% + 3px)`;
          block.style.width = `calc(${((visEndCol - visStartCol + 1) / 7) * 100}% - 6px)`;
        }

        const newTopPx = ((curStartMins - START_HOUR * 60) / 60) * HOUR_HEIGHT;
        const newHeightPx = Math.max(22, ((curEndMins - curStartMins) / 60) * HOUR_HEIGHT);
        block.style.top = `${newTopPx}px`;
        block.style.height = `${newHeightPx}px`;

        const timeStr = `${minsToTime(curStartMins)}–${minsToTime(curEndMins)}`;
        const corner = block.querySelector(".week-time-corner");
        if (corner) corner.textContent = timeStr;

        if (livePill) {
          livePill.textContent = timeStr;
          livePill.style.left = `${ev.clientX + 14}px`;
          livePill.style.top = `${ev.clientY + 14}px`;
          livePill.classList.remove("hidden");
        }
      };

      const onUp = async ev => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        delete document.body.dataset.dragging;
        block.classList.remove("dragging");
        livePill?.classList.add("hidden");

        if (!moved) {
          if (ev.shiftKey) {
            const cycled = cycleOverlappingWeekTasks(block, ev.clientX, ev.clientY, renderedRects);
            if (cycled) renderAll();
            return;
          }
          openTaskModal(task);
          return;
        }

        if (!resizeDir) {
          const deltaFromBase = diffDaysISO(occStartISO, curNewStartISO);
          task.startDate = addDaysISO(task.startDate, deltaFromBase);
          task.endDate = addDaysISO(task.startDate, spanDays);
        }
        task.startTime = minsToTime(curStartMins);
        task.endTime = minsToTime(curEndMins);
        await saveTask(task);
        renderAll();
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  });
}
