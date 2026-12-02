// FlowList — Sample tasks for a first run.
// Classic script: shares globals with the other js/ files; see load order in index.html.

// =========================================================================
// 5. SAMPLE SEED DATA
// =========================================================================
function createSeedTasks() {
  const monISO = toISODate(currentWeekMonday);
  const tueISO = addDaysISO(monISO, 1);
  const wedISO = addDaysISO(monISO, 2);
  const thuISO = addDaysISO(monISO, 3);
  const friISO = addDaysISO(monISO, 4);

  const parentMaintId = "seed_maint_parent";
  const fixLightId = "seed_fix_light";

  return [
    {
      id: parentMaintId,
      title: "Mini Cooper Maintenance",
      status: "ongoing",
      priority: "medium",
      parentId: "",
      startDate: monISO,
      endDate: friISO,
      startTime: "",
      endTime: "",
      recurrence: "none",
      recurrenceInterval: 1,
      recurrenceUnit: "days",
      recurrenceDays: [],
      notesHtml: "Keep service receipts in folder.",
      notifyMuted: false,
      notifyBefore: 15,
      focusPinned: true,
      customColor: "",
      order: 1
    },
    {
      id: fixLightId,
      title: "Fix brake rear light",
      status: "done",
      priority: "high",
      parentId: parentMaintId,
      startDate: tueISO,
      endDate: wedISO,
      startTime: "14:45",
      endTime: "16:45",
      recurrence: "none",
      recurrenceInterval: 1,
      recurrenceUnit: "days",
      recurrenceDays: [],
      notesHtml: "Order bulb kit online & test wiring.",
      notifyMuted: false,
      notifyBefore: 15,
      focusPinned: true,
      customColor: "",
      order: 2
    },
    {
      id: "seed_check_fuse",
      title: "Check spare fuse box",
      status: "ongoing",
      priority: "medium",
      parentId: fixLightId,
      startDate: tueISO,
      endDate: tueISO,
      startTime: "13:30",
      endTime: "19:30",
      recurrence: "none",
      recurrenceInterval: 1,
      recurrenceUnit: "days",
      recurrenceDays: [],
      notesHtml: "Diagram is in glovebox manual.",
      notifyMuted: false,
      notifyBefore: 15,
      focusPinned: false,
      customColor: "",
      order: 3
    },
    {
      id: "seed_ai_study",
      title: "AI Course Study",
      status: "in_progress",
      priority: "high",
      parentId: "",
      startDate: tueISO,
      endDate: thuISO,
      startTime: "17:15",
      endTime: "18:45",
      recurrence: "none",
      recurrenceInterval: 1,
      recurrenceUnit: "days",
      recurrenceDays: [],
      notesHtml: "Complete module 4 notes and practice prompts.",
      notifyMuted: false,
      notifyBefore: 15,
      focusPinned: true,
      customColor: "",
      order: 4
    },
    {
      id: "seed_gym",
      title: "Morning Gym Session",
      status: "in_progress",
      priority: "medium",
      parentId: "",
      startDate: monISO,
      endDate: monISO,
      startTime: "07:30",
      endTime: "08:30",
      recurrence: "weekdays",
      recurrenceInterval: 1,
      recurrenceUnit: "weeks",
      recurrenceDays: [1, 2, 3, 4, 5],
      notesHtml: "Strength & mobility routine.",
      notifyMuted: false,
      notifyBefore: 15,
      focusPinned: false,
      customColor: "",
      order: 5
    }
  ];
}
