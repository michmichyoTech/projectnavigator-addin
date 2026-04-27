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

## Next tasks after unblock
- [ ] Add `Microsoft.Web.WebView2` NuGet and Project COM reference in Visual Studio
- [ ] Implement `Contracts/*.cs` DTOs
- [ ] Implement `RibbonMain.cs` and wire Open/Close/Refresh to `EnsureAdvancedViewWindowVisible`

## Notes
- Current repository gap detected on 2026-04-27: `ProjectAddin/ProjectAddin.csproj` and `ProjectAddin.sln` are not present, so the next reference-configuration step is blocked until the Visual Studio project exists or is restored.
