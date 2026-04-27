import { getPlanningFileAcceptValue, getSelectedFile } from "./file-selection.js";
import {
  getActiveStartConstraintTaskIds,
  getConstrainedSuccessorTaskIds,
  getDirectPredecessorRelations,
  getDirectSuccessorRelations,
  getSecondLevelActivePredecessorTaskIds,
  getSecondLevelConstrainedSuccessorTaskIds,
  getSecondPredecessorRelations,
  getSecondSuccessorRelations
} from "./graph.js";
import { fetchMppFieldCatalog, readMappedMppPlanningFile, readPlanningFile } from "./planning-file.js";
import { initializePanelDivider } from "./resizable-ui.js";
import { findTaskById, findTasksByPartialName, findTaskByUniqueId } from "./task-search.js";
import { normalizeTasks } from "./tasks.js";
import { clearSearchFields, redrawRenderedMindmapConnectors, renderInitialUI, renderSelectedFileStatus, renderTaskDetailsMessage, renderTaskDetailsTaskList, renderTaskList, renderTaskListMessage, renderTaskVisualization } from "./ui.js";

renderInitialUI();

let loadedTasks = [];
let loadedDependencyLinks = [];
let selectedTaskId = "";
let dependencyLevel = 1;
let selectedTaskPropertyFields = [];
let loadedPlanningFile = null;
let selectedTaskFieldCatalog = [];
let selectedExtraFieldName = "";
let nextHostRequestId = 1;
let pendingHostSelectedTask = null;
let licenseStatus = null;
let licenseActivationMessage = "";
let licenseActivationBusy = false;
const pendingHostRequests = new Map();
const CLIENT_SIDE_SYNTHETIC_FIELDS = new Set([
  "OUTLINE_LEVEL",
  "PARENT_TASK_ID",
  "PARENT_TASK_UNIQUE_ID",
  "PARENT_TASK_NAME"
]);
const PASS_LICENSE_STATUSES = new Set(["valid", "expiringsoon"]);
const BLOCKING_LICENSE_STATUSES = new Set([
  "missing",
  "expired",
  "assigned_elsewhere",
  "invalid",
  "invalid_product",
  "disabled",
  "revoked",
  "server_misconfigured",
  "unavailable"
]);
const LICENSE_STATUS_LABELS = {
  missing: "License missing",
  expired: "License expired",
  expiringsoon: "License expiring soon",
  valid: "License valid",
  assigned_elsewhere: "License assigned to another workstation",
  invalid: "License invalid",
  invalid_product: "Product not authorized",
  disabled: "License disabled",
  revoked: "License revoked",
  server_misconfigured: "License registry unavailable",
  unavailable: "License status unavailable"
};

function canUseHostBridge() {
  return typeof globalThis.chrome?.webview?.postMessage === "function";
}

function buildHostRequestId() {
  const requestId = `project-navigator-host-request-${nextHostRequestId}`;
  nextHostRequestId += 1;
  return requestId;
}

function settlePendingHostRequest(message) {
  const responseTo = typeof message?.responseTo === "string" ? message.responseTo : "";

  if (!responseTo || !pendingHostRequests.has(responseTo)) {
    return;
  }

  const pendingRequest = pendingHostRequests.get(responseTo);
  pendingHostRequests.delete(responseTo);
  window.clearTimeout(pendingRequest.timeoutId);
  pendingRequest.resolve(message);
}

function requestHostBridge(payload, { timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!canUseHostBridge()) {
      reject(new Error("WebView bridge is not available."));
      return;
    }

    const requestId = buildHostRequestId();
    const timeoutId = window.setTimeout(() => {
      pendingHostRequests.delete(requestId);
      reject(new Error(`Host bridge request timed out: ${requestId}`));
    }, timeoutMs);

    pendingHostRequests.set(requestId, { resolve, reject, timeoutId });

    try {
      globalThis.chrome.webview.postMessage({ ...payload, requestId });
    } catch (error) {
      pendingHostRequests.delete(requestId);
      window.clearTimeout(timeoutId);
      reject(error);
    }
  });
}

function postHostBridgeMessage(payload) {
  if (!canUseHostBridge()) {
    return false;
  }

  globalThis.chrome.webview.postMessage(payload);
  return true;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeLicenseStatusCode(value) {
  return normalizeText(value).toLowerCase();
}

function isPassingLicenseStatus(status) {
  return PASS_LICENSE_STATUSES.has(normalizeLicenseStatusCode(status));
}

function isBlockingLicenseStatus(status) {
  return BLOCKING_LICENSE_STATUSES.has(normalizeLicenseStatusCode(status));
}

function formatLicenseStatusLabel(status) {
  const normalizedStatus = normalizeLicenseStatusCode(status);

  return LICENSE_STATUS_LABELS[normalizedStatus] ?? (normalizeText(status) || "License status unknown");
}

function maskLicenseKey(licenseKey) {
  const trimmedKey = normalizeText(licenseKey);

  if (!trimmedKey) {
    return "";
  }

  const visibleTail = trimmedKey.slice(-4);
  const prefixLength = Math.max(trimmedKey.length - 4, 0);
  const maskedPrefix = trimmedKey
    .slice(0, prefixLength)
    .replace(/[A-Za-z0-9]/g, "X");

  return `${maskedPrefix}${visibleTail}`;
}

function buildDefaultBlockingLicenseMessage(status) {
  switch (normalizeLicenseStatusCode(status)) {
    case "missing":
      return "No valid local license is available on this workstation.";
    case "expired":
      return "The local license has expired.";
    case "assigned_elsewhere":
      return "This license is already assigned to another workstation.";
    case "disabled":
      return "This license has been disabled.";
    case "revoked":
      return "This license has been revoked.";
    case "invalid_product":
      return "This license does not match Project Navigator.";
    case "server_misconfigured":
      return "The license registry is not available to confirm this license.";
    case "unavailable":
      return "The license status could not be read from the host.";
    default:
      return "The local license does not allow this add-in to run on this workstation.";
  }
}

function buildLicenseGateViewModel(rawStatus = {}) {
  const normalizedStatus = normalizeText(rawStatus?.status) || (rawStatus?.isValid === true ? "valid" : "missing");
  const licenseKeyMasked = normalizeText(rawStatus?.licenseKeyMasked) || maskLicenseKey(normalizeText(rawStatus?.licenseKey));
  const isValid = rawStatus?.isValid === true || isPassingLicenseStatus(normalizedStatus);
  const isBlocking =
    rawStatus?.isBlocking === true || (!isValid && isBlockingLicenseStatus(normalizedStatus));
  const displayStatus = formatLicenseStatusLabel(normalizedStatus);

  return {
    status: normalizedStatus,
    displayStatus,
    isValid,
    isBlocking,
    shouldShowReminder: rawStatus?.shouldShowReminder === true || normalizeLicenseStatusCode(normalizedStatus) === "expiringsoon",
    licenseKeyMasked,
    source: normalizeText(rawStatus?.source),
    message: isBlocking ? buildDefaultBlockingLicenseMessage(normalizedStatus) : displayStatus
  };
}

function formatLicenseExpiryDate(value) {
  const normalizedValue = normalizeText(value);

  if (!normalizedValue) {
    return "";
  }

  const parsedDate = new Date(normalizedValue);

  if (Number.isNaN(parsedDate.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "2-digit"
  }).format(parsedDate);
}

function formatLicenseDaysRemaining(value) {
  const normalizedValue = normalizeText(value);

  if (!normalizedValue) {
    return "";
  }

  const parsedDate = new Date(normalizedValue);

  if (Number.isNaN(parsedDate.getTime())) {
    return "";
  }

  const msUntilExpiry = parsedDate.getTime() - Date.now();
  const daysRemaining = Math.ceil(msUntilExpiry / (24 * 60 * 60 * 1000));

  if (daysRemaining < 0) {
    return "expired";
  }

  if (daysRemaining === 0) {
    return "expires today";
  }

  if (daysRemaining === 1) {
    return "1 day left";
  }

  return `${daysRemaining} days left`;
}

function isInternalPerpetualLicenseStatus(currentLicenseStatus) {
  const source = normalizeText(currentLicenseStatus?.source).toLowerCase();
  const planCode = normalizeText(currentLicenseStatus?.planCode).toLowerCase();

  return source === "internal-perpetual" || planCode === "internal-perpetual";
}

function buildLicenseSummaryLabel(currentLicenseStatus) {
  if (!currentLicenseStatus) {
    return "";
  }

  const licenseGate = buildLicenseGateViewModel(currentLicenseStatus);
  const expiryLabel = formatLicenseExpiryDate(currentLicenseStatus.expiresAtUtc);
  const daysRemainingLabel = formatLicenseDaysRemaining(currentLicenseStatus.expiresAtUtc);

  if (isInternalPerpetualLicenseStatus(currentLicenseStatus)) {
    return "Internal perpetual license";
  }

  return expiryLabel
    ? `${licenseGate.displayStatus} until ${expiryLabel}${daysRemainingLabel ? ` - ${daysRemainingLabel}` : ""}`
    : licenseGate.displayStatus;
}

function renderLicenseSummary() {
  const summary = document.getElementById("license-summary");

  if (!summary) {
    return;
  }

  const statusLabel = buildLicenseSummaryLabel(licenseStatus);

  if (!statusLabel) {
    summary.hidden = true;
    summary.replaceChildren();
    return;
  }

  const label = document.createElement("span");
  const value = document.createElement("span");

  label.className = "license-summary-label";
  label.textContent = "License";
  value.className = "license-summary-value";
  value.textContent = statusLabel;
  summary.title = statusLabel;
  summary.hidden = false;
  summary.replaceChildren(label, value);
}

function buildUnavailableLicenseStatus() {
  return {
    status: "unavailable",
    isValid: false,
    isBlocking: true,
    source: "embedded-bridge"
  };
}

async function readEmbeddedHostLicenseStatus() {
  if (!canUseHostBridge()) {
    return null;
  }

  const response = await requestHostBridge({
    type: "tilos-host-request-license-status",
    runtimeMode: "vsto-webview2-shell"
  });

  return response?.type === "tilos-license-status" ? response.license ?? null : null;
}

function removeLicenseBlockedView() {
  document.getElementById("license-gate-overlay")?.remove();
  document.body.classList.remove("license-blocked-mode");
}

function renderLicenseBlockedView() {
  const licenseGate = buildLicenseGateViewModel(licenseStatus ?? buildUnavailableLicenseStatus());
  const maskedLicenseMarkup = licenseGate.licenseKeyMasked
    ? `<div class="license-gate-meta">Local key: ${escapeHtml(licenseGate.licenseKeyMasked)}</div>`
    : "";
  const activationMessageMarkup = licenseActivationMessage
    ? `<div class="license-gate-feedback">${escapeHtml(licenseActivationMessage)}</div>`
    : "";
  const submitLabel = licenseActivationBusy ? "Validating..." : "Activate license";
  const existingOverlay = document.getElementById("license-gate-overlay");
  const overlay = existingOverlay ?? document.createElement("div");

  overlay.id = "license-gate-overlay";
  overlay.className = "license-gate-overlay";
  overlay.innerHTML = `
    <div class="app-shell app-shell-license">
      <section class="panel license-gate" aria-label="License required">
        <div class="panel-body license-gate-body">
          <div class="license-gate-kicker">Project Navigator</div>
          <h1 class="license-gate-title">License required</h1>
          <div class="license-gate-status">${escapeHtml(licenseGate.displayStatus)}</div>
          <p class="license-gate-message">${escapeHtml(licenseGate.message)}</p>
          ${maskedLicenseMarkup}
          <form class="license-gate-form" id="license-gate-form">
            <label class="form-field">License key
              <input
                type="text"
                id="license-gate-key"
                name="licenseKey"
                autocomplete="off"
                spellcheck="false"
                ${licenseActivationBusy ? "disabled" : ""}
              />
            </label>
            <button type="submit" class="button-primary"${licenseActivationBusy ? " disabled" : ""}>
              ${escapeHtml(submitLabel)}
            </button>
          </form>
          ${activationMessageMarkup}
          <div class="license-gate-meta">Contact your license administrator to activate this workstation.</div>
        </div>
      </section>
    </div>
  `;

  if (!existingOverlay) {
    document.body.append(overlay);
  }

  document.body.classList.add("license-blocked-mode");
  overlay.querySelector("#license-gate-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    void activateEmbeddedLicense(formData.get("licenseKey"));
  });
}

async function ensureEmbeddedLicenseAccess() {
  if (!canUseHostBridge()) {
    licenseStatus = null;
    renderLicenseSummary();
    return true;
  }

  try {
    licenseStatus = (await readEmbeddedHostLicenseStatus()) ?? buildUnavailableLicenseStatus();
  } catch {
    licenseStatus = buildUnavailableLicenseStatus();
  }

  renderLicenseSummary();
  return !buildLicenseGateViewModel(licenseStatus).isBlocking;
}

async function activateEmbeddedLicense(licenseKey) {
  const normalizedLicenseKey = normalizeText(licenseKey);

  if (!normalizedLicenseKey) {
    licenseActivationMessage = "Enter a license key.";
    renderLicenseBlockedView();
    return;
  }

  if (!canUseHostBridge()) {
    licenseActivationMessage = "The host bridge is not available.";
    renderLicenseBlockedView();
    return;
  }

  licenseActivationBusy = true;
  licenseActivationMessage = "Validating license...";
  renderLicenseBlockedView();

  try {
    const response = await requestHostBridge(
      {
        type: "tilos-host-validate-license",
        runtimeMode: "vsto-webview2-shell",
        licenseKey: normalizedLicenseKey
      },
      { timeoutMs: 20000 }
    );

    if (response?.type !== "tilos-license-validation") {
      throw new Error("Unexpected host response.");
    }

    licenseStatus = response.license ?? buildUnavailableLicenseStatus();
    const licenseGate = buildLicenseGateViewModel(licenseStatus);

    if (licenseGate.isBlocking) {
      licenseActivationBusy = false;
      licenseActivationMessage = response.error || licenseGate.message;
      renderLicenseBlockedView();
      return;
    }

    licenseActivationBusy = false;
    licenseActivationMessage = "";
    removeLicenseBlockedView();
    renderLicenseSummary();
    await loadHostProjectDataset();
  } catch (error) {
    licenseActivationBusy = false;
    licenseActivationMessage =
      error instanceof Error ? error.message : "The license could not be validated.";
    renderLicenseBlockedView();
  }
}

function normalizeHostSelection(selection) {
  return {
    taskId: normalizeText(selection?.taskId),
    uniqueId: normalizeText(selection?.uniqueId)
  };
}

function findTaskFromHostSelection(selection, tasks = loadedTasks) {
  const normalizedSelection = normalizeHostSelection(selection);

  if (normalizedSelection.taskId !== "") {
    const matchingIdTask = findTaskById(tasks, normalizedSelection.taskId);
    if (matchingIdTask) {
      return matchingIdTask;
    }
  }

  if (normalizedSelection.uniqueId !== "") {
    const matchingUniqueIdTask = findTaskByUniqueId(tasks, normalizedSelection.uniqueId);
    if (matchingUniqueIdTask) {
      return matchingUniqueIdTask;
    }
  }

  return null;
}

function buildHostFieldCatalog(dataset) {
  const fieldMetadata = dataset?.fieldMetadata && typeof dataset.fieldMetadata === "object"
    ? dataset.fieldMetadata
    : {};
  const selectedFields = Array.isArray(dataset?.availableTaskPropertyFields)
    ? dataset.availableTaskPropertyFields
    : Array.isArray(dataset?.selectedTaskPropertyFields)
      ? dataset.selectedTaskPropertyFields
    : [];

  return selectedFields.map((fieldName) => {
    const fieldKey = normalizeText(fieldName);
    const metadata = fieldMetadata[fieldKey] || {};

    return {
      key: fieldKey,
      label: fieldKey,
      alias: normalizeText(metadata.fieldAlias)
    };
  }).filter((entry) => entry.key !== "");
}

function notifyHostTaskSelection(task) {
  if (!task) {
    return;
  }

  postHostBridgeMessage({
    type: "project-navigator-select-project-task",
    taskId: normalizeText(task.id),
    uniqueId: normalizeText(task.uniqueId)
  });
}

function rememberPaneSelectedTaskForHost(task) {
  if (!task) {
    return;
  }

  pendingHostSelectedTask = {
    taskId: normalizeText(task.id),
    uniqueId: normalizeText(task.uniqueId)
  };
}

function getDisplayToken(entry) {
  return normalizeText(entry?.label) || normalizeText(entry?.key);
}

function buildOptionLabel(entry) {
  const alias = normalizeText(entry?.alias);
  const token = getDisplayToken(entry);

  if (alias !== "") {
    return `${alias} (${token})`;
  }

  return token;
}

function isSameField(entry, targetValue) {
  const normalizedTarget = normalizeText(targetValue).toLowerCase();
  const key = normalizeText(entry?.key).toLowerCase();
  const label = normalizeText(entry?.label).toLowerCase();
  const alias = normalizeText(entry?.alias).toLowerCase();

  return normalizedTarget !== "" && [key, label, alias].includes(normalizedTarget);
}

function dedupeEntries(entries) {
  const seen = new Set();

  return entries.filter((entry) => {
    const dedupeKey = `${normalizeText(entry?.key).toLowerCase()}|${normalizeText(entry?.alias).toLowerCase()}`;

    if (seen.has(dedupeKey)) {
      return false;
    }

    seen.add(dedupeKey);
    return true;
  });
}

function sortCatalogEntries(fieldCatalog) {
  const entries = dedupeEntries(
    (Array.isArray(fieldCatalog) ? fieldCatalog : [])
      .map((entry) => ({
        key: normalizeText(entry?.key),
        label: normalizeText(entry?.label),
        alias: normalizeText(entry?.alias)
      }))
      .filter((entry) => entry.key !== "")
  );
  const hiddenTargets = ["name", "start", "finish"];
  const aliasEntries = [];
  const nonAliasEntries = [];

  entries.forEach((entry) => {
    if (hiddenTargets.some((targetValue) => isSameField(entry, targetValue))) {
      return;
    }

    if (normalizeText(entry.alias) !== "") {
      aliasEntries.push(entry);
      return;
    }

    nonAliasEntries.push(entry);
  });

  aliasEntries.sort((left, right) => buildOptionLabel(left).localeCompare(buildOptionLabel(right), "fr", { sensitivity: "base" }));
  nonAliasEntries.sort((left, right) => buildOptionLabel(left).localeCompare(buildOptionLabel(right), "fr", { sensitivity: "base" }));

  return [...aliasEntries, ...nonAliasEntries];
}

function formatFieldLabel(fieldName) {
  return normalizeText(fieldName)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .trim();
}

function getSelectedExtraFieldEntry() {
  return selectedTaskFieldCatalog.find((entry) => {
    return normalizeText(entry?.key).toLowerCase() === selectedExtraFieldName.toLowerCase();
  }) || null;
}

function resolveFieldIdentifier(fieldName) {
  const normalizedFieldName = normalizeText(fieldName).toLowerCase();

  if (normalizedFieldName === "") {
    return "";
  }

  const matchingEntry = selectedTaskFieldCatalog.find((entry) => {
    return [
      normalizeText(entry?.key).toLowerCase(),
      normalizeText(entry?.label).toLowerCase(),
      normalizeText(entry?.alias).toLowerCase()
    ].includes(normalizedFieldName);
  });

  return matchingEntry ? normalizeText(matchingEntry.key).toUpperCase() : normalizeText(fieldName).toUpperCase();
}

function getSelectedExtraFieldLabel() {
  const selectedEntry = getSelectedExtraFieldEntry();
  return selectedEntry ? buildOptionLabel(selectedEntry) : formatFieldLabel(selectedExtraFieldName);
}

function getAvailableTaskLabelFields() {
  return Array.from(
    new Set(
      loadedTasks.flatMap((task) => {
        return task && task.mappedFields && typeof task.mappedFields === "object"
          ? Object.keys(task.mappedFields)
          : [];
      })
    )
  );
}

function populateExtraFieldSelect(fieldNames) {
  const extraFieldSelect = document.getElementById("task-extra-field-1");

  if (!extraFieldSelect) {
    return;
  }

  extraFieldSelect.innerHTML = "";

  const emptyOption = document.createElement("option");
  emptyOption.value = "";
  emptyOption.textContent = "None";
  extraFieldSelect.append(emptyOption);

  if (selectedTaskFieldCatalog.length > 0) {
    const orderedEntries = sortCatalogEntries(selectedTaskFieldCatalog);

    orderedEntries.forEach((entry) => {
      const option = document.createElement("option");
      option.value = entry.key;
      option.textContent = buildOptionLabel(entry);
      extraFieldSelect.append(option);
    });

    if (
      selectedExtraFieldName &&
      orderedEntries.some((entry) => normalizeText(entry.key).toLowerCase() === selectedExtraFieldName.toLowerCase())
    ) {
      extraFieldSelect.value = selectedExtraFieldName;
    } else {
      selectedExtraFieldName = "";
      extraFieldSelect.value = "";
    }

    extraFieldSelect.disabled = orderedEntries.length === 0;
    return;
  }

  const sortedFieldNames = [...fieldNames].sort((leftFieldName, rightFieldName) => {
    return leftFieldName.localeCompare(rightFieldName);
  });

  sortedFieldNames.forEach((fieldName) => {
    const option = document.createElement("option");
    option.value = fieldName;
    option.textContent = formatFieldLabel(fieldName);
    extraFieldSelect.append(option);
  });

  if (selectedExtraFieldName && sortedFieldNames.includes(selectedExtraFieldName)) {
    extraFieldSelect.value = selectedExtraFieldName;
  } else {
    selectedExtraFieldName = "";
    extraFieldSelect.value = "";
  }

  extraFieldSelect.disabled = sortedFieldNames.length === 0;
}

function buildSelectedExtraFields(task) {
  if (
    !task ||
    !selectedExtraFieldName ||
    !task.mappedFields ||
    typeof task.mappedFields !== "object"
  ) {
    return [];
  }

  return [{
    label: getSelectedExtraFieldLabel(),
    value: task.mappedFields[selectedExtraFieldName] ?? ""
  }];
}

function isMppFile(file) {
  return Boolean(file && typeof file.name === "string" && file.name.toLowerCase().endsWith(".mpp"));
}

function isClientSideSyntheticField(fieldName) {
  return CLIENT_SIDE_SYNTHETIC_FIELDS.has(resolveFieldIdentifier(fieldName));
}

function canRenderSelectedFieldFromCurrentTasks(fieldName) {
  const normalizedFieldName = normalizeText(fieldName);
  const resolvedFieldIdentifier = resolveFieldIdentifier(fieldName);

  if (normalizedFieldName === "") {
    return true;
  }

  if (isClientSideSyntheticField(normalizedFieldName)) {
    return true;
  }

  return loadedTasks.some((task) => {
    return Boolean(
      task &&
      task.mappedFields &&
      typeof task.mappedFields === "object" &&
      (
        Object.prototype.hasOwnProperty.call(task.mappedFields, normalizedFieldName) ||
        Object.prototype.hasOwnProperty.call(task.mappedFields, resolvedFieldIdentifier)
      )
    );
  });
}

function resetLoadedPlanningState() {
  window.projectNavigatorLoadedTasks = [];
  window.projectNavigatorDependencyLinks = [];
  window.projectNavigatorSelectedTask = null;
  loadedTasks = [];
  loadedDependencyLinks = [];
  loadedPlanningFile = null;
  selectedTaskPropertyFields = [];
  selectedTaskFieldCatalog = [];
  selectedExtraFieldName = "";
  selectedTaskId = "";
  dependencyLevel = 1;
  setDependencyLevelSelection(dependencyLevel);
  populateExtraFieldSelect(selectedTaskPropertyFields);
}

function applyLoadedPlanningData(planningData, options = {}) {
  const tasks = normalizeTasks(planningData?.tasks);
  const explicitPreservedSelectedTaskId = normalizeText(options.preservedSelectedTaskId);
  const hostSelection = normalizeHostSelection(
    explicitPreservedSelectedTaskId === ""
      ? options.hostSelection ||
        pendingHostSelectedTask ||
        {
          taskId: planningData?.selectedTaskId,
          uniqueId: planningData?.selectedTaskUniqueId
        }
      : null
  );
  const selectedFromHost = findTaskFromHostSelection(hostSelection, tasks);
  const preservedSelectedTaskId = selectedFromHost
    ? selectedFromHost.id
    : explicitPreservedSelectedTaskId;
  const nextSelectedTaskId = preservedSelectedTaskId !== "" && tasks.some((task) => task.id === preservedSelectedTaskId)
    ? preservedSelectedTaskId
    : "";

  loadedTasks = tasks;
  loadedDependencyLinks = Array.isArray(planningData?.dependencyLinks) ? planningData.dependencyLinks : [];
  selectedTaskPropertyFields = Array.from(
    new Set([
      ...(Array.isArray(planningData?.selectedTaskPropertyFields) ? planningData.selectedTaskPropertyFields : []),
      ...getAvailableTaskLabelFields()
    ])
  );
  selectedTaskId = nextSelectedTaskId;
  window.projectNavigatorLoadedTasks = tasks;
  window.projectNavigatorDependencyLinks = loadedDependencyLinks;
  window.projectNavigatorSelectedTask = nextSelectedTaskId
    ? loadedTasks.find((task) => task.id === nextSelectedTaskId) || null
    : null;
  setDependencyLevelSelection(dependencyLevel);
  populateExtraFieldSelect(selectedTaskPropertyFields);
  renderTaskList(tasks, selectedTaskId);

  if (window.projectNavigatorSelectedTask) {
    renderSelectedTaskVisualization(window.projectNavigatorSelectedTask);
  } else {
    renderTaskDetailsMessage("there is no selected task");
  }
}

async function reloadMappedMppPlanningData(options = {}) {
  if (!isMppFile(loadedPlanningFile)) {
    return;
  }

  const planningData = await readMappedMppPlanningFile(loadedPlanningFile, {
    selectedExtraFieldKey: selectedExtraFieldName
  });

  applyLoadedPlanningData(planningData, {
    preservedSelectedTaskId: options.preservedSelectedTaskId ?? selectedTaskId
  });
}

// Read the dependency-level selection currently shown in the search area.
// Input: none.
// Output: dependency depth number constrained to 1 or 2.
function getSelectedDependencyLevel() {
  const dependencyLevelSelect = document.getElementById("dependency-level-select");

  if (!dependencyLevelSelect) {
    return 1;
  }

  return dependencyLevelSelect.value === "level-2" ? 2 : 1;
}

// Synchronize the dependency-level selector UI with the currently active depth.
// Input: dependency depth number.
// Output: none.
function setDependencyLevelSelection(level) {
  const dependencyLevelSelect = document.getElementById("dependency-level-select");

  if (!dependencyLevelSelect) {
    return;
  }

  dependencyLevelSelect.value = level === 2 ? "level-2" : "level-1";
}

// Render the current selected task using the active dependency depth only,
// including active-constraint markers for both level 1 and level 2 when needed.
// Input: normalized selected task object or null.
// Output: none.
function renderSelectedTaskVisualization(task) {
  if (!task) {
    return;
  }

  renderTaskVisualization(
    task,
    dependencyLevel === 2 ? getSecondPredecessorRelations(task.id, loadedTasks, loadedDependencyLinks) : [],
    getDirectPredecessorRelations(task.id, loadedTasks, loadedDependencyLinks),
    getDirectSuccessorRelations(task.id, loadedTasks, loadedDependencyLinks),
    dependencyLevel === 2 ? getSecondSuccessorRelations(task.id, loadedTasks, loadedDependencyLinks) : [],
    getActiveStartConstraintTaskIds(task.id, loadedTasks, loadedDependencyLinks),
    getConstrainedSuccessorTaskIds(task.id, loadedTasks, loadedDependencyLinks),
    dependencyLevel === 2 ? getSecondLevelActivePredecessorTaskIds(task.id, loadedTasks, loadedDependencyLinks) : [],
    dependencyLevel === 2 ? getSecondLevelConstrainedSuccessorTaskIds(task.id, loadedTasks, loadedDependencyLinks) : [],
    buildSelectedExtraFields(task)
  );
}

// Update the selected-task state and refresh the left-panel rendering.
// Input: task ID string representing the selected task.
// Output: none.
function selectTask(taskId, options = {}) {
  selectedTaskId = taskId;
  window.projectNavigatorSelectedTask = loadedTasks.find((task) => task.id === taskId) || null;
  renderSelectedTaskVisualization(window.projectNavigatorSelectedTask);
  renderTaskList(loadedTasks, selectedTaskId);

  if (options.notifyHost !== false) {
    rememberPaneSelectedTaskForHost(window.projectNavigatorSelectedTask);
    notifyHostTaskSelection(window.projectNavigatorSelectedTask);
  }
}

// Handle clicks inside the left-panel task list and select the clicked task row.
// Input: click event emitted from the task-list container.
// Output: none.
function handleTaskListClick(event) {
  const taskRow = event.target.closest("tr[data-task-id]");

  if (!taskRow) {
    return;
  }

  selectTask(taskRow.dataset.taskId || "");
}

// Handle clicks inside the right-panel filtered task table and switch back to
// the usual selected-task representation when one matching row is chosen.
// Input: click event emitted from the task-details container.
// Output: none.
function handleTaskDetailsClick(event) {
  const dependencyCard = event.target.closest(".dependency-card-button[data-task-id]");

  if (dependencyCard) {
    selectTask(dependencyCard.dataset.taskId || "");
    return;
  }

  const taskRow = event.target.closest("tr[data-task-id]");

  if (!taskRow) {
    return;
  }

  selectTask(taskRow.dataset.taskId || "");
}

// Handle the validation-button click by selecting the task whose ID or Unique ID
// or name matches the current search-field values, with the ID field taking
// precedence over Unique ID, and Unique ID over name.
// Input: none.
// Output: none.
function handleSearchSubmit() {
  const taskIdSearchInput = document.getElementById("task-id-search");
  const taskUniqueIdSearchInput = document.getElementById("task-unique-id-search");
  const taskNameSearchInput = document.getElementById("task-name-search");

  if (!taskIdSearchInput || !taskUniqueIdSearchInput || !taskNameSearchInput) {
    return;
  }

  const idQuery = String(taskIdSearchInput.value || "").trim();
  const uniqueIdQuery = String(taskUniqueIdSearchInput.value || "").trim();
  const nameQuery = String(taskNameSearchInput.value || "").trim();
  const matchingIdTask = findTaskById(loadedTasks, idQuery);

  if (matchingIdTask) {
    selectTask(matchingIdTask.id);
    clearSearchFields();
    return;
  }

  if (idQuery !== "") {
    renderTaskDetailsMessage("The requested ID has not been found");
    clearSearchFields();
    return;
  }

  const matchingUniqueIdTask = findTaskByUniqueId(loadedTasks, uniqueIdQuery);

  if (matchingUniqueIdTask) {
    selectTask(matchingUniqueIdTask.id);
    clearSearchFields();
    return;
  }

  if (uniqueIdQuery !== "") {
    renderTaskDetailsMessage("The requested Unique ID has not been found");
    clearSearchFields();
    return;
  }

  const matchingNameTasks = findTasksByPartialName(loadedTasks, nameQuery);

  if (matchingNameTasks.length > 1) {
    renderTaskDetailsTaskList(matchingNameTasks);
    clearSearchFields();
    return;
  }

  if (matchingNameTasks.length === 0) {
    if (nameQuery !== "") {
      renderTaskDetailsMessage("The requested name has not been found");
      clearSearchFields();
    }

    return;
  }

  selectTask(matchingNameTasks[0].id);
  clearSearchFields();
}

// Handle keyboard validation inside the ID search field by triggering the same
// behavior as the validation button when the user presses Enter.
// Input: keyboard event emitted by the ID search input.
// Output: none.
function handleTaskIdSearchKeydown(event) {
  if (event.key !== "Enter") {
    return;
  }

  event.preventDefault();
  handleSearchSubmit();
}

// Handle keyboard validation inside the Unique ID search field by triggering
// the same behavior as the validation button when the user presses Enter.
// Input: keyboard event emitted by the Unique ID search input.
// Output: none.
function handleTaskUniqueIdSearchKeydown(event) {
  if (event.key !== "Enter") {
    return;
  }

  event.preventDefault();
  handleSearchSubmit();
}

// Handle keyboard validation inside the name search field by triggering the
// same behavior as the validation button when the user presses Enter.
// Input: keyboard event emitted by the name search input.
// Output: none.
function handleTaskNameSearchKeydown(event) {
  if (event.key !== "Enter") {
    return;
  }

  event.preventDefault();
  handleSearchSubmit();
}

// Apply the dependency depth selected in the search area and refresh the
// currently selected task visualization without changing the selected task.
// Input: none.
// Output: none.
function handleDependencyLevelSubmit() {
  dependencyLevel = getSelectedDependencyLevel();

  if (window.projectNavigatorSelectedTask) {
    renderSelectedTaskVisualization(window.projectNavigatorSelectedTask);
  }
}

function hasPrintableGraph() {
  const taskDetails = document.getElementById("task-details");

  return Boolean(
    taskDetails &&
    taskDetails.classList.contains("task-details-mindmap-view") &&
    taskDetails.querySelector(".task-visualization")
  );
}

function setPrintMode(enabled) {
  document.body.classList.toggle("print-mode", enabled);
}

function preparePrintGraphScale() {
  const visualization = document.querySelector(".task-visualization");

  if (!visualization) {
    return;
  }

  const printableWidth = 1040;
  const graphWidth = visualization.scrollWidth || visualization.getBoundingClientRect().width || printableWidth;
  const printScale = Math.max(0.48, Math.min(1, printableWidth / graphWidth));

  document.documentElement.style.setProperty("--print-graph-width", `${graphWidth}px`);
  document.documentElement.style.setProperty("--print-graph-scale", String(printScale));
}

function handlePrintGraph() {
  if (!hasPrintableGraph()) {
    renderTaskDetailsMessage("Select a task before printing the graph");
    return;
  }

  const cleanupPrintMode = () => {
    setPrintMode(false);
    document.documentElement.style.removeProperty("--print-graph-width");
    document.documentElement.style.removeProperty("--print-graph-scale");
    window.removeEventListener("afterprint", cleanupPrintMode);

    if (window.projectNavigatorSelectedTask) {
      renderSelectedTaskVisualization(window.projectNavigatorSelectedTask);
    }
  };

  setPrintMode(true);
  window.addEventListener("afterprint", cleanupPrintMode);

  requestAnimationFrame(() => {
    renderSelectedTaskVisualization(window.projectNavigatorSelectedTask);

    requestAnimationFrame(() => {
      preparePrintGraphScale();

      requestAnimationFrame(() => {
        redrawRenderedMindmapConnectors();

        requestAnimationFrame(() => {
          window.print();
          window.setTimeout(cleanupPrintMode, 500);
        });
      });
    });
  });
}

// Handle a file-input change event by reading the selected planning file,
// normalizing its tasks, and updating the UI with either the loaded table
// or an explicit error message.
// Input: event object emitted by the file input change event.
// Output: Promise<void>.
async function handlePlanningFileSelection(event) {
  const selectedFile = getSelectedFile(event.target.files);

  window.projectNavigatorSelectedFile = selectedFile;
  renderSelectedFileStatus(selectedFile ? selectedFile.name : "");

  if (!selectedFile) {
    resetLoadedPlanningState();
    renderTaskList([]);
    console.info("No planning file selected.");
    return;
  }

  try {
    loadedPlanningFile = selectedFile;
    selectedTaskId = "";
    dependencyLevel = 1;
    selectedExtraFieldName = "";
    selectedTaskFieldCatalog = [];

    let planningData;

    if (isMppFile(selectedFile)) {
      selectedTaskFieldCatalog = await fetchMppFieldCatalog(selectedFile);
      planningData = await readMappedMppPlanningFile(selectedFile, {
        selectedExtraFieldKey: ""
      });
    } else {
      planningData = await readPlanningFile(selectedFile);
    }

    applyLoadedPlanningData(planningData);
    console.info("Planning file loaded.", loadedTasks);
  } catch (error) {
    resetLoadedPlanningState();

    if (
      error instanceof Error &&
      error.message.includes("could not be inferred")
    ) {
      renderTaskListMessage("the date format could not been determined. Data has not been loaded", "info");
    } else {
      renderTaskListMessage("The planning file could not be loaded.", "error");
    }

    console.error("Planning file failed to load.", error);
  }
}

function applyHostProjectDataset(dataset, options = {}) {
  if (!dataset || !Array.isArray(dataset.tasks)) {
    renderTaskListMessage("The active MS Project file could not be loaded.", "error");
    return;
  }

  loadedPlanningFile = null;
  selectedTaskFieldCatalog = buildHostFieldCatalog(dataset);
  if (options.preserveExtraField !== true) {
    selectedExtraFieldName = "";
  }
  renderSelectedFileStatus(normalizeText(dataset.sourceFile) || "Active MS Project file");
  applyLoadedPlanningData(dataset, {
    preservedSelectedTaskId: options.preservedSelectedTaskId ?? selectedTaskId,
    hostSelection: options.hostSelection ?? {
      taskId: dataset.selectedTaskId,
      uniqueId: dataset.selectedTaskUniqueId
    }
  });
}

async function loadHostProjectDataset(options = {}) {
  if (!canUseHostBridge()) {
    return;
  }

  document.body.classList.add("vsto-host-mode");

  try {
    const response = await requestHostBridge({
      type: "tilos-host-request-project-dataset",
      runtimeMode: "vsto-webview2-shell",
      fieldIds: Array.isArray(options.fieldIds) ? options.fieldIds : undefined
    });

    if (response?.type !== "tilos-project-dataset") {
      throw new Error("Unexpected host dataset response.");
    }

    applyHostProjectDataset(response.dataset, options);
  } catch (error) {
    renderTaskListMessage("The active MS Project file could not be loaded.", "error");
    console.error("Host project dataset failed to load.", error);
  }
}

async function reloadHostProjectDatasetWithSelectedExtraField() {
  if (!canUseHostBridge()) {
    return false;
  }

  const selectedField = normalizeText(selectedExtraFieldName);
  if (selectedField === "") {
    return false;
  }

  const fieldIds = Array.from(
    new Set([
      ...selectedTaskPropertyFields,
      selectedField
    ].map(normalizeText).filter(Boolean))
  );

  await loadHostProjectDataset({
    fieldIds,
    preserveExtraField: true,
    preservedSelectedTaskId: selectedTaskId,
    hostSelection: pendingHostSelectedTask
  });

  return true;
}

function handleHostSelectedTask(message) {
  const hostSelection = normalizeHostSelection(message);
  pendingHostSelectedTask = hostSelection;

  if (hostSelection.taskId === "" && hostSelection.uniqueId === "") {
    return;
  }

  const matchingTask = findTaskFromHostSelection(hostSelection);
  if (!matchingTask) {
    return;
  }

  selectTask(matchingTask.id, { notifyHost: false });
}

function bindHostBridgeMessages() {
  const webviewBridge = globalThis.chrome?.webview;

  if (!webviewBridge || typeof webviewBridge.addEventListener !== "function") {
    return;
  }

  webviewBridge.addEventListener("message", (event) => {
    const message = event.data ?? null;
    settlePendingHostRequest(message);

    if (message?.type === "project-navigator-project-task-selected") {
      handleHostSelectedTask(message);
    }
  });
}

// Initialize the UI wiring that only needs to happen once at startup.
// Input: none.
// Output: none.
async function initializeApp() {
  const planningFileInput = document.getElementById("planning-file-input");
  const taskList = document.getElementById("task-list");
  const taskDetails = document.getElementById("task-details");
  const searchButton = document.getElementById("task-search-button");
  const dependencyLevelButton = document.getElementById("dependency-level-validate-button");
  const printGraphButton = document.getElementById("print-graph-button");
  const extraFieldSelect = document.getElementById("task-extra-field-1");
  const taskIdSearchInput = document.getElementById("task-id-search");
  const taskUniqueIdSearchInput = document.getElementById("task-unique-id-search");
  const taskNameSearchInput = document.getElementById("task-name-search");

  initializePanelDivider();
  bindHostBridgeMessages();

  if (!planningFileInput) {
    return;
  }

  planningFileInput.setAttribute("accept", getPlanningFileAcceptValue());
  planningFileInput.addEventListener("change", handlePlanningFileSelection);

  if (taskList) {
    taskList.addEventListener("click", handleTaskListClick);
  }

  if (taskDetails) {
    taskDetails.addEventListener("click", handleTaskDetailsClick);
  }

  if (searchButton) {
    searchButton.addEventListener("click", handleSearchSubmit);
  }

  if (dependencyLevelButton) {
    dependencyLevelButton.addEventListener("click", handleDependencyLevelSubmit);
  }

  const handleDependencyLevelChange = () => {
    handleDependencyLevelSubmit();
  };

  const dependencyLevelSelect = document.getElementById("dependency-level-select");
  if (dependencyLevelSelect) {
    dependencyLevelSelect.addEventListener("change", handleDependencyLevelChange);
  }

  if (printGraphButton) {
    printGraphButton.addEventListener("click", handlePrintGraph);
  }

  if (extraFieldSelect) {
    extraFieldSelect.addEventListener("change", async (event) => {
      selectedExtraFieldName = String(event.target.value || "").trim();

      if (canUseHostBridge() && !canRenderSelectedFieldFromCurrentTasks(selectedExtraFieldName)) {
        try {
          await reloadHostProjectDatasetWithSelectedExtraField();
        } catch (error) {
          console.error("Host project data failed to reload with selected extra field.", error);

          if (window.projectNavigatorSelectedTask) {
            renderSelectedTaskVisualization(window.projectNavigatorSelectedTask);
          }
        }
        return;
      }

      if (isMppFile(loadedPlanningFile) && !canRenderSelectedFieldFromCurrentTasks(selectedExtraFieldName)) {
        try {
          await reloadMappedMppPlanningData({
            preservedSelectedTaskId: selectedTaskId
          });
        } catch (error) {
          console.error("Planning file failed to reload with selected extra field.", error);

          if (window.projectNavigatorSelectedTask) {
            renderSelectedTaskVisualization(window.projectNavigatorSelectedTask);
          }
        }
        return;
      }

      if (window.projectNavigatorSelectedTask) {
        renderSelectedTaskVisualization(window.projectNavigatorSelectedTask);
      }
    });
  }

  if (taskIdSearchInput) {
    taskIdSearchInput.addEventListener("keydown", handleTaskIdSearchKeydown);
  }

  if (taskUniqueIdSearchInput) {
    taskUniqueIdSearchInput.addEventListener("keydown", handleTaskUniqueIdSearchKeydown);
  }

  if (taskNameSearchInput) {
    taskNameSearchInput.addEventListener("keydown", handleTaskNameSearchKeydown);
  }

  setDependencyLevelSelection(dependencyLevel);
  populateExtraFieldSelect(selectedTaskPropertyFields);

  if (canUseHostBridge()) {
    document.body.classList.add("vsto-host-mode");

    if (!(await ensureEmbeddedLicenseAccess())) {
      renderLicenseBlockedView();
      return;
    }
  }

  await loadHostProjectDataset();
}

void initializeApp();
