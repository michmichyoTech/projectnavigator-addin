// Normalize a search input value so matching can use a stable trimmed string.
// Input: raw search value from the UI.
// Output: trimmed string.
function normalizeSearchValue(value) {
  return String(value || "").trim();
}

// Find the first loaded task whose ID exactly matches the provided ID query.
// Input: normalized tasks array and raw ID query value.
// Output: matching task object or null.
export function findTaskById(tasks, idQuery) {
  const normalizedQuery = normalizeSearchValue(idQuery);

  if (!normalizedQuery || !Array.isArray(tasks)) {
    return null;
  }

  return tasks.find((task) => normalizeSearchValue(task.id) === normalizedQuery) || null;
}

// Find the first loaded task whose Unique ID exactly matches the provided query.
// Input: normalized tasks array and raw Unique ID query value.
// Output: matching task object or null.
export function findTaskByUniqueId(tasks, uniqueIdQuery) {
  const normalizedQuery = normalizeSearchValue(uniqueIdQuery);

  if (!normalizedQuery || !Array.isArray(tasks)) {
    return null;
  }

  return tasks.find((task) => normalizeSearchValue(task.uniqueId) === normalizedQuery) || null;
}

// Find the first loaded task whose name contains the provided partial text.
// Input: normalized tasks array and raw partial-name query value.
// Output: matching task object or null.
export function findTaskByPartialName(tasks, nameQuery) {
  const normalizedQuery = normalizeSearchValue(nameQuery).toLowerCase();

  if (!normalizedQuery || !Array.isArray(tasks)) {
    return null;
  }

  return tasks.find((task) => normalizeSearchValue(task.name).toLowerCase().includes(normalizedQuery)) || null;
}

// Find all loaded tasks whose names contain the provided partial text.
// Input: normalized tasks array and raw partial-name query value.
// Output: array of matching task objects.
export function findTasksByPartialName(tasks, nameQuery) {
  const normalizedQuery = normalizeSearchValue(nameQuery).toLowerCase();

  if (!normalizedQuery || !Array.isArray(tasks)) {
    return [];
  }

  return tasks.filter((task) => normalizeSearchValue(task.name).toLowerCase().includes(normalizedQuery));
}
