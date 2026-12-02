// FlowList — Status constants and global mutable app state.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 2. CONSTANTS, STATUSES & STATE
// =========================================================================
const STATUS_LIST = [
  { id: "not_started", label: "Not started", defaultColor: "#6b7280" },
  { id: "in_progress", label: "In progress", defaultColor: "#2563eb" },
  { id: "ongoing", label: "Ongoing", defaultColor: "#7c3aed" },
  { id: "pending", label: "Pending", defaultColor: "#d97706" },
  { id: "done", label: "Done", defaultColor: "#0d9488" }
];

const HOUR_HEIGHT = 56;
const START_HOUR = 6;
const END_HOUR = 24;

let tasks = [];
let prefs = {
  theme: "dark",
  activeView: "week",
  statusColors: {},
  weekSpanHeight: 92,
  weekZOrder: [],
  globalMute: false,
  muteUntil: null,
  githubRepo: "Termy490/flowlist-android",
  tzOffsetMins: new Date().getTimezoneOffset()
};

let activeStatusFilter = "all";
let activePriorityFilter = "all";
let searchQuery = "";
let currentWeekMonday = getMondayOf(new Date());
let currentMonthDate = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedMonthDayISO = toISODate(new Date());

let supabaseClient = null;
let currentUser = null;
let cloudReady = false;
let lastCloudError = "";
let realtimeChannel = null;
let firedLocalReminders = new Set();
let rightClickedAnchor = null;
let nativeSyncTimer = null;
