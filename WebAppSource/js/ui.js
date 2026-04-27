import { enhanceResizableTaskTable } from "./resizable-ui.js";

let redrawCurrentMindmapConnectors = null;

export function redrawRenderedMindmapConnectors() {
  if (typeof redrawCurrentMindmapConnectors === "function") {
    redrawCurrentMindmapConnectors();
  }
}

// Remove all children from a DOM element when it exists.
// Input: DOM element or null.
// Output: none.
function clearPanelContent(element) {
  if (!element) {
    return;
  }

  element.replaceChildren();
}

// Apply the right-panel layout variant needed by the current rendered content.
// Input: right-panel content element and layout variant string.
// Output: none.
function setTaskDetailsLayout(taskDetailsElement, layoutVariant) {
  if (!taskDetailsElement) {
    return;
  }

  taskDetailsElement.classList.remove("task-details-centered", "task-details-table-view", "task-details-mindmap-view");
  taskDetailsElement.classList.add(layoutVariant);
}

// Create the default empty-selection message for the right panel.
// Input: none.
// Output: paragraph DOM element.
function createEmptySelectionMessage() {
  const message = document.createElement("p");
  message.textContent = "there is no selected task";
  return message;
}

// Render the right-panel state used when no task is selected.
// Input: right-panel content element or null.
// Output: none.
function renderEmptySelectionState(taskDetailsElement) {
  if (!taskDetailsElement) {
    return;
  }

  clearDetachedMindmapControls();
  clearPanelContent(taskDetailsElement);
  setTaskDetailsLayout(taskDetailsElement, "task-details-centered");
  taskDetailsElement.append(createEmptySelectionMessage());
}

// Render the name of the currently selected planning file near the file picker.
// Input: file name string.
// Output: none.
export function renderSelectedFileStatus(fileName) {
  const fileStatus = document.getElementById("planning-file-status");

  if (!fileStatus) {
    return;
  }

  fileStatus.textContent = fileName || "No file selected";
}

// Clear the search input fields after a search validation has been processed.
// Input: none.
// Output: none.
export function clearSearchFields() {
  const taskIdSearchInput = document.getElementById("task-id-search");
  const taskUniqueIdSearchInput = document.getElementById("task-unique-id-search");
  const taskNameSearchInput = document.getElementById("task-name-search");

  if (taskIdSearchInput) {
    taskIdSearchInput.value = "";
  }

  if (taskUniqueIdSearchInput) {
    taskUniqueIdSearchInput.value = "";
  }

  if (taskNameSearchInput) {
    taskNameSearchInput.value = "";
  }
}

// Build the table-header row for the left-panel task table.
// Input: none.
// Output: table-row DOM element with header cells.
function createTaskTableHeader() {
  const headerRow = document.createElement("tr");
  const columnNames = ["ID", "Unique ID", "Name", "Start date", "Finish date"];

  columnNames.forEach((columnName) => {
    const headerCell = document.createElement("th");
    headerCell.scope = "col";
    headerCell.textContent = columnName;
    headerRow.append(headerCell);
  });

  return headerRow;
}

// Convert an internal ISO-like date value into the DD/MM/YY UI format.
// Input: date string.
// Output: formatted date string for the UI.
function formatDateForDisplay(value) {
  if (!value) {
    return "";
  }

  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (!match) {
    return String(value);
  }

  const [, year, month, day] = match;
  return `${day}/${month}/${year.slice(-2)}`;
}

// Build one half-width labeled cell for the selected-task table in the right panel.
// Input: label string and already formatted display value string.
// Output: table-cell DOM element containing the field label and value.
function createSelectedTaskCell(label, value) {
  const cell = document.createElement("td");
  const fieldLabel = document.createElement("span");
  const fieldValue = document.createElement("span");

  cell.className = "selected-task-cell";
  fieldLabel.className = "selected-task-field-label";
  fieldValue.className = "selected-task-field-value";
  fieldLabel.textContent = label;
  fieldValue.textContent = value;
  cell.append(fieldLabel, fieldValue);
  return cell;
}

function createEmptySelectedTaskCell() {
  const cell = document.createElement("td");
  cell.className = "selected-task-cell selected-task-cell--empty";
  return cell;
}

function formatFieldValueForDisplay(value) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  if (typeof value === "string") {
    return formatDateForDisplay(value);
  }

  return String(value);
}

// Build one visible dependency card for the side columns of the visualization.
// Input: normalized dependency task object.
// Output: DOM element.
function createDependencyItem(task) {
  return createTaskCard(task, "dependency-item");
}

// Build a short predecessors heading that exposes how many direct predecessors
// were resolved for the currently selected task.
// Input: predecessor count number.
// Output: DOM element.
function createDependencyHeading(label, count) {
  const heading = document.createElement("p");

  heading.className = "dependency-heading";
  heading.textContent = `${label} (${count})`;
  return heading;
}

// Build the shared 3-line task card used for the selected task and dependency
// nodes inside the mindmap visualization.
// Input: normalized task object and optional extra CSS class name.
// Output: DOM element.
function createTaskCard(task, extraClassName = "", extraFields = []) {
  const taskCard = document.createElement("div");
  const taskTable = document.createElement("table");
  const tableBody = document.createElement("tbody");
  const nameRow = document.createElement("tr");
  const idRow = document.createElement("tr");
  const datesRow = document.createElement("tr");
  const nameCell = document.createElement("td");

  taskCard.className = extraClassName ? `selected-task-card ${extraClassName}` : "selected-task-card";
  taskTable.className = "selected-task-table";
  nameCell.className = "selected-task-name-cell";
  nameCell.colSpan = 2;
  nameCell.textContent = task.name || "";
  nameRow.append(nameCell);
  idRow.append(
    createSelectedTaskCell("ID", task.id || ""),
    createSelectedTaskCell("UID", task.uniqueId || "")
  );
  datesRow.append(
    createSelectedTaskCell("Start date", formatDateForDisplay(task.startDate)),
    createSelectedTaskCell("Finish date", formatDateForDisplay(task.endDate))
  );
  tableBody.append(nameRow, idRow, datesRow);

  extraFields
    .filter((field) => field && field.label)
    .forEach((field, index, fields) => {
      if (index % 2 === 0) {
        const row = document.createElement("tr");
        const secondField = fields[index + 1];

        row.append(
          createSelectedTaskCell(field.label, formatFieldValueForDisplay(field.value)),
          secondField
            ? createSelectedTaskCell(secondField.label, formatFieldValueForDisplay(secondField.value))
            : createEmptySelectedTaskCell()
        );
        tableBody.append(row);
      }
    });

  taskTable.append(tableBody);
  taskCard.append(taskTable);
  return taskCard;
}

// Apply a zoom scale to the mindmap canvas and keep the zoom range input in sync.
// Input: viewport element, canvas element, zoom range element, and scale number.
// Output: none.
function applyMindmapScale(viewport, canvas, zoomRange, scale) {
  const normalizedScale = Math.max(0.35, Math.min(1.8, scale));

  if (canvas) {
    canvas.style.transform = `scale(${normalizedScale})`;

    const scrollArea = canvas.parentElement;
    if (scrollArea && scrollArea.classList.contains("mindmap-scroll-area")) {
      const contentWidth = canvas.scrollWidth || canvas.offsetWidth || 1;
      const contentHeight = canvas.scrollHeight || canvas.offsetHeight || 1;
      const viewportWidth = viewport?.clientWidth || 0;
      const viewportHeight = viewport?.clientHeight || 0;

      scrollArea.style.width = `${Math.max(viewportWidth, Math.ceil(contentWidth * normalizedScale))}px`;
      scrollArea.style.height = `${Math.max(viewportHeight, Math.ceil(contentHeight * normalizedScale))}px`;
    }
  }

  if (zoomRange) {
    zoomRange.value = String(normalizedScale);
  }

  if (viewport) {
    viewport.dataset.zoomScale = String(normalizedScale);
  }
}

function clampScrollValue(value, maximum) {
  return Math.max(0, Math.min(maximum, value));
}

// Detect whether one pointer interaction started from an interactive UI target
// that should keep its own click behavior instead of starting a viewport pan.
// Input: DOM event target value.
// Output: boolean.
function isMindmapInteractiveTarget(target) {
  return Boolean(
    target instanceof Element &&
    target.closest(".dependency-card-button, .mindmap-zoom-button, .mindmap-fit-button, .mindmap-zoom-range")
  );
}

// Wire drag-to-pan interactions on the mindmap viewport so the user can move
// the full visualization when zoom makes parts of it fall outside the window.
// Input: viewport element.
// Output: none.
function initializeMindmapPan(viewport) {
  if (!viewport) {
    return;
  }

  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let startScrollTop = 0;

  viewport.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || isMindmapInteractiveTarget(event.target)) {
      return;
    }

    isDragging = true;
    startX = event.clientX;
    startY = event.clientY;
    startScrollLeft = viewport.scrollLeft;
    startScrollTop = viewport.scrollTop;
    event.preventDefault();
    viewport.classList.add("is-dragging");
    viewport.setPointerCapture(event.pointerId);
  });

  viewport.addEventListener("pointermove", (event) => {
    if (!isDragging) {
      return;
    }

    const nextScrollLeft = startScrollLeft - (event.clientX - startX);
    const nextScrollTop = startScrollTop - (event.clientY - startY);
    const maxScrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    const maxScrollTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);

    event.preventDefault();
    viewport.scrollTo({
      left: clampScrollValue(nextScrollLeft, maxScrollLeft),
      top: clampScrollValue(nextScrollTop, maxScrollTop)
    });
  });

  const stopDragging = (event) => {
    if (!isDragging) {
      return;
    }

    isDragging = false;
    viewport.classList.remove("is-dragging");

    if (event && viewport.hasPointerCapture(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }
  };

  viewport.addEventListener("pointerup", stopDragging);
  viewport.addEventListener("pointercancel", stopDragging);
}

// Compute a fit-to-view zoom level so the current mindmap stays visible inside
// the viewport even when many predecessor or successor nodes are present.
// Input: viewport element and canvas element.
// Output: scale number.
function calculateFitScale(viewport, canvas) {
  if (!viewport || !canvas) {
    return 1;
  }

  const viewportWidth = viewport.clientWidth || 1;
  const viewportHeight = viewport.clientHeight || 1;
  const contentWidth = canvas.scrollWidth || canvas.offsetWidth || 1;
  const contentHeight = canvas.scrollHeight || canvas.offsetHeight || 1;
  const widthScale = viewportWidth / contentWidth;
  const heightScale = viewportHeight / contentHeight;

  return Math.max(0.35, Math.min(1.1, widthScale, heightScale));
}

function resolveMindmapControlsContainer(taskDetails) {
  if (!document.body.classList.contains("vsto-host-mode")) {
    return taskDetails;
  }

  return document.getElementById("mindmap-controls-slot") || taskDetails;
}

function clearDetachedMindmapControls() {
  document
    .querySelectorAll("#mindmap-controls-slot > .mindmap-controls")
    .forEach((controls) => controls.remove());
}

// Build one SVG bezier connector between two node anchor points.
// Input: starting x/y coordinates and ending x/y coordinates.
// Output: SVG path element.
function createBezierConnector(startX, startY, endX, endY) {
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const connectorGeometry = getBezierConnectorGeometry(startX, startY, endX, endY);

  path.setAttribute("d", connectorGeometry.pathData);
  path.setAttribute("class", "mindmap-connector");
  return path;
}

// Compute the full geometry of one horizontal bezier connector so both the path
// and its centered label can be positioned from the same curve definition.
// Input: starting x/y coordinates and ending x/y coordinates.
// Output: object containing path data, control points, and midpoint coordinates.
function getBezierConnectorGeometry(startX, startY, endX, endY) {
  const controlOffset = Math.max(56, Math.abs(endX - startX) * 0.35);
  const controlStartX = startX + (endX >= startX ? controlOffset : -controlOffset);
  const controlEndX = endX - (endX >= startX ? controlOffset : -controlOffset);
  const midpoint = getBezierPoint(
    { x: startX, y: startY },
    { x: controlStartX, y: startY },
    { x: controlEndX, y: endY },
    { x: endX, y: endY },
    0.5
  );

  return {
    pathData: `M ${startX} ${startY} C ${controlStartX} ${startY}, ${controlEndX} ${endY}, ${endX} ${endY}`,
    midpoint
  };
}

// Evaluate one cubic bezier curve at the requested interpolation value.
// Input: start point, first control point, second control point, end point, and interpolation number.
// Output: point object with x and y coordinates on the curve.
function getBezierPoint(startPoint, controlPointA, controlPointB, endPoint, t) {
  const inverseT = 1 - t;
  const x = (
    (inverseT ** 3) * startPoint.x +
    (3 * (inverseT ** 2) * t * controlPointA.x) +
    (3 * inverseT * (t ** 2) * controlPointB.x) +
    ((t ** 3) * endPoint.x)
  );
  const y = (
    (inverseT ** 3) * startPoint.y +
    (3 * (inverseT ** 2) * t * controlPointA.y) +
    (3 * inverseT * (t ** 2) * controlPointB.y) +
    ((t ** 3) * endPoint.y)
  );

  return { x, y };
}

// Build one SVG label centered above a dependency connector.
// Input: label text and center x/y coordinates.
// Output: SVG group element.
function createConnectorLabel(label, centerX, centerY) {
  const group = document.createElementNS("http://www.w3.org/2000/svg", "g");
  const background = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  const text = document.createElementNS("http://www.w3.org/2000/svg", "text");

  group.setAttribute("class", "mindmap-connector-label");
  text.setAttribute("x", String(centerX));
  text.setAttribute("y", String(centerY - 10));
  text.setAttribute("text-anchor", "middle");
  text.setAttribute("dominant-baseline", "central");
  text.textContent = label;
  group.append(background, text);

  requestAnimationFrame(() => {
    const textBox = text.getBBox();
    background.setAttribute("x", String(textBox.x - 8));
    background.setAttribute("y", String(textBox.y - 4));
    background.setAttribute("width", String(textBox.width + 16));
    background.setAttribute("height", String(textBox.height + 8));
    background.setAttribute("rx", "10");
    background.setAttribute("ry", "10");
  });

  return group;
}

// Draw all bezier connectors linking the center task to its predecessor and
// successor cards, plus the optional second predecessor and second successor levels, inside the current mindmap canvas.
// Input: SVG element, canvas element, center card element, second predecessor relations, predecessor cards, successor cards, and second successor relations.
// Output: none.
function drawMindmapConnectors(
  svg,
  canvas,
  centerCard,
  secondPredecessorRelations,
  predecessorRelations,
  successorRelations,
  secondSuccessorRelations
) {
  if (!svg || !canvas || !centerCard) {
    return;
  }

  svg.replaceChildren();
  const centerLeftX = centerCard.offsetLeft;
  const centerRightX = centerCard.offsetLeft + centerCard.offsetWidth;
  const centerY = centerCard.offsetTop + (centerCard.offsetHeight / 2);
  const predecessorCardByTaskId = new Map(
    predecessorRelations.map((relation) => [String(relation.taskId), relation.card])
  );
  const successorCardByTaskId = new Map(
    successorRelations.map((relation) => [String(relation.taskId), relation.card])
  );

  secondPredecessorRelations.forEach((relation) => {
    const childCard = predecessorCardByTaskId.get(String(relation.childTaskId));

    if (!childCard) {
      return;
    }

    const card = relation.card;
    const startX = card.offsetLeft + card.offsetWidth;
    const startY = card.offsetTop + (card.offsetHeight / 2);
    const endX = childCard.offsetLeft;
    const endY = childCard.offsetTop + (childCard.offsetHeight / 2);
    const connectorGeometry = getBezierConnectorGeometry(startX, startY, endX, endY);

    svg.append(createBezierConnector(startX, startY, endX, endY));
    svg.append(createConnectorLabel(relation.relationLabel, connectorGeometry.midpoint.x, connectorGeometry.midpoint.y));
  });

  predecessorRelations.forEach((relation) => {
    const card = relation.card;
    const startX = card.offsetLeft + card.offsetWidth;
    const startY = card.offsetTop + (card.offsetHeight / 2);
    const connectorGeometry = getBezierConnectorGeometry(startX, startY, centerLeftX, centerY);

    svg.append(createBezierConnector(startX, startY, centerLeftX, centerY));
    svg.append(createConnectorLabel(relation.relationLabel, connectorGeometry.midpoint.x, connectorGeometry.midpoint.y));
  });

  successorRelations.forEach((relation) => {
    const card = relation.card;
    const endX = card.offsetLeft;
    const endY = card.offsetTop + (card.offsetHeight / 2);
    const connectorGeometry = getBezierConnectorGeometry(centerRightX, centerY, endX, endY);

    svg.append(createBezierConnector(centerRightX, centerY, endX, endY));
    svg.append(createConnectorLabel(relation.relationLabel, connectorGeometry.midpoint.x, connectorGeometry.midpoint.y));
  });

  secondSuccessorRelations.forEach((relation) => {
    const parentCard = successorCardByTaskId.get(String(relation.parentTaskId));

    if (!parentCard) {
      return;
    }

    const card = relation.card;
    const startX = parentCard.offsetLeft + parentCard.offsetWidth;
    const startY = parentCard.offsetTop + (parentCard.offsetHeight / 2);
    const endX = card.offsetLeft;
    const endY = card.offsetTop + (card.offsetHeight / 2);
    const connectorGeometry = getBezierConnectorGeometry(startX, startY, endX, endY);

    svg.append(createBezierConnector(startX, startY, endX, endY));
    svg.append(createConnectorLabel(relation.relationLabel, connectorGeometry.midpoint.x, connectorGeometry.midpoint.y));
  });
}

// Mark one dependency task card as clickable and attach its task ID so the
// right-pane visualization can select that dependency on click.
// Input: dependency card element and normalized task object.
// Output: the same dependency card element, enriched for UI interaction.
function decorateDependencyCard(dependencyCard, task) {
  dependencyCard.dataset.taskId = task.id || "";
  dependencyCard.classList.add("dependency-card-button");
  dependencyCard.setAttribute("role", "button");
  dependencyCard.tabIndex = 0;
  return dependencyCard;
}

// Mark one dependency card as a start constraint when its task ID is part of
// the currently computed active-constraint set.
// Input: dependency card element, normalized task object, and active constraint task ID array.
// Output: the same dependency card element.
function decorateActiveConstraintCard(dependencyCard, task, activeConstraintTaskIds) {
  if (!Array.isArray(activeConstraintTaskIds) || !activeConstraintTaskIds.includes(String(task.id))) {
    return dependencyCard;
  }

  dependencyCard.classList.add("is-active-start-constraint");
  dependencyCard.setAttribute("data-active-start-constraint", "true");
  return dependencyCard;
}

// Render the selected task as a centered block showing only the fields required
// by the current implementation step.
// Input: normalized selected-task object.
// Output: none.
export function renderSelectedTask(task) {
  const taskDetails = document.getElementById("task-details");

  if (!taskDetails || !task) {
    return;
  }

  clearDetachedMindmapControls();
  clearPanelContent(taskDetails);
  setTaskDetailsLayout(taskDetails, "task-details-centered");
  taskDetails.append(createTaskCard(task));
}

// Render a centered informational message in the right panel.
// Input: message string.
// Output: none.
export function renderTaskDetailsMessage(message) {
  const taskDetails = document.getElementById("task-details");
  const messageElement = document.createElement("p");

  if (!taskDetails) {
    return;
  }

  clearDetachedMindmapControls();
  clearPanelContent(taskDetails);
  setTaskDetailsLayout(taskDetails, "task-details-centered");
  messageElement.className = "task-details-message";
  messageElement.textContent = message;
  taskDetails.append(messageElement);
}

// Build one task row for the left-panel task table, including the selected
// state, WBS-based name indentation, and optional summary styling.
// Input: normalized task object and the currently selected task ID.
// Output: table-row DOM element.
function createTaskTableRow(task, selectedTaskId) {
  const row = document.createElement("tr");
  const isSelected = task.id === selectedTaskId;
  const values = [
    task.id,
    task.uniqueId,
    task.displayName || task.name,
    formatDateForDisplay(task.startDate),
    formatDateForDisplay(task.endDate)
  ];

  row.dataset.taskId = task.id;

  if (isSelected) {
    row.classList.add("is-selected");
  }

  if (task.isSummary) {
    row.classList.add("is-summary");
  }

  values.forEach((value, index) => {
    const cell = document.createElement("td");
    cell.textContent = value;

    if (index === 2) {
      cell.classList.add("task-name-cell");
    }

    row.append(cell);
  });

  return row;
}

// Build the full task table for the left panel and enable column resizing.
// Input: array of normalized task objects and the currently selected task ID.
// Output: table DOM element.
function createTaskTable(tasks, selectedTaskId) {
  const table = document.createElement("table");
  table.className = "task-table";

  const tableHead = document.createElement("thead");
  const tableBody = document.createElement("tbody");

  tableHead.append(createTaskTableHeader());

  tasks.forEach((task) => {
    tableBody.append(createTaskTableRow(task, selectedTaskId));
  });

  table.append(tableHead, tableBody);
  enhanceResizableTaskTable(table);
  return table;
}

// Render a filtered task table in the right panel for a multi-match name search.
// Input: array of normalized task objects.
// Output: none.
export function renderTaskDetailsTaskList(tasks) {
  const taskDetails = document.getElementById("task-details");

  if (!taskDetails) {
    return;
  }

  clearPanelContent(taskDetails);
  setTaskDetailsLayout(taskDetails, "task-details-table-view");
  taskDetails.append(createTaskTable(tasks, ""));
}

// Render the selected task centered in the right panel with optional second
// predecessor and successor levels, direct predecessors, and direct successors when they exist.
// Input: normalized selected-task object, second predecessor relations, predecessor relations, successor relations, second successor relations, level-1 predecessor constraint IDs, level-1 successor constraint IDs, level-2 predecessor constraint IDs, and level-2 successor constraint IDs.
// Output: none.
export function renderTaskVisualization(
  task,
  secondPredecessors,
  predecessors,
  successors,
  secondSuccessors,
  activeConstraintTaskIds = [],
  constrainedSuccessorTaskIds = [],
  secondLevelActiveConstraintTaskIds = [],
  secondLevelConstrainedSuccessorTaskIds = [],
  selectedExtraFields = []
) {
  const taskDetails = document.getElementById("task-details");
  const controls = document.createElement("div");
  const zoomOutButton = document.createElement("button");
  const zoomRange = document.createElement("input");
  const zoomInButton = document.createElement("button");
  const fitButton = document.createElement("button");
  const viewport = document.createElement("div");
  const scrollArea = document.createElement("div");
  const visualization = document.createElement("div");
  const connectors = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const secondPredecessorsColumn = document.createElement("div");
  const predecessorsColumn = document.createElement("div");
  const centerColumn = document.createElement("div");
  const successorsColumn = document.createElement("div");
  const secondSuccessorsColumn = document.createElement("div");

  if (!taskDetails || !task) {
    return;
  }

  clearDetachedMindmapControls();
  clearPanelContent(taskDetails);
  setTaskDetailsLayout(taskDetails, "task-details-mindmap-view");

  controls.className = "mindmap-controls";
  zoomOutButton.className = "mindmap-zoom-button";
  zoomOutButton.type = "button";
  zoomOutButton.textContent = "-";
  zoomRange.className = "mindmap-zoom-range";
  zoomRange.type = "range";
  zoomRange.min = "0.35";
  zoomRange.max = "1.8";
  zoomRange.step = "0.05";
  zoomRange.value = "1";
  zoomInButton.className = "mindmap-zoom-button";
  zoomInButton.type = "button";
  zoomInButton.textContent = "+";
  fitButton.className = "mindmap-fit-button";
  fitButton.type = "button";
  fitButton.textContent = "Fit";
  controls.append(zoomOutButton, zoomRange, zoomInButton, fitButton);

  viewport.className = "mindmap-viewport";
  scrollArea.className = "mindmap-scroll-area";
  visualization.className = "task-visualization";
  connectors.classList.add("mindmap-connectors");
  secondPredecessorsColumn.className = "second-predecessors-column";
  predecessorsColumn.className = "predecessors-column";
  centerColumn.className = "selected-task-column";
  successorsColumn.className = "successors-column";
  secondSuccessorsColumn.className = "second-successors-column";

  const secondPredecessorRelations = [];
  const predecessorRelations = [];
  const successorRelations = [];
  const secondSuccessorRelations = [];

  if (Array.isArray(secondPredecessors) && secondPredecessors.length > 0) {
    secondPredecessorsColumn.append(createDependencyHeading("Second predecessor level", secondPredecessors.length));
    secondPredecessors.forEach((secondPredecessorRelation) => {
      const dependencyCard = decorateActiveConstraintCard(
        decorateDependencyCard(createDependencyItem(secondPredecessorRelation.task), secondPredecessorRelation.task),
        secondPredecessorRelation.task,
        secondLevelActiveConstraintTaskIds
      );
      secondPredecessorRelations.push({
        card: dependencyCard,
        childTaskId: secondPredecessorRelation.childTaskId,
        relationLabel: secondPredecessorRelation.relationLabel
      });
      secondPredecessorsColumn.append(dependencyCard);
    });
  }

  if (Array.isArray(predecessors) && predecessors.length > 0) {
    predecessorsColumn.append(createDependencyHeading("Direct predecessors", predecessors.length));
    predecessors.forEach((predecessorRelation) => {
      const dependencyCard = decorateActiveConstraintCard(
        decorateDependencyCard(createDependencyItem(predecessorRelation.task), predecessorRelation.task),
        predecessorRelation.task,
        activeConstraintTaskIds
      );
      predecessorRelations.push({
        card: dependencyCard,
        taskId: predecessorRelation.task.id,
        relationLabel: predecessorRelation.relationLabel
      });
      predecessorsColumn.append(dependencyCard);
    });
  }

  if (Array.isArray(successors) && successors.length > 0) {
    successorsColumn.append(createDependencyHeading("Direct successors", successors.length));
    successors.forEach((successorRelation) => {
      const dependencyCard = decorateActiveConstraintCard(
        decorateDependencyCard(createDependencyItem(successorRelation.task), successorRelation.task),
        successorRelation.task,
        constrainedSuccessorTaskIds
      );
      successorRelations.push({
        card: dependencyCard,
        taskId: successorRelation.task.id,
        relationLabel: successorRelation.relationLabel
      });
      successorsColumn.append(dependencyCard);
    });
  }

  if (Array.isArray(secondSuccessors) && secondSuccessors.length > 0) {
    secondSuccessorsColumn.append(createDependencyHeading("Second successor level", secondSuccessors.length));
    secondSuccessors.forEach((secondSuccessorRelation) => {
      const dependencyCard = decorateActiveConstraintCard(
        decorateDependencyCard(createDependencyItem(secondSuccessorRelation.task), secondSuccessorRelation.task),
        secondSuccessorRelation.task,
        secondLevelConstrainedSuccessorTaskIds
      );
      secondSuccessorRelations.push({
        card: dependencyCard,
        parentTaskId: secondSuccessorRelation.parentTaskId,
        relationLabel: secondSuccessorRelation.relationLabel
      });
      secondSuccessorsColumn.append(dependencyCard);
    });
  }

  const taskCard = createTaskCard(task, "mindmap-center-card", selectedExtraFields);
  centerColumn.append(taskCard);

  if (secondPredecessorRelations.length > 0) {
    visualization.classList.add("has-second-predecessors");
  }

  if (secondSuccessorRelations.length > 0) {
    visualization.classList.add("has-second-successors");
  }

  if (secondPredecessorRelations.length > 0) {
    visualization.append(secondPredecessorsColumn);
  }

  visualization.append(connectors, predecessorsColumn, centerColumn, successorsColumn);

  if (secondSuccessorRelations.length > 0) {
    visualization.append(secondSuccessorsColumn);
  }

  scrollArea.append(visualization);
  viewport.append(scrollArea);
  resolveMindmapControlsContainer(taskDetails).append(controls);
  taskDetails.append(viewport);

  const applyScaleAndRedraw = (nextScale) => {
    applyMindmapScale(viewport, visualization, zoomRange, nextScale);
    drawMindmapConnectors(
      connectors,
      visualization,
      taskCard,
      secondPredecessorRelations,
      predecessorRelations,
      successorRelations,
      secondSuccessorRelations
    );
  };

  const redrawAtCurrentScale = () => {
    applyScaleAndRedraw(Number(zoomRange.value) || 1);
  };

  redrawCurrentMindmapConnectors = redrawAtCurrentScale;

  zoomOutButton.addEventListener("click", () => {
    applyScaleAndRedraw(Number(zoomRange.value) - 0.1);
  });

  zoomInButton.addEventListener("click", () => {
    applyScaleAndRedraw(Number(zoomRange.value) + 0.1);
  });

  zoomRange.addEventListener("input", () => {
    applyScaleAndRedraw(Number(zoomRange.value));
  });

  fitButton.addEventListener("click", () => {
    applyScaleAndRedraw(calculateFitScale(viewport, visualization));
  });

  viewport.addEventListener("wheel", (event) => {
    if (!event.ctrlKey) {
      return;
    }

    event.preventDefault();
    const delta = event.deltaY < 0 ? 0.08 : -0.08;
    applyScaleAndRedraw(Number(zoomRange.value) + delta);
  }, { passive: false });

  initializeMindmapPan(viewport);
  requestAnimationFrame(() => {
    const initialScale = document.body.classList.contains("print-mode")
      ? 1
      : calculateFitScale(viewport, visualization);

    applyScaleAndRedraw(initialScale);
  });
}

// Render the task list table in the left panel.
// Input: array of normalized task objects and the currently selected task ID.
// Output: none.
export function renderTaskList(tasks, selectedTaskId = "") {
  const taskList = document.getElementById("task-list");

  if (!taskList) {
    return;
  }

  clearPanelContent(taskList);
  taskList.append(createTaskTable(tasks, selectedTaskId));
}

// Render an informational or error message inside the left-panel list area.
// Input: message string and optional visual type string.
// Output: none.
export function renderTaskListMessage(message, type = "") {
  const taskList = document.getElementById("task-list");

  if (!taskList) {
    return;
  }

  clearPanelContent(taskList);

  const messageElement = document.createElement("p");
  messageElement.className = type ? `task-list-message ${type}` : "task-list-message";
  messageElement.textContent = message;
  taskList.append(messageElement);
}

// Render the initial UI state before any planning file has been loaded.
// Input: none.
// Output: none.
export function renderInitialUI() {
  const taskList = document.getElementById("task-list");
  const taskDetails = document.getElementById("task-details");

  clearDetachedMindmapControls();
  clearPanelContent(taskList);
  renderEmptySelectionState(taskDetails);
  renderSelectedFileStatus("");
}
