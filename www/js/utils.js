// FlowList — Date/time and string helpers (must load before state.js).
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 4. DATE, TIME & HELPER UTILITIES
// =========================================================================
function uid() {
  return "t_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
}

function esc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toISODate(d) {
  const yr = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${yr}-${mo}-${da}`;
}

function parseISODate(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function addDaysISO(iso, delta) {
  const d = parseISODate(iso);
  if (!d) return iso;
  d.setDate(d.getDate() + delta);
  return toISODate(d);
}

function diffDaysISO(startISO, endISO) {
  const a = parseISODate(startISO);
  const b = parseISODate(endISO);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

function getMondayOf(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function timeToMins(t) {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

function minsToTime(totalMins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const h = String(Math.floor(clamped / 60)).padStart(2, "0");
  const m = String(clamped % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function snapQuarterHour(mins, freeMode) {
  if (freeMode) return Math.round(mins);
  return Math.round(mins / 15) * 15;
}

// Colours end up inside style="..." attributes, so only real hex colours are ever returned.
function isSafeColor(c) {
  return typeof c === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c);
}

function getStatusColor(statusId) {
  const custom = prefs.statusColors && prefs.statusColors[statusId];
  if (isSafeColor(custom)) return custom;
  const found = STATUS_LIST.find(s => s.id === statusId);
  return found ? found.defaultColor : "#2563eb";
}

function getTaskColor(task) {
  return isSafeColor(task.customColor) ? task.customColor : getStatusColor(task.status || "not_started");
}

// ---- Task record validation ----------------------------------------------------------------
// Tasks arrive from localStorage, the cloud and realtime, and several fields are interpolated
// into HTML attributes unescaped (ids, dates, times, status). Every record is normalised here
// on the way in, so the render code can trust these fields. Unknown extra fields are kept.
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/;
const TASK_PRIORITIES = ["low", "medium", "high"];
const TASK_RECURRENCES = ["none", "daily", "weekdays", "weekly", "biweekly", "monthly", "custom"];
const TASK_RECURRENCE_UNITS = ["days", "weeks", "months", "years"];

function clampInt(v, min, max, fallback) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
}

// Returns a cleaned copy, or null if the record can't be trusted at all (bad id): callers drop it.
function normalizeTaskRecord(raw) {
  if (!raw || typeof raw !== "object" || !SAFE_ID_RE.test(String(raw.id))) return null;
  const t = { ...raw };
  t.id = String(raw.id); // ids are compared as strings everywhere (e.g. data-id attributes)
  t.parentId = SAFE_ID_RE.test(String(t.parentId || "")) && t.parentId !== t.id ? t.parentId : "";
  t.title = typeof t.title === "string" ? t.title : String(t.title ?? "");
  t.notesHtml = typeof t.notesHtml === "string" ? t.notesHtml : "";
  t.status = STATUS_LIST.some(s => s.id === t.status) ? t.status : "not_started";
  t.priority = TASK_PRIORITIES.includes(t.priority) ? t.priority : "medium";
  t.startDate = ISO_DATE_RE.test(String(t.startDate || "")) ? t.startDate : "";
  t.endDate = ISO_DATE_RE.test(String(t.endDate || "")) ? t.endDate : "";
  t.startTime = HHMM_RE.test(String(t.startTime || "")) ? t.startTime : "";
  t.endTime = HHMM_RE.test(String(t.endTime || "")) ? t.endTime : "";
  t.customColor = isSafeColor(t.customColor) ? t.customColor : "";
  t.notifyMuted = !!t.notifyMuted;
  t.notifyBefore = clampInt(t.notifyBefore, 0, 10080, 0); // minutes, up to one week; 0 matches the schedulers' old `|| 0`
  t.recurrence = TASK_RECURRENCES.includes(t.recurrence) ? t.recurrence : "none";
  t.recurrenceInterval = clampInt(t.recurrenceInterval, 1, 999, 1);
  t.recurrenceUnit = TASK_RECURRENCE_UNITS.includes(t.recurrenceUnit) ? t.recurrenceUnit : "days";
  t.recurrenceDays = Array.isArray(t.recurrenceDays)
    // null/"" would become 0 (Sunday) via Number(); treat them as invalid instead.
    ? [...new Set(t.recurrenceDays.filter(d => d !== null && d !== "").map(d => clampInt(d, 0, 6, -1)).filter(d => d >= 0))]
    : [];
  return t;
}

function normalizeTaskList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const raw of list) {
    const t = normalizeTaskRecord(raw);
    if (t) out.push(t);
    else console.warn("Dropped invalid task record:", raw && raw.id);
  }
  return out;
}

function getStatusLabel(statusId) {
  const found = STATUS_LIST.find(s => s.id === statusId);
  return found ? found.label : "Not started";
}

// ---- Notes HTML safety -------------------------------------------------------------------
// Notes are stored HTML that syncs between devices, so they are untrusted input.
// Two rules: (1) everything rendered goes through DOMPurify with a small allowlist;
// (2) untrusted HTML is only ever parsed inside a <template>, whose content is inert
// (no <img onerror>, no script, no network) — a detached <div> is NOT inert.
const NOTES_PURIFY_CONFIG = {
  ALLOWED_TAGS: ["a", "b", "strong", "i", "em", "u", "s", "br", "p", "div", "span", "ul", "ol", "li", "code", "pre", "blockquote"],
  ALLOWED_ATTR: ["href", "target", "rel"],
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/i
};
let notesPurifyHookAdded = false;

function sanitizeNotesHTML(html) {
  if (!html) return "";
  if (!window.DOMPurify) {
    // CDN failed to load: fail safe by showing plain text only.
    return esc(stripHtmlToText(html)).replace(/\n/g, "<br>");
  }
  if (!notesPurifyHookAdded) {
    DOMPurify.addHook("afterSanitizeAttributes", node => {
      if (node.tagName === "A") {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }
    });
    notesPurifyHookAdded = true;
  }
  return DOMPurify.sanitize(String(html), NOTES_PURIFY_CONFIG);
}

function linkifyNotesHTML(rawHtmlOrText) {
  const temp = document.createElement("template");
  temp.innerHTML = sanitizeNotesHTML(rawHtmlOrText);
  const walker = document.createTreeWalker(temp.content, NodeFilter.SHOW_TEXT, null);
  const nodesToReplace = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement && node.parentElement.tagName === "A") continue;
    if (/https?:\/\/[^\s<]+/i.test(node.nodeValue)) {
      nodesToReplace.push(node);
    }
  }
  nodesToReplace.forEach(textNode => {
    const frag = document.createDocumentFragment();
    const parts = textNode.nodeValue.split(/(https?:\/\/[^\s<]+)/gi);
    parts.forEach(part => {
      if (/^https?:\/\/[^\s<]+$/i.test(part)) {
        const a = document.createElement("a");
        a.href = part;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = part;
        frag.appendChild(a);
      } else if (part) {
        frag.appendChild(document.createTextNode(part));
      }
    });
    textNode.parentNode.replaceChild(frag, textNode);
  });
  return temp.innerHTML;
}

function stripHtmlToText(html) {
  const d = document.createElement("template"); // inert: handlers in `html` never run
  d.innerHTML = html || "";
  return (d.content.textContent || "").trim();
}
