# Backlog - Unit tasks (current state)

## Phase 1 - Project bootstrap
- [x] Create repository folder `ProjectAddin/`
- [x] Add `ProjectAddin.csproj` placeholder and `ProjectAddin.sln` note (recorded previously, but see current gap below)
- [x] Add `ThisAddIn.cs` placeholder with initialization hooks
- [x] Add `ProjectAddin/README.md` with manual VS steps
- [x] Add `.gitignore` recommendations (advice provided)

## Blocking item
- [x] Verify prerequisites (script execution)
  - Automatic validation on 2026-04-27: PowerShell script execution works, WebView2 runtime appears available, and Microsoft Project was found as 64-bit.
  - Transcript produced at `C:\Users\yoram\AppData\Local\Temp\install-prereqs-transcript-d22d5e28-0992-4860-83bf-51a60334125d.txt`.

## Current VSTO validation task
- [ ] Validate Project Navigator inside the VSTO shell
  - `ProjectNavigatorAddin.sln` and `ProjectNavigatorAddin.csproj` use the tested Project Navigator VSTO shell pattern.
  - The Ribbon command is `Project Navigator` under `Mass Consultants tools`.
  - The WebView2 shell loads the embedded `WebAppSource` frontend into `WebApp/index.html` at build time.
  - Validation must happen in Microsoft Project because the print behavior cannot be accepted from the browser-only frontend.

## Next tasks after VSTO validation
- [ ] Wire the Project Navigator frontend to live Project data through the WebView bridge
- [ ] Adapt the license UI/contract to Project Navigator while keeping the same distribution system as `tilos-full-worflow`
- [ ] Prepare MSI distribution under `Mass Consultants tools`

## Notes
- Current repository gap detected on 2026-04-27: `ProjectAddin/ProjectAddin.csproj` and `ProjectAddin.sln` are not present, so the next reference-configuration step is blocked until the Visual Studio project exists or is restored.
- VSTO integration must embed the latest `project-navigator` frontend, not an older copy. The required frontend version includes:
  - the label extra-field option in task cards;
  - the light-theme `Print` action with landscape default;
  - the print command labeled `Print`, not `Print graph`.
- Licensing and MSI distribution must follow `tilos-full-worflow`, including installation under the `Mass Consultants tools` group.
