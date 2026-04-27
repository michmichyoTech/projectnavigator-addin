# Current step

## Identifier
VSTO-LIC-MSI-003

## Objective
Ensure the public MSI uses the blocking server license flow, the internal MSI keeps the internal perpetual license, and the installed program names follow the Mass Consultants naming convention.

## Scope
- Make the MSI build script pass explicit public/internal license compile constants.
- Add a runtime guard so internal perpetual mode can only activate for the internal assembly.
- Preserve the public license screen and remote license validation flow.
- Preserve the internal no-EULA, no-server perpetual behavior.
- Rename the public installer product shown in Windows programs to `Mass Consultants Project Navigator`.
- Rename the internal installer product shown in Windows programs to `Mass Consultants Project Navigator Internal`.
- Prepare Project Navigator and LBS ribbon XML to share the same qualified Office group id after LBS is rebuilt.

## Out of scope
- Changing the remote license server or D1 data.
- Changing the EULA text.
- Changing installer signing/publishing.

## Validation type
Automatic build/packaging validation followed by manual MSI validation.

## Validation plan
1. Build the public MSI from this repository.
2. Confirm the public build output uses `ProjectNavigatorAddin` and cannot activate internal perpetual mode by assembly name.
3. Build the internal MSI from this repository.
4. Confirm the internal build output uses `ProjectNavigatorAddinInternal` and can activate internal perpetual mode.
5. Confirm public/internal MSI product names in WiX match the Mass Consultants naming convention.
6. Confirm Project Navigator and LBS ribbon XML use the same `idQ` and namespace for the Mass Consultants group.
7. Manually install both MSIs and confirm public shows the blocking license screen while internal does not.

## Acceptance criteria
- Public MSI build succeeds and uses `ProjectNavigatorAddin`.
- Public runtime cannot return `InternalPerpetual()` unless the assembly name is internal.
- Internal MSI build succeeds and uses `ProjectNavigatorAddinInternal`.
- Internal runtime remains perpetual and does not require the server.
- Windows programs list shows `Mass Consultants Project Navigator` for the public MSI.
- Windows programs list shows `Mass Consultants Project Navigator Internal` for the internal MSI.
- Project Navigator and the next rebuilt LBS add-in can appear in the same Office ribbon group through `mc:MassConsultantsToolsGroup`.

## Status
Validated

## Closure
- User validation completed.
- Project Navigator commit created locally: `afe05c8 fix: separate public and internal licensing`.
- Validated release tag created and pushed: `v1.0.0-project-navigator-msi`.
- Project Navigator repository pushed to `https://github.com/michmichyoTech/projectnavigator-addin.git`.
- LBS ribbon compatibility commit was pushed separately to `tilos-full-workflow`: `9e7a504 fix: share mass consultants ribbon group`.
- Private license exports are stored under ignored `private/` files and must not be committed.
