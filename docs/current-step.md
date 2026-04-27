# Current step

## Identifier
REPO-MIGRATION-001

## Objective
Make `project-navigator-addin - VTSO` the complete GitHub-ready Project Navigator VSTO repository.

## Scope
- Copy the tested VSTO source files from `C:\Users\yoram\source\repos\ProjectNavigatorAddin`.
- Copy the MSI installer definitions and build script.
- Copy third-party notices and active ribbon assets.
- Embed the frontend files required by the VSTO build under `WebAppSource`.
- Point the VSTO project to the embedded frontend instead of an external local path.
- Remove the obsolete prototype `ProjectAddin` folder so the repository has one canonical VSTO project.

## Out of scope
- Changing Project Navigator runtime behavior.
- Changing license validation behavior.
- Publishing or signing production installers.

## Validation type
Automatic build and packaging validation.

## Validation plan
1. Build the VSTO project from this repository.
2. Confirm the copied WebApp assets are included in the build output.
3. Build the public MSI from this repository.
4. Build the internal MSI from this repository.
5. Confirm the generated MSI files exist in this repository's `dist` folder.

## Acceptance criteria
- `ProjectNavigatorAddin.sln` opens the canonical VSTO project at repository root.
- The project no longer depends on a hard-coded external frontend path by default.
- `WebAppSource/index.html`, `WebAppSource/styles.css`, `WebAppSource/js/app.js`, and frontend data files exist.
- Public and internal MSI builds succeed from this repository.

## Status
Validated
