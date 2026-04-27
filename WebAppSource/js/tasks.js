// Convert a raw value into a display-safe string.
// Input: any task field value.
// Output: string safe for UI display.
function toDisplayValue(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  return String(value);
}

// Convert an ID value into a numeric value usable for sorting.
// Input: task ID value as string or number.
// Output: finite number, or Infinity when the ID is not sortable.
function toSortableId(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue : Number.POSITIVE_INFINITY;
}

// Count the WBS depth so the left-panel name can be prefixed with three spaces
// for each WBS dot level.
// Input: WBS string.
// Output: non-negative integer.
function getWbsIndentLevel(wbs) {
  const wbsText = String(wbs ?? "").trim();

  if (!wbsText) {
    return 0;
  }

  if (/^\d+$/.test(wbsText)) {
    return Math.max(0, Number(wbsText) - 1);
  }

  return (wbsText.match(/\./g) || []).length;
}

// Build the display name used in the left-panel table, including the required
// WBS-based indentation.
// Input: task name string and WBS string.
// Output: display name string.
function buildIndentedTaskName(name, wbs) {
  return `${"\u00A0".repeat(getWbsIndentLevel(wbs) * 3)}${name}`;
}

function enrichTasksWithHierarchyFields(tasks) {
  const taskStack = [];

  tasks.forEach((task) => {
    const level = getWbsIndentLevel(task.wbs) + 1;
    const parentTask = level > 1 ? taskStack[level - 2] || null : null;

    task.mappedFields = {
      ...(task.mappedFields || {}),
      OUTLINE_LEVEL: String(level),
      PARENT_TASK_ID: parentTask ? task.id !== "" ? String(parentTask.id || "") : String(parentTask.id || "") : "",
      PARENT_TASK_UNIQUE_ID: parentTask ? String(parentTask.uniqueId || "") : "",
      PARENT_TASK_NAME: parentTask ? String(parentTask.name || "") : ""
    };

    taskStack[level - 1] = task;
    taskStack.length = level;
  });

  return tasks;
}

// Convert a normalized summary-like value into a strict boolean for UI styling.
// Input: any task summary value.
// Output: boolean.
function toSummaryFlag(value) {
  return value === true;
}

// Normalize raw task rows and sort them by ascending ID while preparing the
// WBS-based display name and the summary styling flag for the left-panel table.
// Input: array of raw task-like objects.
// Output: normalized array of task objects for the UI.
export function normalizeTasks(rows) {
  if (!Array.isArray(rows)) {
    return [];
  }

  const normalizedTasks = rows
    .filter((row) => row && typeof row.name === "string" && row.name.trim() !== "")
    .map((row) => ({
      id: toDisplayValue(row.id),
      uniqueId: toDisplayValue(row.uniqueId),
      wbs: toDisplayValue(row.wbs),
      name: row.name.trim(),
      displayName: buildIndentedTaskName(row.name.trim(), row.wbs),
      isSummary: toSummaryFlag(row.summary),
      startDate: toDisplayValue(row.startDate),
      endDate: toDisplayValue(row.endDate),
      mappedFields:
        row && typeof row.mappedFields === "object" && row.mappedFields !== null && !Array.isArray(row.mappedFields)
          ? row.mappedFields
          : {}
    }))
    .sort((leftTask, rightTask) => toSortableId(leftTask.id) - toSortableId(rightTask.id));

  return enrichTasksWithHierarchyFields(normalizedTasks);
}
