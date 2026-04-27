// Return the direct predecessor task objects for one selected task.
// Input: selected task ID, normalized tasks array, and dependency links array.
// Output: array of predecessor task objects in task-list order.
export function getDirectPredecessors(taskId, tasks, dependencyLinks) {
  if (!taskId || !Array.isArray(tasks) || !Array.isArray(dependencyLinks)) {
    return [];
  }

  const predecessorIds = dependencyLinks
    .filter((link) => String(link.successorId) === String(taskId))
    .map((link) => String(link.predecessorId));

  return tasks.filter((task) => predecessorIds.includes(String(task.id)));
}

// Normalize one raw relation type into the UI label expected for dependency links.
// Input: raw link type value.
// Output: normalized relation type label.
function normalizeRelationType(type) {
  const relationType = String(type || "").trim().toUpperCase();
  const numericTypeMap = {
    0: "FF",
    1: "FS",
    2: "SF",
    3: "SS"
  };

  if (/^\d+$/.test(relationType) && numericTypeMap[Number(relationType)]) {
    return numericTypeMap[Number(relationType)];
  }

  return relationType || "FS";
}

// Read lag-format metadata so one raw LinkLag value can be converted into a
// comparable duration and distinguished between elapsed and non-elapsed units.
// Input: raw lag-format value.
// Output: metadata object with unit, divisor, and elapsed boolean.
function getLagMetadata(lagFormat) {
  const normalizedLagFormat = Number(String(lagFormat ?? "").trim());
  const metadataByFormat = {
    3: { unit: "minute", divisor: 10, elapsed: false },
    4: { unit: "minute", divisor: 10, elapsed: true },
    5: { unit: "hour", divisor: 600, elapsed: false },
    6: { unit: "hour", divisor: 600, elapsed: true },
    7: { unit: "day", divisor: 4800, elapsed: false },
    8: { unit: "day", divisor: 4800, elapsed: true },
    9: { unit: "week", divisor: 24000, elapsed: false },
    10: { unit: "week", divisor: 24000, elapsed: true },
    11: { unit: "month", divisor: 96000, elapsed: false },
    12: { unit: "month", divisor: 96000, elapsed: true },
    19: { unit: "%", divisor: 1, elapsed: false },
    20: { unit: "%", divisor: 1, elapsed: true },
    35: { unit: "minute", divisor: 10, elapsed: false },
    36: { unit: "minute", divisor: 10, elapsed: true },
    37: { unit: "hour", divisor: 600, elapsed: false },
    38: { unit: "hour", divisor: 600, elapsed: true },
    39: { unit: "day", divisor: 4800, elapsed: false },
    40: { unit: "day", divisor: 4800, elapsed: true },
    41: { unit: "week", divisor: 24000, elapsed: false },
    42: { unit: "week", divisor: 24000, elapsed: true },
    43: { unit: "month", divisor: 96000, elapsed: false },
    44: { unit: "month", divisor: 96000, elapsed: true },
    51: { unit: "%", divisor: 1, elapsed: false },
    52: { unit: "%", divisor: 1, elapsed: true }
  };

  return metadataByFormat[normalizedLagFormat] || { unit: "day", divisor: 4800, elapsed: false };
}

// Parse one normalized YYYY-MM-DD date string into a UTC Date object.
// Input: normalized date string.
// Output: UTC Date object or null.
function parseIsoDate(dateText) {
  const match = String(dateText || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (!match) {
    return null;
  }

  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

// Convert one UTC Date object back into the normalized YYYY-MM-DD string used
// internally across the planning model.
// Input: UTC Date object.
// Output: normalized date string or empty string.
function formatIsoDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return "";
  }

  const year = String(date.getUTCFullYear());
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Check whether one UTC Date falls on a working weekday for the simplified
// no-calendar business-day logic used by active-constraint detection.
// Input: UTC Date object.
// Output: boolean.
function isWorkingDay(date) {
  const weekday = date.getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

// Add or subtract whole business days while skipping weekends.
// Input: UTC Date object and signed business-day count.
// Output: new UTC Date object.
function addBusinessDays(date, amount) {
  const result = new Date(date.getTime());
  const step = amount >= 0 ? 1 : -1;
  let remainingDays = Math.abs(amount);

  while (remainingDays > 0) {
    result.setUTCDate(result.getUTCDate() + step);

    if (isWorkingDay(result)) {
      remainingDays -= 1;
    }
  }

  return result;
}

// Shift one normalized driver date by the dependency lag while approximating
// non-elapsed durations with working days and elapsed durations with calendar time.
// Input: normalized driver date string, raw lag value, and raw lag-format value.
// Output: adjusted normalized driver date string or the original driver date.
function applyLagToDriverDate(driverDate, lag, lagFormat) {
  const lagText = String(lag ?? "").trim();

  if (!driverDate || !lagText) {
    return driverDate;
  }

  const lagValue = Number(lagText);

  if (!Number.isFinite(lagValue) || lagValue === 0) {
    return driverDate;
  }

  const baseDate = parseIsoDate(driverDate);

  if (!baseDate) {
    return driverDate;
  }

  const lagMetadata = getLagMetadata(lagFormat);

  if (lagMetadata.unit === "%") {
    return driverDate;
  }

  const normalizedLagValue = lagValue / lagMetadata.divisor;
  const signedWholeDays = (() => {
    if (lagMetadata.unit === "day") {
      return Math.trunc(normalizedLagValue);
    }

    if (lagMetadata.unit === "week") {
      return Math.trunc(normalizedLagValue * 5);
    }

    if (lagMetadata.unit === "month") {
      return Math.trunc(normalizedLagValue * 20);
    }

    if (lagMetadata.unit === "hour") {
      return Math.trunc(normalizedLagValue / 8);
    }

    if (lagMetadata.unit === "minute") {
      return Math.trunc(normalizedLagValue / 480);
    }

    return 0;
  })();

  if (lagMetadata.elapsed) {
    const result = new Date(baseDate.getTime());

    if (lagMetadata.unit === "minute") {
      result.setUTCMinutes(result.getUTCMinutes() + normalizedLagValue);
      return formatIsoDate(result);
    }

    if (lagMetadata.unit === "hour") {
      result.setUTCHours(result.getUTCHours() + normalizedLagValue);
      return formatIsoDate(result);
    }

    if (lagMetadata.unit === "day") {
      result.setUTCDate(result.getUTCDate() + normalizedLagValue);
      return formatIsoDate(result);
    }

    if (lagMetadata.unit === "week") {
      result.setUTCDate(result.getUTCDate() + (normalizedLagValue * 7));
      return formatIsoDate(result);
    }

    if (lagMetadata.unit === "month") {
      result.setUTCMonth(result.getUTCMonth() + normalizedLagValue);
      return formatIsoDate(result);
    }

    return driverDate;
  }

  return formatIsoDate(addBusinessDays(baseDate, signedWholeDays));
}

// Return the first working day strictly after one normalized date.
// Input: normalized YYYY-MM-DD date string.
// Output: normalized YYYY-MM-DD date string or the original value when parsing fails.
function getNextWorkingDay(driverDate) {
  const baseDate = parseIsoDate(driverDate);

  if (!baseDate) {
    return driverDate;
  }

  return formatIsoDate(addBusinessDays(baseDate, 1));
}

// Format one optional lag value into a readable label appended to the relation type.
// Input: raw lag value and raw lag-format value.
// Output: readable lag label or empty string.
function formatRelationLag(lag, lagFormat) {
  const lagText = String(lag ?? "").trim();

  if (!lagText) {
    return "";
  }

  const lagValue = Number(lagText);

  if (!Number.isFinite(lagValue)) {
    return ` + ${lagText}`;
  }

  if (lagValue === 0) {
    return "";
  }

  const lagMetadata = getLagMetadata(lagFormat);
  const unit = lagMetadata.unit;
  const absoluteValue = Math.abs(lagValue) / lagMetadata.divisor;
  const normalizedAbsoluteValue = Number.isInteger(absoluteValue)
    ? absoluteValue
    : Number(absoluteValue.toFixed(2));
  const sign = lagValue >= 0 ? "+" : "-";

  if (unit === "%") {
    return ` ${sign} ${normalizedAbsoluteValue}%`;
  }

  return ` ${sign} ${normalizedAbsoluteValue} ${unit}${normalizedAbsoluteValue === 1 ? "" : "s"}`;
}

// Build one readable relation label including the link type and optional lag.
// Input: raw dependency link object.
// Output: formatted relation label string.
function formatRelationLabel(link) {
  const relationType = normalizeRelationType(link.type);
  return `${relationType}${formatRelationLag(link.lag, link.lagFormat)}`;
}

// Check whether one dependency link contains an effective lag that should
// exclude it from active-start-constraint detection.
// Input: raw dependency link object.
// Output: boolean.
function hasEffectiveLag(link) {
  const lagText = String(link.lag || "").trim();

  if (!lagText) {
    return false;
  }

  const lagValue = Number(lagText);

  if (!Number.isFinite(lagValue)) {
    return true;
  }

  return lagValue !== 0;
}

// Return the normalized task object matching one task ID.
// Input: task ID string and normalized tasks array.
// Output: matching task object or null.
function findTaskByTaskId(taskId, tasks) {
  return tasks.find((candidateTask) => String(candidateTask.id) === String(taskId)) || null;
}

// Return the effective driver date used to constrain a successor start for one
// dependency link, including lag-aware logic for start-driving relations.
// Input: raw dependency link object and normalized tasks array.
// Output: normalized ISO date string or empty string.
function getStartConstraintDriverDate(link, tasks) {
  if (!link) {
    return "";
  }

  const predecessorTask = findTaskByTaskId(link.predecessorId, tasks);

  if (!predecessorTask) {
    return "";
  }

  const relationType = normalizeRelationType(link.type);

  if (relationType === "FS") {
    const lagMetadata = getLagMetadata(link.lagFormat);
    const finishDriverDate = applyLagToDriverDate(predecessorTask.endDate || "", link.lag, link.lagFormat);

    if (lagMetadata.elapsed) {
      return finishDriverDate;
    }

    return getNextWorkingDay(finishDriverDate);
  }

  if (relationType === "SS") {
    return applyLagToDriverDate(predecessorTask.startDate || "", link.lag, link.lagFormat);
  }

  return "";
}

// Return the direct predecessor relations for one selected task.
// Input: selected task ID, normalized tasks array, and dependency links array.
// Output: array of predecessor relation objects.
export function getDirectPredecessorRelations(taskId, tasks, dependencyLinks) {
  if (!taskId || !Array.isArray(tasks) || !Array.isArray(dependencyLinks)) {
    return [];
  }

  return dependencyLinks
    .filter((link) => String(link.successorId) === String(taskId))
    .map((link) => {
      const task = tasks.find((candidateTask) => String(candidateTask.id) === String(link.predecessorId));

      if (!task) {
        return null;
      }

      return {
        task,
        relationLabel: formatRelationLabel(link)
      };
    })
    .filter(Boolean);
}

// Return the direct successor task objects for one selected task.
// Input: selected task ID, normalized tasks array, and dependency links array.
// Output: array of successor task objects in task-list order.
export function getDirectSuccessors(taskId, tasks, dependencyLinks) {
  if (!taskId || !Array.isArray(tasks) || !Array.isArray(dependencyLinks)) {
    return [];
  }

  const successorIds = dependencyLinks
    .filter((link) => String(link.predecessorId) === String(taskId))
    .map((link) => String(link.successorId));

  return tasks.filter((task) => successorIds.includes(String(task.id)));
}

// Return the direct successor relations for one selected task.
// Input: selected task ID, normalized tasks array, and dependency links array.
// Output: array of successor relation objects.
export function getDirectSuccessorRelations(taskId, tasks, dependencyLinks) {
  if (!taskId || !Array.isArray(tasks) || !Array.isArray(dependencyLinks)) {
    return [];
  }

  return dependencyLinks
    .filter((link) => String(link.predecessorId) === String(taskId))
    .map((link) => {
      const task = tasks.find((candidateTask) => String(candidateTask.id) === String(link.successorId));

      if (!task) {
        return null;
      }

      return {
        task,
        relationLabel: formatRelationLabel(link)
      };
    })
    .filter(Boolean);
}

// Return the second predecessor relations for one selected task, linked to the
// direct predecessor card they feed in the visualization.
// Input: selected task ID, normalized tasks array, and dependency links array.
// Output: array of second-level predecessor relation objects.
export function getSecondPredecessorRelations(taskId, tasks, dependencyLinks) {
  if (!taskId || !Array.isArray(tasks) || !Array.isArray(dependencyLinks)) {
    return [];
  }

  const directPredecessorIds = new Set(
    dependencyLinks
      .filter((link) => String(link.successorId) === String(taskId))
      .map((link) => String(link.predecessorId))
  );

  return dependencyLinks
    .filter((link) => directPredecessorIds.has(String(link.successorId)))
    .map((link) => {
      const task = findTaskByTaskId(link.predecessorId, tasks);

      if (!task) {
        return null;
      }

      return {
        task,
        childTaskId: String(link.successorId),
        relationLabel: formatRelationLabel(link)
      };
    })
    .filter(Boolean);
}

// Return the second successor relations for one selected task, linked to the
// direct successor card they extend in the visualization.
// Input: selected task ID, normalized tasks array, and dependency links array.
// Output: array of second-level successor relation objects.
export function getSecondSuccessorRelations(taskId, tasks, dependencyLinks) {
  if (!taskId || !Array.isArray(tasks) || !Array.isArray(dependencyLinks)) {
    return [];
  }

  const directSuccessorIds = new Set(
    dependencyLinks
      .filter((link) => String(link.predecessorId) === String(taskId))
      .map((link) => String(link.successorId))
  );

  return dependencyLinks
    .filter((link) => directSuccessorIds.has(String(link.predecessorId)))
    .map((link) => {
      const task = findTaskByTaskId(link.successorId, tasks);

      if (!task) {
        return null;
      }

      return {
        task,
        parentTaskId: String(link.predecessorId),
        relationLabel: formatRelationLabel(link)
      };
    })
    .filter(Boolean);
}

// Return the direct predecessor task IDs that actively determine the selected
// task start date, excluding dependency links that use a non-zero lag.
// Input: selected task ID, normalized tasks array, and dependency links array.
// Output: array of task ID strings.
export function getActiveStartConstraintTaskIds(taskId, tasks, dependencyLinks) {
  if (!taskId || !Array.isArray(tasks) || !Array.isArray(dependencyLinks)) {
    return [];
  }

  const candidateLinks = dependencyLinks
    .filter((link) => String(link.successorId) === String(taskId))
    .map((link) => ({
      link,
      driverDate: getStartConstraintDriverDate(link, tasks)
    }))
    .filter((candidate) => candidate.driverDate);

  if (candidateLinks.length === 0) {
    return [];
  }

  const activeDriverDate = candidateLinks
    .map((candidate) => candidate.driverDate)
    .sort()
    .at(-1);

  return candidateLinks
    .filter((candidate) => candidate.driverDate === activeDriverDate)
    .map((candidate) => candidate.link)
    .map((link) => String(link.predecessorId));
}

// Return the direct successor task IDs whose start date is actively determined
// by the selected task after lag and working-day adjustments are applied.
// Input: selected task ID, normalized tasks array, and dependency links array.
// Output: array of task ID strings.
export function getConstrainedSuccessorTaskIds(taskId, tasks, dependencyLinks) {
  if (!taskId || !Array.isArray(tasks) || !Array.isArray(dependencyLinks)) {
    return [];
  }

  return dependencyLinks
    .filter((link) => String(link.predecessorId) === String(taskId))
    .filter((link) => {
      const selectedDriverDate = getStartConstraintDriverDate(link, tasks);

      if (!selectedDriverDate) {
        return false;
      }

      const successorCandidateLinks = dependencyLinks
        .filter((candidateLink) => String(candidateLink.successorId) === String(link.successorId))
        .map((candidateLink) => getStartConstraintDriverDate(candidateLink, tasks))
        .filter(Boolean);

      if (successorCandidateLinks.length === 0) {
        return false;
      }

      const activeDriverDate = successorCandidateLinks.sort().at(-1);
      return selectedDriverDate === activeDriverDate;
    })
    .map((link) => String(link.successorId));
}

// Return the second-level predecessor task IDs that actively constrain the
// direct predecessor cards shown for the selected task.
// Input: selected task ID, normalized tasks array, and dependency links array.
// Output: array of task ID strings.
export function getSecondLevelActivePredecessorTaskIds(taskId, tasks, dependencyLinks) {
  if (!taskId || !Array.isArray(tasks) || !Array.isArray(dependencyLinks)) {
    return [];
  }

  const directPredecessorIds = dependencyLinks
    .filter((link) => String(link.successorId) === String(taskId))
    .map((link) => String(link.predecessorId));

  return [...new Set(
    directPredecessorIds.flatMap((directPredecessorId) => {
      return getActiveStartConstraintTaskIds(directPredecessorId, tasks, dependencyLinks);
    })
  )];
}

// Return the second-level successor task IDs that are actively constrained by
// the direct successor cards shown for the selected task.
// Input: selected task ID, normalized tasks array, and dependency links array.
// Output: array of task ID strings.
export function getSecondLevelConstrainedSuccessorTaskIds(taskId, tasks, dependencyLinks) {
  if (!taskId || !Array.isArray(tasks) || !Array.isArray(dependencyLinks)) {
    return [];
  }

  const directSuccessorIds = dependencyLinks
    .filter((link) => String(link.predecessorId) === String(taskId))
    .map((link) => String(link.successorId));

  return [...new Set(
    directSuccessorIds.flatMap((directSuccessorId) => {
      return getConstrainedSuccessorTaskIds(directSuccessorId, tasks, dependencyLinks);
    })
  )];
}
