// FlowList — Recurrence engine: expands tasks into dated occurrences.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 7. RECURRENCE EXPANSION ENGINE (PRESET + CUSTOM)
// =========================================================================
function getRecurrenceSummary(task) {
  const r = task.recurrence || "none";
  if (r === "none") return "";
  if (r === "daily") return "Repeats daily";
  if (r === "weekdays") return "Repeats Mon–Fri";
  if (r === "weekly") return "Repeats weekly";
  if (r === "biweekly") return "Every 2 weeks";
  if (r === "monthly") return "Repeats monthly";
  if (r === "custom") {
    const iv = Math.max(1, Number(task.recurrenceInterval) || 1);
    const u = task.recurrenceUnit || "days";
    if (u === "weeks" && Array.isArray(task.recurrenceDays) && task.recurrenceDays.length) {
      const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const dStr = task.recurrenceDays.map(d => names[d]).join(", ");
      return `Every ${iv} wk (${dStr})`;
    }
    return `Every ${iv} ${iv === 1 ? u.replace(/s$/, "") : u}`;
  }
  return "";
}

function doesTaskRepeatStartOnDate(task, candidateISO) {
  if (!task.startDate) return false;
  const baseStart = parseISODate(task.startDate);
  const cand = parseISODate(candidateISO);
  if (!baseStart || !cand || cand < baseStart) return false;

  const rec = task.recurrence || "none";
  if (rec === "none") return candidateISO === task.startDate;

  const daysDiff = diffDaysISO(task.startDate, candidateISO);
  const dow = cand.getDay();

  if (rec === "daily") return true;
  if (rec === "weekdays") return dow >= 1 && dow <= 5;
  if (rec === "weekly") return daysDiff % 7 === 0;
  if (rec === "biweekly") return daysDiff % 14 === 0;
  if (rec === "monthly") return cand.getDate() === baseStart.getDate();

  if (rec === "custom") {
    const interval = Math.max(1, Number(task.recurrenceInterval) || 1);
    const unit = task.recurrenceUnit || "days";
    if (unit === "days") return daysDiff % interval === 0;
    if (unit === "weeks") {
      const monBase = getMondayOf(baseStart);
      const monCand = getMondayOf(cand);
      const weekDiff = Math.round(diffDaysISO(toISODate(monBase), toISODate(monCand)) / 7);
      const allowedDays = Array.isArray(task.recurrenceDays) && task.recurrenceDays.length
        ? task.recurrenceDays
        : [baseStart.getDay()];
      return weekDiff >= 0 && weekDiff % interval === 0 && allowedDays.includes(dow);
    }
    if (unit === "months") {
      const mDiff = (cand.getFullYear() - baseStart.getFullYear()) * 12 + (cand.getMonth() - baseStart.getMonth());
      return mDiff >= 0 && mDiff % interval === 0 && cand.getDate() === baseStart.getDate();
    }
    if (unit === "years") {
      const yDiff = cand.getFullYear() - baseStart.getFullYear();
      return yDiff >= 0 && yDiff % interval === 0 && cand.getMonth() === baseStart.getMonth() && cand.getDate() === baseStart.getDate();
    }
  }
  return false;
}

function expandOccurrencesInRange(taskList, rangeStartISO, rangeEndISO) {
  const out = [];
  for (const task of taskList) {
    if (!task.startDate) continue;
    const spanDays = Math.max(0, diffDaysISO(task.startDate, task.endDate || task.startDate));
    const rec = task.recurrence || "none";

    if (rec === "none") {
      const s = task.startDate;
      const e = task.endDate || task.startDate;
      if (e >= rangeStartISO && s <= rangeEndISO) {
        out.push({
          occKey: `${task.id}__${s}`,
          task,
          occStartISO: s,
          occEndISO: e,
          spanDays,
          isRecurring: false
        });
      }
    } else {
      const lookbackStart = addDaysISO(rangeStartISO, -Math.min(spanDays, 14));
      const totalScan = diffDaysISO(lookbackStart, rangeEndISO);
      for (let i = 0; i <= totalScan; i++) {
        const candISO = addDaysISO(lookbackStart, i);
        if (doesTaskRepeatStartOnDate(task, candISO)) {
          const occEnd = addDaysISO(candISO, spanDays);
          if (occEnd >= rangeStartISO && candISO <= rangeEndISO) {
            out.push({
              occKey: `${task.id}__${candISO}`,
              task,
              occStartISO: candISO,
              occEndISO: occEnd,
              spanDays,
              isRecurring: true
            });
          }
        }
      }
    }
  }
  return out;
}
