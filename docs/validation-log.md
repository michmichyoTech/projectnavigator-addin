# Validation log

## 2026-04-27 - VSTO-BUILD-001

Automatic validation completed.

- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.
- Verified copied frontend output:
  - `bin/Debug/WebApp/index.html`
  - `bin/Debug/WebApp/js/app.js`
  - `bin/Debug/WebApp/data/prototype-data.csv`
- Verified copied frontend contains:
  - user-facing `Print` button
  - `Extra field on task label` control
- Verified ribbon source contains:
  - group label `Mass Consultants tools`
  - button label `Project Navigator`

Remaining validation: manual test inside Microsoft Project/VSTO WebView2 shell.

## 2026-04-27 - Pane handle hardening

Automatic validation completed.

- Added defensive handling around owner-window display and docking synchronization when Microsoft Project returns a transient invalid handle.
- Prepared the Project Navigator ribbon group with shared qualified id `mc:MassConsultantsToolsGroup`.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project. For real group sharing with LBS, the LBS ribbon must use the same qualified group id.

## 2026-04-27 - Pane visibility and shared LBS ribbon group

Automatic validation completed.

- Updated `ProjectNavigatorShellForm` so a transient unavailable/minimized Microsoft Project handle no longer minimizes the pane; docking is suspended instead.
- Confirmed Project Navigator ribbon uses `xmlns:mc='urn:mass-consultants:tools'` and `idQ='mc:MassConsultantsToolsGroup'`.
- Updated the LBS reference ribbon (`tilos-full-worflow/shell-vsto/ProjectAddin/TilosRibbon.cs`) to use the same namespace and `idQ`.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project with Project Navigator, then with both Project Navigator and LBS installed to confirm the shared ribbon group.

## 2026-04-27 - Ribbon compatibility with current LBS build

Automatic validation completed.

- Reverted the temporary `idQ` change in the LBS source ribbon so LBS does not need to be rebuilt now.
- Updated Project Navigator to use `group id='TilosWorkflowGroup'` to match the current LBS ribbon XML.
- Changed the Project Navigator ribbon control from `toggleButton` to a simple open `button`, preventing Office toggle callbacks from hiding the pane immediately after opening.
- Added a short guard against hide requests within two seconds after opening the pane.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project to confirm the pane remains visible after its content loads.

## 2026-04-27 - Stable independent Project Navigator window

Automatic validation completed.

- Attempted native `CustomTaskPane`, but this Microsoft Project VSTO template does not expose `CustomTaskPanes`; reverted that approach before validation.
- Project Navigator now opens as an independent WinForms tool window without Microsoft Project owner handle, automatic docking, or docking timer activation.
- Kept Project Navigator ribbon group as `id='TilosWorkflowGroup'` to match the current LBS source without rebuilding LBS.
- Confirmed the LBS source is reverted to `id='TilosWorkflowGroup'` and has no `idQ`/`xmlns:mc` change.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project. True merged ribbon grouping still requires both add-ins to use the same `idQ`, which means rebuilding LBS later.

## 2026-04-27 - Restore exact LBS shell approach

Automatic validation completed.

- Replaced Project Navigator shell control flow with the same approach as `tilos-full-worflow`:
  - ribbon `toggleButton`
  - `getPressed`
  - owned WinForms shell window
  - `EnsureDocked`
  - docking timers
  - user close converted to `Hide()`
- Removed the intermediate independent-window and native `CustomTaskPane` attempts from the active code path.
- Kept Project Navigator-specific labels and frontend asset loading.
- Confirmed the LBS source ribbon remains `group id='TilosWorkflowGroup'` with no `idQ`/`xmlns:mc` change.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project with the same shell behavior as LBS.

## 2026-04-27 - Safe shell handle exclusion

Automatic validation completed.

- Fixed the reported crash at `ThisAddIn.cs:line 76`.
- The Project Navigator shell now keeps the LBS approach, but avoids reading `Form.Handle` unless the shell handle already exists.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project, using the rebuilt Release output if launching the installed/debug Release add-in.

## 2026-04-27 - Safe docking bounds update

Automatic validation completed.

- Fixed the reported crash at `ProjectNavigatorShellForm.cs:line 400`.
- Docking still follows the LBS approach, but `Win32Exception`, `ArgumentException`, and `InvalidOperationException` during docking synchronization now stop the docking timer instead of escaping the WinForms timer callback.
- `Bounds = dockBounds` is guarded with `try/finally` so `_applyingDockLayout` is reset even if Windows rejects the handle.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project with the rebuilt Release output.

## 2026-04-27 - Active MS Project data loading and selection sync

Automatic build validation completed. Manual VSTO validation required.

- Confirmed feasibility with the MS Project `WindowSelectionChange` event and local interop signatures:
  - the event exposes `Window`, `Selection`, and `selType`;
  - `Selection.Tasks` can provide the selected task;
  - the documented limitation is that some right-pane usage/network-diagram selections do not raise this event.
- Added dataset loading through the existing WebView2 bridge:
  - the frontend now requests `tilos-host-request-project-dataset` when it runs inside WebView2;
  - the VSTO host responds with active project tasks, WBS, summary state, dates, mapped fields, and dependency links.
- Added selection synchronization:
  - the add-in subscribes to MS Project task selection changes;
  - the host sends `project-navigator-project-task-selected` to the WebView pane;
  - the frontend selects by task ID, with Unique ID as fallback.
- Kept normal file-loading behavior available for browser/local frontend usage.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- Verified that `bin\Debug\WebApp\js\app.js` and `bin\Release\WebApp\js\app.js` contain the host dataset and selection bridge code.

Remaining validation: manual test inside Microsoft Project with a project file containing dependencies.

## 2026-04-27 - Pane to MS Project task selection

Automatic build validation completed. Manual VSTO validation required.

- Added reverse selection sync:
  - task selections made inside the Project Navigator pane post `project-navigator-select-project-task` to the VSTO host;
  - the host resolves the active project task by ID first, then Unique ID;
  - the host selects the task in Microsoft Project with `SelectTaskField(row, "Name", false)`.
- Prevented selection echo loops:
  - selections received from MS Project update the pane without sending the same selection back immediately.
- Updated `docs/current-step.md` with the manual acceptance criteria for both selection directions.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- `node --check js\app.js`: passed.
- `node --check bin\Release\WebApp\js\app.js`: passed.

Remaining validation: manual test inside Microsoft Project by clicking a task in the pane and confirming the MS Project row selection moves to that task.

## 2026-04-27 - Correct pane to Project selection target

Automatic build validation completed. Manual VSTO validation required.

- Root cause: `SelectTaskField(row, ...)` was using the task `ID` as if it were the visible row index in the active Project view.
- Replaced that behavior with `FindEx` against Project task fields:
  - first `pjTaskUniqueID`;
  - then `pjTaskID` as fallback.
- Removed the fallback that could select the wrong visible row.
- If the target task is hidden by the active Project view/filter, the add-in now logs `SelectProjectTask not visible` instead of selecting an unrelated row.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project by clicking a pane task that previously selected the wrong row.

## 2026-04-27 - VSTO ergonomic two-block layout

Automatic build and syntax validation completed. Manual VSTO validation required.

- Simplified the VSTO host UI into two visible blocks:
  - one compact functions block containing dependency level, extra field on task label, and print;
  - one visualization block containing the graph/content area.
- Hid the header, file loader, search controls, task list, divider, panel titles, and `Apply level` button in VSTO host mode.
- Kept standalone browser usage intact: file loading and search controls remain available when the frontend is not running inside the VSTO WebView2 host.
- Added immediate dependency-level application on select change.
- Kept extra-field application immediate as already wired.
- `node --check js\app.js`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Rebuild /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Rebuild /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- Verified the rebuilt Release output contains the updated `vsto-host-mode` CSS and function block markup.

Remaining validation: manual test inside Microsoft Project to confirm the simplified pane is visually correct and the two immediate controls update the graph as expected.

## 2026-04-27 - VSTO single-line functions bar with zoom

Automatic build and syntax validation completed. Manual VSTO validation required.

- Moved the existing mindmap zoom controls into the top functions block when running in VSTO host mode.
- Kept the standalone browser behavior unchanged: outside VSTO, zoom remains inside the visualization block.
- The VSTO functions line now contains dependency level, extra field, print, zoom out, zoom slider, zoom in, and fit.
- Removed the separate visualization zoom row in VSTO mode by rendering the same controls into `.function-controls-group`.
- Added cleanup for detached VSTO zoom controls when the selected-task view is cleared.
- Recorded the next ergonomics point out of scope for this step: a new dark palette based on Office gray, with main background `#666666` / `rgb(102, 102, 102)`.
- `node --check js\app.js`: passed.
- `node --check js\ui.js`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- `node --check bin\Release\WebApp\js\app.js`: passed.
- `node --check bin\Release\WebApp\js\ui.js`: passed.
- Verified the rebuilt Release output contains the VSTO zoom-control relocation code and updated CSS.

Remaining validation: manual test inside Microsoft Project to confirm the controls stay on one line and all zoom controls work from that line.

### Correction after VSTO validation feedback

- Point 1: alignement de tous les controles dans la barre de fonctions.
- Fixed the VSTO functions grid to four columns:
  - fixed dependency-level column;
  - flexible extra-field column;
  - fixed print column;
  - fixed zoom-controls column.
- Kept the zoom controls grouped as one compact column to prevent wrapping below the function bar.
- `node --check js\app.js`: passed.
- `node --check js\ui.js`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- Verified the rebuilt Release output contains the fixed four-column CSS.

### Second correction after VSTO validation feedback

- Point 1: alignement de tous les controles dans la barre de fonctions.
- Replaced the VSTO CSS grid with a table-style layout to force the four columns:
  - fixed dependency-level cell;
  - flexible extra-field cell;
  - fixed print cell;
  - fixed zoom cell.
- Added explicit field/action classes in `index.html` so the VSTO table cells can be targeted without affecting standalone mode.
- `node --check js\app.js`: passed.
- `node --check js\ui.js`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Rebuild /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- Verified `bin\Release\WebApp` contains the forced table layout and the new column classes.

### Third correction after VSTO validation feedback

- Point 1: alignement de tous les controles dans la barre de fonctions.
- Simplified the forced layout to a borderless four-column table with equal column widths.
- Kept the strict order:
  - dependency level;
  - extra field;
  - print;
  - zoom.
- Kept the newly added ribbon logo `data/logo_projnav.png` out of scope for this step and recorded it as a future ribbon task.
- `node --check js\app.js`: passed.
- `node --check js\ui.js`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- Verified `bin\Release\WebApp\styles.css` contains the borderless four-column table CSS.

### Sub-agent reviewed correction

- Point 1: alignement de tous les controles dans la barre de fonctions.
- Used three sub-agents to analyze the screenshot and current DOM/CSS.
- Converged root cause:
  - field classes were absent or attached to the wrong controls;
  - `print-action` was attached to the hidden `Apply level` wrapper instead of the real `Print` wrapper;
  - the VSTO table layout depended on dynamically injected zoom controls as direct table cells.
- Applied the robust solution recommended by the sub-agent critique:
  - created an explicit `.function-controls-table`;
  - created four stable `.function-control-cell` cells;
  - added `#mindmap-controls-slot` for the zoom cell;
  - changed `resolveMindmapControlsContainer()` to inject zoom into that stable slot;
  - kept `Apply level` outside the table and hidden in VSTO mode.
- `node --check js\app.js`: passed.
- `node --check js\ui.js`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Rebuild /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Rebuild /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- `node --check bin\Release\WebApp\js\app.js`: passed.
- `node --check bin\Release\WebApp\js\ui.js`: passed.
- Verified `bin\Release\WebApp` contains the explicit four-cell table and stable zoom slot.

## 2026-04-27 - VSTO full extra-field catalog

Automatic build and syntax validation completed. Manual VSTO validation required.

- Point 2: `Extra field on task label` doit proposer tous les champs disponibles dans le fichier/projet.
- Added a host-side task-field catalog built from MS Project task fields.
- The host dataset now exposes `availableTaskPropertyFields` separately from the lighter initially loaded `selectedTaskPropertyFields`.
- The frontend now uses `availableTaskPropertyFields` to populate the `Extra field` dropdown in VSTO mode.
- When the user chooses a field that is not loaded in `mappedFields`, the frontend requests a refreshed host dataset including that selected field.
- The refresh preserves the selected task and dependency level.
- `node --check js\app.js`: passed.
- `node --check js\ui.js`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- `node --check bin\Release\WebApp\js\app.js`: passed.
- `node --check bin\Release\WebApp\js\ui.js`: passed.
- Verified `bin\Release\WebApp\js\app.js` contains the host catalog and reload-on-field-selection code.

Remaining validation: manual test inside Microsoft Project by opening the extra-field dropdown, selecting a field that was not previously loaded, and confirming the selected task label updates.

### Follow-up note

- Manual feedback: the full extra-field catalog works.
- Intermittent regression observed: pane-to-MS Project selection sometimes propagates and sometimes does not.
- Added a small frontend state stabilization so pane-originated selection is remembered before notifying the host, and preserved pane selection takes priority during host dataset reloads.
- The intermittent selection issue is intentionally set aside until it can be reproduced consistently.

## 2026-04-27 - Sub-agent diagnosis and pane lifecycle tracing

Automatic validation completed.

- Ran two independent analysis agents:
  - one compared Project Navigator against the working Tilos shell;
  - one critiqued the previous hypotheses and identified the remaining ambiguity between ribbon toggle false, hidden WebView init failure, and host lifecycle.
- Added temporary best-effort diagnostics to `%TEMP%\ProjectNavigatorAddin-pane.log`.
- Logged pane lifecycle events:
  - ribbon `OnToggleShell`
  - `GetTogglePressed`
  - `SetProjectNavigatorShellVisible`
  - `ShowShellForm`
  - `VisibleChanged`
  - `FormClosing`
  - `HandleShown`
  - `TaskPaneHostControl.InitializeAsync`
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project, then inspect `%TEMP%\ProjectNavigatorAddin-pane.log` to identify the exact hide/close trigger.

## 2026-04-27 - Docking diagnostics

Automatic validation completed.

- Read `%TEMP%\ProjectNavigatorAddin-pane.log`; it showed:
  - no `OnToggleShell(false)`;
  - no `VisibleChanged(false)`;
  - no `FormClosing`;
  - WebView initialization completed successfully.
- Added detailed docking diagnostics:
  - synchronize start/end;
  - host handle;
  - unavailable/hidden/minimized host cases;
  - host bounds, work area, dock bounds;
  - bounds update start/end;
  - promote start/end;
  - caught docking exceptions.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project, then inspect `%TEMP%\ProjectNavigatorAddin-pane.log` again to identify whether the pane is moved, minimized, or sent behind another window.

## 2026-04-27 - Stable Project owner handle resolution

Automatic validation completed.

- Read `%TEMP%\ProjectNavigatorAddin-pane.log`; root cause identified:
  - initial owner handle was a small transient Project window (`603x102`);
  - later docking used the real Project main window (`2582x1550`);
  - the original owner handle became invalid and `Bounds = dockBounds` raised `Win32Exception`.
- Replaced `Process.MainWindowHandle`-first resolution with top-level visible process-window enumeration.
- The add-in now chooses the largest visible top-level window for the current process, excluding the shell handle, which should select the real Microsoft Project main window.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project with the rebuilt Release output.

## 2026-04-27 - Keep pane visible when host handle is unavailable

Automatic validation completed.

- Kept the LBS shell/docking architecture.
- Changed the Project Navigator docking fallback so an unavailable, hidden, minimized, or unmeasurable host handle stops docking instead of minimizing the Project Navigator pane.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Debug /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /v:minimal`: passed.

Remaining validation: manual test inside Microsoft Project with the rebuilt Release output.

## 2026-04-27 - VSTO-UX-004 pane maximize control

Automatic build validation completed. Manual functional validation is required in Microsoft Project.

- Point 3: added the native pane maximize/restore control by enabling the WinForms maximize button.
- Suspended the docking timer while the pane is maximized so the dock layout does not immediately override the maximized bounds.
- Restored the docked layout when the window is returned to normal state.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.

Remaining validation: open Project Navigator in Microsoft Project, click maximize, confirm the pane enlarges without reloading content, then restore and confirm it returns to the normal docked size.

Manual validation completed by the user: the pane maximization behavior is accepted.

## 2026-04-27 - VSTO-UX-005 visualization frame and vertical scrollbar

Automatic validation completed. Manual visual validation is required in Microsoft Project.

- Point 4: adjusted the VSTO-hosted visualization area so it uses the remaining pane height below the function bar instead of fixed viewport-height calculations.
- Removed the framed border/radius from the VSTO mindmap viewport to keep only the active visualization content inside the right block.
- Added a `mindmap-scroll-area` sized from the effective zoomed graph dimensions so fit-to-view scaling does not leave an unnecessary vertical scrollbar caused by the unscaled layout height.
- `node --check js\ui.js`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.

Remaining validation: open Project Navigator in Microsoft Project, select a task with dependencies, and confirm the visualization area no longer shows a persistent unnecessary outer vertical scrollbar while zoom, print, extra field, and selection remain usable.

Manual validation completed by the user: the visualization frame/scrollbar behavior is accepted.

## 2026-04-27 - VSTO-UX-006 vertical grab-and-pan

Automatic validation completed. Manual functional validation is required in Microsoft Project.

- Point 5: made mindmap drag panning explicit on both axes by calculating horizontal and vertical scroll limits during pointer movement.
- Prevented default pointer behavior while dragging so vertical movements are handled by the visualization viewport.
- Added viewport containment/user-select CSS to keep drag interactions inside the graph area.
- `node --check js\ui.js`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- First Release build generated the DLL but failed during VSTO Office registration with a transient Windows registry error: `Illegal operation attempted on a registry key that has been marked for deletion`.
- Second Release build with the same command: passed.

Remaining validation: open Project Navigator in Microsoft Project, zoom into a dependency graph until it exceeds the viewport, then drag horizontally and vertically. Clicking dependency cards should still select them.

Manual validation completed by the user: vertical and horizontal grab-and-pan behavior is accepted.

## 2026-04-27 - VSTO-UX-007 Office gray dark palette

Automatic validation completed. Manual visual validation is required in Microsoft Project.

- Point 6: replaced the previous dark blue/slate palette with an Office-gray dark palette.
- Set the main dark-mode page background to `#666666`.
- Updated surface, border, text, selected-row, connector, and accent variables to match the gray palette while keeping a subtle Office-blue accent.
- Replaced the hard-coded dark graph viewport background and connector-label pill background with gray equivalents.
- Confirmed the rebuilt Release WebApp contains `--color-page-background: #666666`.
- Confirmed the previous dark blue/slate values no longer appear in the rebuilt Release WebApp stylesheet.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.

Remaining validation: open Project Navigator in Microsoft Project and confirm the dark UI reads as Office gray with `#666666` as the main background, while print preview remains light.

Manual validation completed by the user: the Office gray dark palette is accepted.

## 2026-04-27 - VSTO-UX-008 ribbon Project Navigator logo and mindmap frame

Automatic validation completed. Manual visual validation is required in Microsoft Project.

- Point 7: copied `data/logo_projnav2.png` into the VSTO project.
- Updated the ribbon image loader to look for `logo_projnav2.png` instead of the old LBS logo name.
- Added `data\logo_projnav2.png` as VSTO content copied to output.
- Removed the VSTO-only right-panel padding that created an extra gray frame between the border and the mindmap canvas.
- Updated `data\logo_projnav2.png` after the user replaced the logo with a newer file under the same name.
- Added transparent-margin cropping before rendering the ribbon bitmap so the logo uses the maximum available Office large-button icon area.
- Darkened mindmap card backgrounds and button backgrounds so they remain visually distinct from the gray canvas.
- Confirmed `bin\Debug\data\logo_projnav2.png` exists.
- Confirmed `bin\Release\data\logo_projnav2.png` exists.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.

Remaining validation: open Microsoft Project, confirm the Project Navigator ribbon button displays the updated logo as large as Office allows under `Mass Consultants tools`, confirm the button still opens/closes the pane, and confirm the mindmap canvas has no extra gray frame while cards and buttons are darker than the canvas.

Manual validation completed by the user: updated ribbon logo, enlarged logo rendering, mindmap frame removal, darker mindmap cards, and darker button backgrounds are accepted.

## 2026-04-27 - VSTO-LIC-001 Project Navigator license identity

Automatic validation completed. Manual license validation remains required when a Project Navigator license key is available in the remote registry.

- Kept the same license validation endpoint and request/response contract as `tilos-full-worflow`.
- Added `LicenseProductIdentity` to centralize Project Navigator license identity.
- Set Project Navigator license product code to `MCPROJNAV`.
- Moved the default local license state folder from `%LOCALAPPDATA%\MassConsultants\MCLBS\licensing\license-state.json` to `%LOCALAPPDATA%\MassConsultants\ProjectNavigator\licensing\license-state.json`.
- Updated runtime status, persisted state, and validation request defaults to use the Project Navigator product identity.
- Kept compatibility with the copied LBS internal build define while adding support for `PROJECT_NAVIGATOR_INTERNAL_PERPETUAL_LICENSE`.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- First Release build generated the DLL but failed during VSTO Office registration with a transient Windows registry error: `Illegal operation attempted on a registry key that has been marked for deletion`.
- Second Release build with the same command: passed.

Remaining validation: create or use a license row with product code `MCPROJNAV` in the same remote license registry, enter that key from the Project Navigator license UI/bridge path, and confirm the runtime status reports a valid Project Navigator license.

## 2026-04-27 - VSTO-LIC-002 blocking license screen

Automatic validation completed. Manual VSTO validation is required.

- Created one remote Cloudflare D1 license for product `MCPROJNAV` using the existing `tilos-full-worflow` license admin script.
- License id: `lic-mcprojnav-20260427-project-navigator-valida-m9rc9v`.
- Added a Project Navigator blocking license screen copied from the Tilos flow and adapted only for product-facing text.
- The VSTO-hosted frontend now requests `tilos-host-request-license-status` before loading MS Project data.
- If the host reports a blocking license state, Project Navigator displays the license screen and does not call the project dataset loader.
- The license form validates through `tilos-host-validate-license`.
- Successful validation removes the blocking screen and continues with normal active MS Project dataset loading.
- After access is granted, the VSTO pane shows a license validity summary at the bottom of the visualization area without a box, matching the Tilos format: status, expiry date, and days remaining.
- Browser/local-file mode is not blocked because the license gate only runs when the WebView2 host bridge is available.
- Confirmed the rebuilt Release WebApp contains the license-gate markup and CSS.
- Confirmed the rebuilt Release WebApp contains the bottom `license-summary` element and CSS.
- `node --check js\app.js`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Debug /p:Platform="Any CPU" /m /v:minimal`: passed.
- `MSBuild ProjectNavigatorAddin.sln /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.

Manual validation protocol: build/open the add-in in Microsoft Project, confirm the blocking screen appears, enter the generated `MCPROJNAV` key, confirm the pane unlocks and loads the active project, and confirm the bottom of the visualization area shows the license validity duration.

Manual validation completed by the user: the blocking license screen, license activation, pane unlock, and license validity summary are accepted.

## 2026-04-27 - VSTO-MSI-001 MSI packaging with public EULA

Automatic build/packaging validation completed. Manual installer validation is required.

- Added a public WiX MSI definition for Project Navigator.
- Added an internal WiX MSI definition for Project Navigator Internal.
- Added `scripts/build-msi.ps1`, adapted from the working `tilos-full-worflow` MSI approach.
- Public MSI:
  - installs under `Program Files\Mass Consultants\Project Navigator`;
  - registers `ProjectNavigatorAddin` for Microsoft Project;
  - includes `WixUI_Minimal` and `ProjectNavigator.Public.EULA.rtf`, so the EULA screen must be accepted during install.
- Internal MSI:
  - installs under `Program Files\Mass Consultants\Project Navigator Internal`;
  - registers `ProjectNavigatorAddinInternal` for Microsoft Project;
  - does not include `WixUI_Minimal`, `WixUILicenseRtf`, or the EULA RTF.
- Added `THIRD-PARTY-NOTICES.txt` for distributed installer notices.
- `wix extension add WixToolset.UI.wixext/6.0.2 --global`: passed.
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-msi.ps1 -Flavor Public`: passed.
- Generated public MSI: `dist\ProjectNavigator-1.0.0.0.msi`.
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-msi.ps1 -Flavor Internal`: passed.
- Generated internal MSI: `dist\ProjectNavigator-Internal-1.0.0.0.msi`.

## 2026-04-27 - VSTO-LIC-MSI-003 public license flow and MSI names

Automatic build/packaging validation completed. Manual installer validation is required.

- Fixed the public/internal license split:
  - public MSI builds with explicit `PROJECT_NAVIGATOR_PUBLIC_LICENSE_SERVER`;
  - internal MSI builds with explicit `PROJECT_NAVIGATOR_INTERNAL_PERPETUAL_LICENSE`;
  - internal perpetual mode is now additionally guarded by assembly name and only activates when the assembly name ends with `Internal`.
- Verified staged assembly identities:
  - public: `ProjectNavigatorAddin`;
  - internal: `ProjectNavigatorAddinInternal`.
- Verified internal perpetual guard by reflection:
  - public staged assembly returns `False`;
  - internal staged assembly returns `True`.
- Updated installed program names:
  - public WiX product name: `Mass Consultants Project Navigator`;
  - internal WiX product name: `Mass Consultants Project Navigator Internal`.
- Confirmed the public MSI still includes the EULA UI flow through `WixUI_Minimal` and `WixUILicenseRtf`.
- Confirmed the internal MSI source still has no EULA UI flow.
- Prepared shared Office ribbon grouping:
  - Project Navigator uses `xmlns:mc='urn:mass-consultants:tools'`;
  - Project Navigator uses `group idQ='mc:MassConsultantsToolsGroup'`;
  - LBS source `shell-vsto/ProjectAddin/TilosRibbon.cs` now uses the same namespace and `idQ` for the next LBS MSI rebuild.
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-msi.ps1 -Flavor Public`: passed.
- Generated public MSI: `dist\ProjectNavigator-1.0.0.0.msi`.
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-msi.ps1 -Flavor Internal`: passed.
- Generated internal MSI: `dist\ProjectNavigator-Internal-1.0.0.0.msi`.

Manual validation protocol:

1. Uninstall existing Project Navigator public/internal builds if present.
2. Install `dist\ProjectNavigator-1.0.0.0.msi`.
3. Confirm Windows Programs shows `Mass Consultants Project Navigator`.
4. Open Microsoft Project and confirm Project Navigator shows the blocking license screen and validates through the license server.
5. Install `dist\ProjectNavigator-Internal-1.0.0.0.msi`.
6. Confirm Windows Programs shows `Mass Consultants Project Navigator Internal`.
7. Open Microsoft Project and confirm the internal add-in is not blocked by the license server.
8. After rebuilding/installing the updated LBS MSI, confirm Project Navigator and LBS buttons appear in the same `Mass Consultants tools` ribbon group.

Manual validation completed by the user:

- Public MSI shows the EULA and uses the blocking server license flow.
- Internal MSI does not show the EULA and keeps the internal perpetual license flow.
- Project Navigator internal registry residue was cleaned from the current user Office add-in keys and caches before final validation.

## 2026-04-27 - REPO-MIGRATION-001 GitHub-ready VSTO repository

Automatic validation completed.

- Copied the tested Project Navigator VSTO source tree into `project-navigator-addin - VTSO`.
- Replaced the old prototype `ProjectAddin` project with the canonical root `ProjectNavigatorAddin.csproj`.
- Kept existing repository documentation such as backlog, implementation plan, vision, prompts, and helper scripts.
- Copied MSI packaging sources:
  - `installer\ProjectNavigator.Product.wxs`
  - `installer\ProjectNavigator.Internal.Product.wxs`
  - `installer\ProjectNavigator.Public.EULA.rtf`
  - `scripts\build-msi.ps1`
- Copied the active ribbon asset `data\logo_projnav2.png`.
- Added `THIRD-PARTY-NOTICES.txt`.
- Embedded frontend build inputs under `WebAppSource`.
- Changed the default `ProjectNavigatorFrontendRoot` to `$(MSBuildThisFileDirectory)WebAppSource`, so the VSTO project no longer depends on a hard-coded external frontend folder.
- `node --check WebAppSource\js\app.js`: passed.
- `node --check WebAppSource\js\ui.js`: passed.
- Confirmed `WebAppSource\index.html`, `WebAppSource\styles.css`, `WebAppSource\js\app.js`, and `WebAppSource\data\prototype-data.csv` exist.
- `MSBuild ProjectNavigatorAddin.sln /t:Restore,Build /p:Configuration=Release /p:Platform="Any CPU" /m /v:minimal`: passed.
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-msi.ps1 -Flavor Public`: passed.
- Generated public MSI: `dist\ProjectNavigator-1.0.0.0.msi`.
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\build-msi.ps1 -Flavor Internal`: passed.
- Generated internal MSI: `dist\ProjectNavigator-Internal-1.0.0.0.msi`.

## 2026-04-27 - Session closure

Documentation closure completed.

- `docs/backlog.md` was updated to reflect the validated v1.0.0 state instead of the early bootstrap state.
- `docs/implementation-plan.md` was updated to describe the current architecture, MSI build commands, license split, ribbon sharing, release tag, and GitHub publication.
- `docs/current-step.md` remains `Validated` and records local commit/tag state.
- Project Navigator release is frozen with pushed tag `v1.0.0-project-navigator-msi`.
- Project Navigator repository is pushed to `https://github.com/michmichyoTech/projectnavigator-addin.git`.
- LBS source change for the shared ribbon group was committed and pushed separately:
  - `9e7a504 fix: share mass consultants ribbon group`

## 2026-04-27 - MCPROJNAV license stock generation

Automatic validation completed.

- Created 50 monthly `MCPROJNAV` licenses in the remote Cloudflare D1 license registry.
- Created 50 semiannual `MCPROJNAV` licenses in the remote Cloudflare D1 license registry.
- Created 50 annual `MCPROJNAV` licenses in the remote Cloudflare D1 license registry.
- Confirmed all stock licenses keep `expires_at_utc` empty before first activation, matching the LBS model where the license duration starts when the user registers the key.
- Verified the final export contains 150 rows:
  - `monthly`: 50;
  - `semiannual`: 50;
  - `annual`: 50.
- Verified there are no missing clear license keys in the export.
- Verified there are no non-empty `expires_at_utc` values in the export.
- Export file: `private\mcprojnav-stock-licenses-20260427.csv`.
- Ledger file: `private\mcprojnav-license-admin-ledger.csv`.
- `private/` is ignored by Git to avoid committing clear license keys.
