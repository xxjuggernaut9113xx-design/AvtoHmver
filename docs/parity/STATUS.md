# Native parity status

Current release scope (2026-10-01): Linux desktop acceptance is skipped at the user's request. Slideshow, Cock Hero player mode, and VR are excluded. Portable .chpack compatibility remains required. Version 0.4.0 is not released while the remaining acceptance gates are open.

This document is the combined release status ledger. Detailed dated observations are linked from each ID. The [permission matrix](../permissions.md) defines role authority.

Use the [shared acceptance fixture](FIXTURE.md) for generated library data and cross-edition reproduction steps.

2026-10-26 scope update: the new tactical theme requirement is skipped at the
user's request. New installs use System; saved theme choices remain intact,
including the already available optional Tactical palette. Branding, motion,
reduced-motion support, and the remaining parity work stay in scope.

2026-11-05 scope update. The user chose one combined AvtoHmver and Fanservice release checklist. Windows game mod, Web app and Android app gameplay are included. This supersedes the earlier Cock Hero player-mode exclusion for those experiences. Original-game reconstruction remains reference material. Game support prioritizes the newest usable version, with investigation and a recorded blocker before fallback. User-facing mobile behavior is defined in [the accepted mobile plan](../fanservice/MOBILE_GAMEPLAY_PLAN_20261105.md).

2026-11-30 scope update. The combined 0.4.0 release defers Android Viewer+ and the native Android app. APK build, signing, distribution, Android installation and upgrade, emulator checks, physical Android acceptance, and Android-only parity dependencies are outside this release gate. Shared Web/PWA behavior and physical iPhone Safari acceptance remain required.

H, V, and S denote intended Host, Viewer, and Server applicability (`✓`),
limited applicability (`Scoped`), or exclusion (`—`). They do not claim
completion. The service-layer column records current extraction direction.

| ID | Title | H | V | S | Service layer | Status | Blockers |
|---|---|---|---|---|---|---|---|
| [A-01](evidence/A-01.md) | Typed service boundary | ✓ | Scoped | ✓ | Shared | Partial | Remaining service extraction |
| [A-02](evidence/A-02.md) | Operation control | ✓ | Scoped | ✓ | Mixed | Partial | Blocking dialogs and latency checks |
| [A-03](evidence/A-03.md) | Typed durable models | ✓ | Scoped | ✓ | Mixed | Partial | Ad hoc JSON models |
| [A-04](evidence/A-04.md) | Lifecycle authority | ✓ | Scoped | ✓ | Shared | Partial | Remaining installed role and lifecycle checks. Host bind failure and Server lock and backup denial verified. |
| [U-01](evidence/U-01.md) | Native shell | ✓ | Scoped | ✓ | Mixed | Partial | Menus, thumbnails, Viewer checks |
| [U-02](evidence/U-02.md) | Manage destinations | ✓ | Scoped | ✓ | Mixed | Partial | Viewer and populated-library checks |
| [U-03](evidence/U-03.md) | Settings dialog | ✓ | Scoped | ✓ | Mixed | Partial | Server settings and Local Admin |
| [U-04](evidence/U-04.md) | Theme/accessibility | ✓ | Scoped | ✓ | Mixed | Partial | Focus, scaling, Viewer checks |
| [L-01](evidence/L-01.md) | Browse/hierarchy | ✓ | Scoped | ✓ | Mixed | Partial | Populated-library thumbnail and reassignment checks |
| [L-02](evidence/L-02.md) | Query/continuity | ✓ | Scoped | ✓ | Shared | Partial | Scroll restoration and filter combinations |
| [L-03](evidence/L-03.md) | Inspect/review | ✓ | Scoped | ✓ | Shared | Partial | Viewer and manual review checks |
| [L-04](evidence/L-04.md) | Tags/organization | ✓ | Scoped | ✓ | Mixed | Partial | Remaining tag and source edits |
| [L-05](evidence/L-05.md) | Bulk/file actions | ✓ | Scoped | ✓ | Mixed | Partial | Bulk action and manual checks |
| [L-06](evidence/L-06.md) | Queue actions | ✓ | Scoped | ✓ | Mixed | Partial | Queue manual checks |
| [P-01](evidence/P-01.md) | Renderer | ✓ | Scoped | ✓ | Mixed | Partial | OpenGL and interactive scaling. Installed Host and same-PC Tailnet Viewer playback verified. |
| [P-02](evidence/P-02.md) | Controls | ✓ | Scoped | ✓ | Mixed | Partial | Remaining control and connector checks. Installed Player queue, Feed and Review pause boundaries verified. |
| [P-03](evidence/P-03.md) | Queue/clips | ✓ | Scoped | ✓ | Mixed | Partial | Queue and clip manual checks |
| [P-04](evidence/P-04.md) | Remote streaming | ✓ | Scoped | ✓ | Shared | Partial | Direct MP4 navigation and secure-origin PWA device checks. Safari library playback and seeking verified on iPhone over Tailnet IP and MagicDNS. |
| [P-05](evidence/P-05.md) | Session authority | ✓ | Scoped | ✓ | Shared | Partial | Viewer and effect checks |
| [P-06](evidence/P-06.md) | Modes/cues | ✓ | Scoped | ✓ | Mixed | Partial | Portrait Wall, music and beat-map acceptance |
| [M-01](evidence/M-01.md) | Discover | ✓ | Scoped | ✓ | Shared | Partial | Live provider availability and manual checks |
| [M-02](evidence/M-02.md) | Organization/sources | ✓ | Scoped | ✓ | Shared | Partial | Source edit manual checks |
| [M-03](evidence/M-03.md) | Activity | ✓ | Scoped | ✓ | Shared | Partial | Populated activity checks |
| [M-04](evidence/M-04.md) | Import/export | ✓ | Scoped | ✓ | Shared | Partial | Remaining transfer and media-type manual checks |
| [S-01](evidence/S-01.md) | General | ✓ | Scoped | ✓ | Mixed | Partial | Remaining settings checks |
| [S-02](evidence/S-02.md) | Media/Storage | ✓ | Scoped | ✓ | Mixed | Partial | Manual storage control acceptance |
| [S-03](evidence/S-03.md) | Appearance/Playback/Automation | ✓ | Scoped | ✓ | Mixed | Partial | Advanced controls deferred |
| [S-04](evidence/S-04.md) | Local Admin | ✓ | — | ✓ | Mixed | Partial | Remaining setup rerun and maintenance controls. Backup, restore and restart verified in installed Host and CI Server builds. |
| [S-05](evidence/S-05.md) | Maintenance | ✓ | — | ✓ | Mixed | Partial | Manual maintenance and recovery checks |
| [S-06](evidence/S-06.md) | Classifier | ✓ | — | ✓ | Shared | Partial | Labeled-clip accuracy evaluation and manual controls |
| [D-01](evidence/D-01.md) | Host lifecycle | ✓ | — | — | Mixed | Partial | Installed lifecycle checks |
| [D-02](evidence/D-02.md) | Viewer lifecycle | — | ✓ | — | Mixed | Partial | Second Windows device on the Tailnet. Installed Viewer playback against a same-PC Host and Server verified. |
| [C-01](evidence/C-01.md) | Diagnostics | ✓ | Scoped | ✓ | Shared | Implemented | Linux manual check skipped |
| [C-02](evidence/C-02.md) | Bundles | ✓ | Scoped | ✓ | Mixed | Partial | Installed dependency checks |
| [C-03](evidence/C-03.md) | Installers | ✓ | Scoped | ✓ | Mixed | Partial | Installed upgrade/uninstall tests |
| [V-01](evidence/V-01.md) | Evidence ledger | ✓ | Scoped | ✓ | Mixed | Partial | Viewer and installer evidence |
| [V-02](evidence/V-02.md) | Final gates | ✓ | Scoped | ✓ | Mixed | Partial | CI and installer gates |


## Fanservice combined release gates

These gates join the included parity areas above. Each requires acceptance in its applicable editions.

- [ ] Windows game mod lifecycle and gameplay, including the relocated main-menu entry, original Unlocks controls, live pack registration, frozen membership and preserved saves. Current component evidence is in [the native checkpoint](../fanservice/NATIVE_MENU_CONTINUATION_20261104.md).
- [ ] Original-game Server media and music behavior, including live streaming, playback-clock events, pause/resume, completion and progression across the required session matrix.
- [ ] Pack definitions, explicit offline snapshots and reviewed synchronization across applicable editions, including actual-game upload, review, apply and owned snapshot playback.
- [ ] Web app original-gameplay fidelity, with build-bound recovered rules, fixtures and complete-session acceptance.
- [ ] Mobile form-factor behavior, including both orientations, holding-hand item placement, real return edges with rollback/replay, hold-to-Finish, seek restrictions, wakefulness and three-mode vibration. See [the mobile plan](../fanservice/MOBILE_GAMEPLAY_PLAN_20261105.md).
- [ ] Physical iPhone Safari acceptance for the applicable Web/PWA workflows, including interruption, offline media and provider/storage failures.
- [ ] Current Server, Windows game mod, combined Host, native Viewer and Web/PWA deliverables, with reproducible builds, checksums and installed upgrade/removal acceptance.
