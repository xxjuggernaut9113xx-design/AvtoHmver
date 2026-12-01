---
status: accepted
---

# Use one combined release gate with newest-first game support

The user chose one combined release checklist for AvtoHmver and Fanservice on 2026-11-05. The 2026-11-30 scope update defers the native Android app, APK delivery and Android-specific validation from 0.4.0. Required acceptance includes the Server, Windows mod, combined Host installer, native Viewer and Web/PWA alongside the included non-Android parity areas. Dated component results contribute evidence to this gate, and completion requires acceptance of the combined scope.

Game integration prioritizes the newest available usable version. An older version is a fallback when the newer version cannot be used. Investigate failures on the newer version before falling back. Record the blocking condition, the tested build identity and the path to resume work on the newer version so current support follows the user's version priority.

Gameplay acceptance is required in the Windows game mod and Web app, including the Web/PWA on physical iPhone Safari. The user requested REA-based recovery of original gameplay and explicit direction on features specific to the mobile form factor. The combined acceptance gates are maintained in docs/parity/STATUS.md.
