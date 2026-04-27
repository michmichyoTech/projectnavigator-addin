# Current Step

- Step identifier: step-02-add-vsto-references
- Objective: Add the `Microsoft.Web.WebView2` NuGet package and the Microsoft Project COM/interop reference to the VSTO project.
- Scope:
  - Configure references for the existing `ProjectAddin` VSTO project.
  - Keep the target consistent with Microsoft Project 64-bit.
- Out of scope:
  - Ribbon implementation.
  - WebView bridge behavior.
  - Project data DTO behavior.
  - Any UI changes.
- Validation type: manual, because the step requires Visual Studio project configuration and a local build in the VSTO environment.
- Validation plan:
  1. Confirm `ProjectAddin/ProjectAddin.csproj` and `ProjectAddin.sln` exist.
  2. Add `Microsoft.Web.WebView2` via NuGet.
  3. Add the Microsoft Project COM reference or `Microsoft.Office.Interop.MSProject`.
  4. Set platform target to `x64`.
  5. Build the solution in Visual Studio.
- Acceptance criteria:
  - The solution opens in Visual Studio.
  - The VSTO project targets .NET Framework 4.8 and x64.
  - WebView2 types resolve in `TaskPaneHostControl.cs`.
  - Project interop types resolve where Project COM access is used.
  - The solution builds without missing-reference errors.
- Current status: BLOCKED.
- Blocking reason: `ProjectAddin/ProjectAddin.csproj` and `ProjectAddin.sln` are not currently present in the repository, so references cannot be configured yet.
- Required next action: create or restore the Visual Studio VSTO project files according to `ProjectAddin/README.md`, then resume this step.
