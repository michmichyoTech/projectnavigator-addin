# ProjectAddin — bootstrap instructions (Step 1)

This file documents the manual steps to create the VSTO Add-in project in Visual Studio 2022 and the minimal file structure expected by the implementation plan.

## Objective
Create a Visual Studio VSTO Add-in project for Microsoft Project (.NET Framework 4.8) and prepare repository placeholders for incremental implementation.

## Visual Studio steps (manual)
1. Open Visual Studio 2022.
2. Create a new project → search "VSTO" or "Office Add-in" and pick the VSTO Add-in template for Project. If a Project-specific template is unavailable, create a `Class Library (.NET Framework)` and add VSTO/Office references manually.
3. Set Target Framework to `.NET Framework 4.8`.
4. Name the project `ProjectAddin` and the solution `ProjectAddin.sln`.
5. In Solution Explorer:
   - Add folders: `UI`, `ProjectInterop`, `Contracts`, `WebApp`, `Deployment`.
   - Add placeholder files (to implement iteratively):
     - `ThisAddIn.cs`, `RibbonMain.cs`
     - `UI/TaskPaneHostControl.cs`, `UI/WebViewBridge.cs`
     - `ProjectInterop/ProjectService.cs`, `ProjectInterop/EventRouter.cs`
     - `Contracts/RequestMessage.cs`, `Contracts/ResponseMessage.cs`, `Contracts/EventMessage.cs`, `Contracts/CommandNames.cs`
     - `WebApp/index.html` (link or copy developer web app build)
6. Add NuGet packages:
   - `Microsoft.Web.WebView2`
   - Optionally `Microsoft.Office.Interop.MSProject` or add COM reference to "Microsoft Project XX.0 Object Library".
7. Configure Debug:
   - Project Properties → Debug → Start external program: point to `WINPROJ.EXE` (Project executable).
   - Typical 64-bit path: `C:\Program Files\Microsoft Office\root\Office16\WINPROJ.EXE`.
8. Build the solution and fix reference errors.

## Placeholders to commit immediately
- `ProjectAddin/.gitkeep`
- `ProjectAddin/UI/.gitkeep`
- `ProjectAddin/ProjectInterop/.gitkeep`
- `ProjectAddin/Contracts/.gitkeep`
- `ProjectAddin/WebApp/.gitkeep`
- `ProjectAddin/Deployment/.gitkeep`

## Notes
- You reported Project is 64-bit: set the project Platform target to `x64`.
- Ensure WebView2 runtime is installed (script `scripts/install-prereqs.ps1` can help).
- If working inside a OneDrive-synced folder, consider moving the repo to a local path without sync/placeholders while developing.
