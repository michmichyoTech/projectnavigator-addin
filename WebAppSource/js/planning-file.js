const FIELD_NAME_ALIASES = {
  id: "id",
  uniqueid: "uniqueId",
  "unique id": "uniqueId",
  uid: "uniqueId",
  wbs: "wbs",
  name: "name",
  nom: "name",
  "\u05e9\u05dd": "name",
  "\u05e9\u05dd \u05e4\u05e2\u05d9\u05dc\u05d5\u05ea": "name",
  summary: "summary",
  "\u05e2\u05e8\u05e1\u05dc": "summary",
  start: "startDate",
  startdate: "startDate",
  "start date": "startDate",
  "date de debut": "startDate",
  finish: "endDate",
  finishdate: "endDate",
  enddate: "endDate",
  "finish date": "endDate",
  "end date": "endDate",
  "date de fin": "endDate"
};

const DEFAULT_MPP_PARSER_ENDPOINT = "http://localhost:8081/api/parse-mpp";

// Extract the lowercase extension from a file name.
// Input: file name string.
// Output: extension string without the dot, or empty string.
function getFileExtension(fileName) {
  const parts = fileName.toLowerCase().split(".");
  return parts.length > 1 ? parts[parts.length - 1] : "";
}

// Resolve the MPP parser endpoint from the dedicated local-test page when it
// exists, otherwise fall back to the local parser default URL.
// Input: none.
// Output: parser endpoint URL string.
function getMppParserEndpoint() {
  const configuredEndpoint = typeof window !== "undefined"
    ? window.projectNavigatorMppParserEndpoint
    : "";

  if (typeof configuredEndpoint === "string" && configuredEndpoint.trim() !== "") {
    return configuredEndpoint.trim();
  }

  if (typeof document !== "undefined") {
    const endpointInput = document.getElementById("mpp-parser-endpoint");

    if (endpointInput && typeof endpointInput.value === "string" && endpointInput.value.trim() !== "") {
      return endpointInput.value.trim();
    }
  }

  return DEFAULT_MPP_PARSER_ENDPOINT;
}

function extractJsonPayload(rawText) {
  if (rawText.trim() === "") {
    return null;
  }

  try {
    return JSON.parse(rawText);
  } catch (error) {
    return null;
  }
}

function ensureMppParserSuccess(response, payload, rawText) {
  if (response.ok) {
    return;
  }

  const payloadMessage = payload && typeof payload.message === "string" ? payload.message.trim() : "";
  const responseMessage = payloadMessage || rawText.trim() || `HTTP ${response.status}`;
  throw new Error(`MPP parser error: ${responseMessage}`);
}

// Check whether a value is a plain object.
// Input: any JavaScript value.
// Output: boolean.
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toDisplayString(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) => String(entry ?? "").trim())
      .filter(Boolean)
      .join(", ");
  }

  return String(value).trim();
}

// Normalize a field name so aliases can be matched consistently.
// Input: raw field name string.
// Output: normalized field name string.
function normalizeFieldName(fieldName) {
  return String(fieldName)
    .replace(/^\uFEFF/, "")
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

// Map a raw field name to the canonical application field name.
// Input: raw field name string.
// Output: canonical field name string or null.
function getCanonicalFieldName(fieldName) {
  return FIELD_NAME_ALIASES[normalizeFieldName(fieldName)] || null;
}

// Read one canonical task field from a raw task object, using aliases when needed.
// Input: raw task object and canonical field name.
// Output: raw field value or empty string.
function getCanonicalTaskValue(rawTask, canonicalFieldName) {
  if (!isRecord(rawTask)) {
    return "";
  }

  const directValue = rawTask[canonicalFieldName];

  if (directValue !== undefined && directValue !== null) {
    return directValue;
  }

  const matchingEntry = Object.entries(rawTask).find(([fieldName]) => {
    return getCanonicalFieldName(fieldName) === canonicalFieldName;
  });

  return matchingEntry ? matchingEntry[1] : "";
}

// Ensure that parsed planning data contains an array of tasks.
// Input: candidate tasks value.
// Output: validated task array.
function ensureTaskArray(tasks) {
  if (!Array.isArray(tasks)) {
    throw new Error("Planning data must contain a tasks array.");
  }

  return tasks;
}

// Parse a JSON planning file into raw tasks and dependency links.
// Input: file content as text.
// Output: object with tasks and dependencyLinks arrays.
function parseJsonPlanningText(fileText) {
  const data = JSON.parse(fileText);

  return {
    tasks: ensureTaskArray(data.tasks),
    dependencyLinks: Array.isArray(data.dependencyLinks) ? data.dependencyLinks : []
  };
}

// Split one CSV line into values while keeping quoted commas intact.
// Input: raw CSV line string.
// Output: array of string values.
function parseCsvLine(line) {
  const values = [];
  let currentValue = "";
  let inQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    const nextCharacter = line[index + 1];

    if (character === '"' && inQuotes && nextCharacter === '"') {
      currentValue += '"';
      index += 1;
      continue;
    }

    if (character === '"') {
      inQuotes = !inQuotes;
      continue;
    }

    if (character === "," && !inQuotes) {
      values.push(currentValue);
      currentValue = "";
      continue;
    }

    currentValue += character;
  }

  values.push(currentValue);
  return values;
}

// Parse a CSV planning file into raw task objects keyed by header names.
// Input: file content as text.
// Output: object with tasks and dependencyLinks arrays.
function parseCsvPlanningText(fileText) {
  const lines = fileText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("CSV planning data must include a header and at least one task.");
  }

  const headerValues = parseCsvLine(lines[0]);
  const rows = lines.slice(1).map(parseCsvLine);
  const tasks = rows.map((row) => {
    const rawTask = {};

    headerValues.forEach((headerValue, index) => {
      rawTask[headerValue] = row[index] || "";
    });

    return rawTask;
  });

  const dependencyLinks = tasks.flatMap((rawTask) => {
    const successorId = rawTask.id || rawTask.ID || "";
    const predecessorIds = String(rawTask.predecessorIds || rawTask.PredecessorIds || "")
      .split(";")
      .map((value) => value.trim())
      .filter(Boolean);

    return predecessorIds.map((predecessorId) => ({
      predecessorId,
      successorId,
      type: "FS",
      lag: "",
      lagFormat: ""
    }));
  });

  return {
    tasks,
    dependencyLinks
  };
}

// Read the text content of a child XML element by tag name.
// Input: parent XML element and child tag name.
// Output: child text content or empty string.
function getChildText(parentElement, tagName) {
  const childElement = parentElement.getElementsByTagNameNS("*", tagName)[0];
  return childElement ? childElement.textContent || "" : "";
}

// Parse an MS Project-like XML planning file into raw task objects, including
// optional WBS and Summary fields when they are present in the file.
// Input: file content as text.
// Output: object with tasks and dependencyLinks arrays.
function parseXmlPlanningText(fileText) {
  const parser = new DOMParser();
  const documentNode = parser.parseFromString(fileText, "application/xml");
  const parseError = documentNode.getElementsByTagName("parsererror")[0];

  if (parseError) {
    throw new Error("XML planning data could not be parsed.");
  }

  const taskElements = Array.from(documentNode.getElementsByTagNameNS("*", "Task"));
  const tasks = taskElements.map((taskElement) => ({
    ID: getChildText(taskElement, "ID"),
    UID: getChildText(taskElement, "UID"),
    WBS: getChildText(taskElement, "WBS"),
    Name: getChildText(taskElement, "Name"),
    Summary: getChildText(taskElement, "Summary"),
    Start: getChildText(taskElement, "Start"),
    Finish: getChildText(taskElement, "Finish")
  }));

  const uidToIdMap = new Map(tasks.map((task) => [String(task.UID), String(task.ID)]));
  const dependencyLinks = taskElements.flatMap((taskElement) => {
    const successorId = getChildText(taskElement, "ID");
    const predecessorLinks = Array.from(taskElement.getElementsByTagNameNS("*", "PredecessorLink"));

    return predecessorLinks
      .map((linkElement) => {
        const predecessorUid = getChildText(linkElement, "PredecessorUID");
        const predecessorId = uidToIdMap.get(String(predecessorUid)) || "";

        if (!predecessorId || !successorId) {
          return null;
        }

        return {
          predecessorId,
          successorId,
          type: getChildText(linkElement, "Type") || "FS",
          lag: getChildText(linkElement, "LinkLag"),
          lagFormat: getChildText(linkElement, "LagFormat")
        };
      })
      .filter(Boolean);
  });

  return {
    tasks,
    dependencyLinks
  };
}

// Normalize a 2-digit or 4-digit year into a 4-digit year number.
// Input: year string with 2 or 4 digits.
// Output: 4-digit year number.
function normalizeTwoDigitYear(yearText) {
  const yearValue = Number(yearText);

  if (yearText.length === 4) {
    return yearValue;
  }

  return yearValue < 70 ? 2000 + yearValue : 1900 + yearValue;
}

// Check whether year, month, and day form a real UTC calendar date.
// Input: numeric year, month, and day.
// Output: boolean.
function isValidDateParts(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Inspect one slash-formatted date to see whether it proves DMY or MDY ordering.
// Input: raw date string.
// Output: "DMY", "MDY", or null when the date stays ambiguous.
function getSlashDateEvidence(value) {
  const match = String(value).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);

  if (!match) {
    return null;
  }

  const firstPart = Number(match[1]);
  const secondPart = Number(match[2]);

  if (firstPart > 12 && secondPart <= 12) {
    return "DMY";
  }

  if (secondPart > 12 && firstPart <= 12) {
    return "MDY";
  }

  if (firstPart > 12 && secondPart > 12) {
    throw new Error("A slash-formatted date contains invalid month values.");
  }

  return null;
}

// Deduce one slash-date convention for the whole file by scanning all task dates.
// Input: array of raw task objects.
// Output: "DMY", "MDY", or null when no date disambiguates the file.
function inferSlashDateOrder(rawTasks) {
  let inferredOrder = null;

  rawTasks.forEach((rawTask) => {
    ["startDate", "endDate"].forEach((fieldName) => {
      const rawValue = getCanonicalTaskValue(rawTask, fieldName);

      if (!rawValue) {
        return;
      }

      const evidence = getSlashDateEvidence(rawValue);

      if (!evidence) {
        return;
      }

      if (inferredOrder && inferredOrder !== evidence) {
        throw new Error("The file contains conflicting slash-formatted date conventions.");
      }

      inferredOrder = evidence;
    });
  });

  return inferredOrder;
}

// Normalize an ISO-like date string to YYYY-MM-DD.
// Input: raw date string.
// Output: normalized ISO date string or null when the input is not ISO-like.
function normalizeIsoLikeDate(value) {
  const match = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (!isValidDateParts(year, month, day)) {
    throw new Error("An ISO-like date is invalid.");
  }

  return `${match[1]}-${match[2]}-${match[3]}`;
}

// Normalize a slash-formatted date string using one file-wide DMY or MDY order.
// Input: raw date string and inferred slash-date order.
// Output: normalized ISO date string or null when the input is not slash-formatted.
function normalizeSlashDate(value, slashDateOrder) {
  const match = String(value).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);

  if (!match) {
    return null;
  }

  if (!slashDateOrder) {
    throw new Error("The file contains ambiguous slash-formatted dates and the format could not be inferred.");
  }

  const firstPart = Number(match[1]);
  const secondPart = Number(match[2]);
  const year = normalizeTwoDigitYear(match[3]);
  const day = slashDateOrder === "DMY" ? firstPart : secondPart;
  const month = slashDateOrder === "DMY" ? secondPart : firstPart;

  if (!isValidDateParts(year, month, day)) {
    throw new Error("A slash-formatted date is invalid.");
  }

  const monthText = String(month).padStart(2, "0");
  const dayText = String(day).padStart(2, "0");
  return `${year}-${monthText}-${dayText}`;
}

// Normalize one raw date value into the canonical internal format used by the UI.
// Input: raw date value and inferred slash-date order.
// Output: normalized date string.
function normalizeDateValue(value, slashDateOrder) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  const isoDate = normalizeIsoLikeDate(value);

  if (isoDate) {
    return isoDate;
  }

  const slashDate = normalizeSlashDate(value, slashDateOrder);

  if (slashDate) {
    return slashDate;
  }

  return String(value).trim();
}

// Normalize any generic task field into a trimmed display string.
// Input: raw task field value.
// Output: normalized string.
function normalizeTaskValue(value) {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value).trim();
}

function isDependencyFieldName(fieldName) {
  return ["predecessorids", "predecessor ids", "predecessors", "successorids", "successor ids"].includes(normalizeFieldName(fieldName));
}

function buildAdditionalMappedFields(rawTask) {
  if (!isRecord(rawTask)) {
    return {};
  }

  return Object.entries(rawTask).reduce((mappedFields, [fieldName, value]) => {
    const fieldKey = String(fieldName || "").trim();
    const displayValue = toDisplayString(value);

    if (
      fieldKey !== "" &&
      !getCanonicalFieldName(fieldKey) &&
      !isDependencyFieldName(fieldKey) &&
      displayValue !== ""
    ) {
      mappedFields[fieldKey] = displayValue;
    }

    return mappedFields;
  }, {});
}

// Normalize one raw summary flag value into a boolean so the UI can render
// summary rows in bold when the planning file exposes this information.
// Input: raw summary field value.
// Output: boolean.
function normalizeSummaryValue(value) {
  const normalizedValue = String(value ?? "").trim().toLowerCase();

  return normalizedValue === "1" || normalizedValue === "true" || normalizedValue === "yes";
}

// Normalize one raw task object into the canonical task shape used by the app.
// Input: raw task object and inferred slash-date order.
// Output: normalized task object.
function normalizeTask(rawTask, slashDateOrder, options = {}) {
  const mappedFields = buildAdditionalMappedFields(rawTask);
  const selectedExtraFieldKey = typeof options.selectedExtraFieldKey === "string"
    ? options.selectedExtraFieldKey.trim()
    : "";

  if (
    selectedExtraFieldKey !== "" &&
    rawTask &&
    rawTask.visible !== undefined &&
    rawTask.visible !== null &&
    String(rawTask.visible).trim() !== ""
  ) {
    mappedFields[selectedExtraFieldKey] = toDisplayString(rawTask.visible);
  }

  return {
    id: normalizeTaskValue(getCanonicalTaskValue(rawTask, "id")),
    uniqueId: normalizeTaskValue(getCanonicalTaskValue(rawTask, "uniqueId")),
    wbs: normalizeTaskValue(
      options.useDisplayNameAsWbs
        ? rawTask?.displayName ?? getCanonicalTaskValue(rawTask, "wbs")
        : getCanonicalTaskValue(rawTask, "wbs")
    ),
    name: normalizeTaskValue(getCanonicalTaskValue(rawTask, "name")),
    summary: normalizeSummaryValue(getCanonicalTaskValue(rawTask, "summary")),
    startDate: normalizeDateValue(getCanonicalTaskValue(rawTask, "startDate"), slashDateOrder),
    endDate: normalizeDateValue(getCanonicalTaskValue(rawTask, "endDate"), slashDateOrder),
    mappedFields
  };
}

// Normalize a parsed planning payload into canonical tasks and dependency links.
// Input: parsed planning data object.
// Output: normalized planning data object.
function normalizePlanningData(parsedPlanningData, options = {}) {
  const rawTasks = ensureTaskArray(parsedPlanningData.tasks);
  const slashDateOrder = inferSlashDateOrder(rawTasks);
  const normalizedTasks = rawTasks.map((rawTask) => normalizeTask(rawTask, slashDateOrder, options));
  const selectedTaskPropertyFields = Array.from(
    new Set(
      normalizedTasks.flatMap((task) => {
        return task.mappedFields && typeof task.mappedFields === "object"
          ? Object.keys(task.mappedFields)
          : [];
      })
    )
  );

  return {
    tasks: normalizedTasks,
    dependencyLinks: Array.isArray(parsedPlanningData.dependencyLinks)
      ? parsedPlanningData.dependencyLinks
      : [],
    selectedTaskPropertyFields
  };
}

// Parse a planning file according to its extension and normalize the result.
// Input: file name string and file content string.
// Output: normalized planning data object.
function parsePlanningFileText(fileName, fileText) {
  const extension = getFileExtension(fileName);

  if (extension === "json") {
    return normalizePlanningData(parseJsonPlanningText(fileText));
  }

  if (extension === "csv") {
    return normalizePlanningData(parseCsvPlanningText(fileText));
  }

  if (extension === "xml") {
    return normalizePlanningData(parseXmlPlanningText(fileText));
  }

  throw new Error("Unsupported planning file format.");
}

// Delegate a local MPP file to the parser API and normalize the JSON response
// into the same canonical planning shape used by the existing UI.
// Input: browser File object for an .mpp file.
// Output: Promise resolving to normalized planning data.
async function parseMppPlanningFile(file) {
  const payload = await requestMppPayload(file);

  if (!payload || !Array.isArray(payload.tasks)) {
    throw new Error("MPP parser response does not contain a tasks array.");
  }

  return normalizePlanningData({
    tasks: payload.tasks,
    dependencyLinks: Array.isArray(payload.dependencyLinks) ? payload.dependencyLinks : [],
    fieldCatalog: Array.isArray(payload.fieldCatalog) ? payload.fieldCatalog : []
  });
}

export async function requestMppPayload(file, tilosMapping = null) {
  const formData = new FormData();
  formData.append("file", file);

  if (tilosMapping) {
    formData.append("tilosMapping", JSON.stringify(tilosMapping));
  }

  const response = await fetch(getMppParserEndpoint(), {
    method: "POST",
    body: formData
  });
  const rawText = await response.text();
  const payload = extractJsonPayload(rawText);

  ensureMppParserSuccess(response, payload, rawText);
  return payload;
}

export async function fetchMppFieldCatalog(file) {
  const payload = await requestMppPayload(file);

  if (!payload || !Array.isArray(payload.fieldCatalog)) {
    throw new Error("MPP parser response does not contain a field catalog.");
  }

  return payload.fieldCatalog;
}

export async function readMappedMppPlanningFile(file, options = {}) {
  const selectedExtraFieldKey = typeof options.selectedExtraFieldKey === "string"
    ? options.selectedExtraFieldKey.trim()
    : "";
  const tilosMapping = {
    displayName: "OUTLINE_LEVEL",
    displayStart: "START",
    displayFinish: "FINISH",
    fromKP: "",
    toKP: "",
    repr: "",
    visible: selectedExtraFieldKey
  };
  const payload = await requestMppPayload(file, tilosMapping);

  if (!payload || !Array.isArray(payload.tasks)) {
    throw new Error("MPP parser response does not contain a tasks array.");
  }

  return normalizePlanningData(
    {
      tasks: payload.tasks,
      dependencyLinks: Array.isArray(payload.dependencyLinks) ? payload.dependencyLinks : []
    },
    {
      useDisplayNameAsWbs: true,
      selectedExtraFieldKey
    }
  );
}

// Read a browser File object and parse it into normalized planning data.
// Input: File object selected by the user.
// Output: Promise resolving to normalized planning data.
export async function readPlanningFile(file) {
  if (!file) {
    throw new Error("A planning file is required.");
  }

  if (getFileExtension(file.name) === "mpp") {
    return parseMppPlanningFile(file);
  }

  const fileText = await file.text();
  return parsePlanningFileText(file.name, fileText);
}
