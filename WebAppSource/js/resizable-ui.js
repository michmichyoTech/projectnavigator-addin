const MIN_LEFT_PANEL_WIDTH = 320;
const MIN_RIGHT_PANEL_WIDTH = 260;
const MIN_COLUMN_WIDTH = 90;

// Clamp a numeric value inside a min/max interval.
// Input: numeric value, minimum allowed value, maximum allowed value.
// Output: clamped number.
function clamp(value, minValue, maxValue) {
  return Math.min(Math.max(value, minValue), maxValue);
}

// Freeze the current header widths so column resizing starts from real sizes.
// Input: task table element.
// Output: none.
function setTableColumnWidths(table) {
  const headerCells = Array.from(table.querySelectorAll("th"));

  headerCells.forEach((headerCell) => {
    if (!headerCell.style.width) {
      headerCell.style.width = `${headerCell.offsetWidth}px`;
    }
  });
}

// Add a drag handle to a table header cell so its column can be resized.
// Input: task table element and one header cell element.
// Output: none.
function createColumnResizeHandle(table, headerCell) {
  const handle = document.createElement("span");
  handle.className = "column-resize-handle";

  handle.addEventListener("pointerdown", (event) => {
    event.preventDefault();

    const startX = event.clientX;
    const startWidth = headerCell.getBoundingClientRect().width;

    setTableColumnWidths(table);
    handle.setPointerCapture(event.pointerId);

    const onPointerMove = (moveEvent) => {
      const nextWidth = clamp(startWidth + moveEvent.clientX - startX, MIN_COLUMN_WIDTH, 1200);
      headerCell.style.width = `${nextWidth}px`;
    };

    const onPointerUp = () => {
      handle.removeEventListener("pointermove", onPointerMove);
      handle.removeEventListener("pointerup", onPointerUp);
      handle.removeEventListener("pointercancel", onPointerUp);
    };

    handle.addEventListener("pointermove", onPointerMove);
    handle.addEventListener("pointerup", onPointerUp);
    handle.addEventListener("pointercancel", onPointerUp);
  });

  headerCell.append(handle);
}

// Enhance a rendered task table with draggable column handles.
// Input: task table element.
// Output: none.
export function enhanceResizableTaskTable(table) {
  if (!table) {
    return;
  }

  const headerCells = Array.from(table.querySelectorAll("th"));

  headerCells.forEach((headerCell) => {
    createColumnResizeHandle(table, headerCell);
  });
}

// Enable drag-based resizing of the split between the left and right panels.
// Input: none.
// Output: none.
export function initializePanelDivider() {
  const layout = document.querySelector(".app-layout");
  const divider = document.getElementById("panel-divider");

  if (!layout || !divider) {
    return;
  }

  divider.addEventListener("pointerdown", (event) => {
    event.preventDefault();

    const layoutBounds = layout.getBoundingClientRect();
    divider.setPointerCapture(event.pointerId);

    const onPointerMove = (moveEvent) => {
      const nextLeftWidth = clamp(
        moveEvent.clientX - layoutBounds.left,
        MIN_LEFT_PANEL_WIDTH,
        layoutBounds.width - MIN_RIGHT_PANEL_WIDTH - divider.offsetWidth
      );

      layout.style.gridTemplateColumns = `${nextLeftWidth}px ${divider.offsetWidth}px minmax(${MIN_RIGHT_PANEL_WIDTH}px, 1fr)`;
    };

    const onPointerUp = () => {
      divider.removeEventListener("pointermove", onPointerMove);
      divider.removeEventListener("pointerup", onPointerUp);
      divider.removeEventListener("pointercancel", onPointerUp);
    };

    divider.addEventListener("pointermove", onPointerMove);
    divider.addEventListener("pointerup", onPointerUp);
    divider.addEventListener("pointercancel", onPointerUp);
  });
}
