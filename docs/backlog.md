# Backlog - Current State

## Validated for v1.0.0
- [x] Project Navigator VSTO shell opens in Microsoft Project.
- [x] The pane loads active Microsoft Project data.
- [x] Selecting a task in Microsoft Project selects it in the pane.
- [x] Selecting a task in the pane selects it in Microsoft Project when the task is visible in the active view.
- [x] VSTO ergonomics:
  - single function bar;
  - dependency level selector;
  - extra task label field selector;
  - print button;
  - zoom controls;
  - maximize/restore window control;
  - visualization area without unnecessary frame or vertical scrollbar;
  - vertical and horizontal grab-and-pan.
- [x] Office gray dark palette based on `#666666`.
- [x] Project Navigator ribbon logo.
- [x] Public license flow:
  - product code `MCPROJNAV`;
  - blocking license screen;
  - validation through the existing Cloudflare license service;
  - license validity summary at the bottom of the visualization area.
- [x] Internal license flow:
  - internal MSI has no EULA;
  - internal build uses the internal perpetual license;
  - internal perpetual mode is additionally guarded by assembly name.
- [x] MSI packaging:
  - public MSI includes EULA;
  - public MSI installs as `Mass Consultants Project Navigator`;
  - internal MSI installs as `Mass Consultants Project Navigator Internal`;
  - both MSI builds are generated from `scripts/build-msi.ps1`.
- [x] GitHub-ready repository layout:
  - canonical VSTO project at repository root;
  - embedded frontend under `WebAppSource`;
  - installer sources under `installer`;
  - build scripts under `scripts`.
- [x] Project Navigator and LBS source are prepared to share the same Office ribbon group through `mc:MassConsultantsToolsGroup`.

## Frozen version
- Pushed tag: `v1.0.0-project-navigator-msi`.
- Tagged commit is the source of truth for the validated MSI state.

## Completed administrative items
- [x] GitHub remote configured: `https://github.com/michmichyoTech/projectnavigator-addin.git`.
- [x] `master` branch and `v1.0.0-project-navigator-msi` tag pushed.
- [x] `private/` ignored so clear license-key exports are not committed.
- [x] Project Navigator license stock generated and exported:
  - 50 monthly licenses;
  - 50 semiannual licenses;
  - 50 annual licenses.

## Future work
- [ ] Rebuild and distribute the LBS MSI from the updated LBS source so both add-ins appear in the same `Mass Consultants tools` ribbon group.
- [ ] Investigate intermittent pane-to-MS Project selection only if it becomes reproducible.
- [ ] Add future functions only after branching or tagging from `v1.0.0-project-navigator-msi`, so the validated release remains recoverable.
