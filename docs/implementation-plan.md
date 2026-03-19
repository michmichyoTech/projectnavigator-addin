# Implementation Plan — Project-Navigator (based on docs/vision.md)

## Chosen technology
- Host: Microsoft Project VSTO Add-in (C#, .NET Framework 4.8).
- UI: Existing HTML/CSS/JS loaded in a WinForms `UserControl` via WebView2.
- Bridge: JSON messages using `WebView2.PostWebMessageAsJson` and `CoreWebView2.WebMessageReceived`.
- Deployment: ClickOnce for early testing; MSI for production distribution.

### Advantages
- Reuses the existing web app with minimal rewrite.
- Full access to MS Project COM model and events.
- Modern web rendering via Edge WebView2.

### Constraints / Risks
- WebView2 runtime required on target and dev machines.
- Office/Project bitness must match the project platform target (x86/x64).
- VSTO development requires Visual Studio 2022 with the Office workload and correct manifests.

## High-level phases and steps
1. Project bootstrap
   - Create VSTO project skeleton and folder structure.
   - Add WebView2 and Project interop references.
2. UI host
   - Implement `TaskPaneHostControl` (WinForms) with WebView2 initialization.
   - Register `CustomTaskPane` in `ThisAddIn`.
3. Bridge & Contracts
   - Define `Contracts/` DTOs and `CommandNames`.
   - Implement `WebViewBridge` (C#) and `hostBridge.js` (web).
4. Project interop
   - Implement `ProjectService`, `TaskMapper`, `ResourceMapper`.
   - Implement `EventRouter` forwarding Project events to the UI.
5. Ribbon & UX flows
   - Implement `RibbonMain` (Open/Close/Refresh).
   - Implement single lifecycle method `EnsureAdvancedViewWindowVisible`.
6. Packaging & integration
   - Embed the built WebApp files into the VSTO project or map a virtual host folder.
   - Provide a dev-mode path for iteration.
7. Sync & testing
   - Implement initial project-state sync, incremental updates on events, manual Refresh fallback.
   - Manual integration tests in MS Project; unit tests for mappers and serialization where feasible.
8. Deployment
   - Create ClickOnce publish profile for testing; produce MSI for production.

## Deliverables per phase
- Visual Studio solution and project files.
- `UI/` host control and bridge.
- `ProjectInterop/` services and event router.
- `Contracts/` DTOs and API spec.
- Packaged `WebApp/` files and deployment assets.

## Immediate next step (Step 1)
- Step 1 (Project bootstrap): create the VSTO project and folder placeholders, confirm prerequisites (WebView2 runtime, Visual Studio Office workload, Project installed with bitness), add `Microsoft.Web.WebView2` package and Project COM reference, and verify solution builds.
