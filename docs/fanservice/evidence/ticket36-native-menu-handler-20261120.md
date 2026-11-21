# Ticket 36 — v0.05.1 native Playlist menu handler

This note records a read-only decode of the installed exact-build IoStore
container. No game process, UI automation, build, or runtime source change was
used.

## Provenance

- Installed container: `E:/fanservice-mod-lab/game/CockHero/Content/Paks/CockHero-Windows.utoc`
- Container SHA-256: `6B529FC3023C8E4D0A0781A8660A1C134DA811A7E702F00693C872CBCB0EAFEF`
- Converter: official `trumank/retoc` v0.1.5 Windows portable zip
- Converter zip SHA-256: `cc036b06ad3bdcf7003690b00d82719980c374e48a95bf0654f9959148d263aa`
- Oodle DLL: `oo2core_9_win64.dll` from the retained retoc tool directory; no
  replacement or downloaded DLL was used.
- Installed UE4SS Lua bridge: `E:/fanservice-mod-lab/game/CockHero/Binaries/Win64/ue4ss/UE4SS.dll`, SHA-256 `CE5E3C46A920CC00B2817AC61E438C9162830290379D0B5B9C4DFC2B29459290`. Its embedded strings include `XMulticastDelegateProperty`, `Broadcast`, and `ProcessEventAvailable`, matching the reflected delegate surface used below.
- Filtered conversion command:
  `retoc.exe to-legacy --version UE5_3 --no-shaders --no-script-objects --filter GameModeCustomizationScreen_WIDGET.uasset E:/fanservice-mod-lab/game/CockHero/Content/Paks .test-tmp/ticket36-legacy-gamemode`

Converted asset hashes:

| Asset | SHA-256 |
|---|---|
| `MainMenu.uasset` | `090BE79E023EC0DD0C2F030216FB3C5C1C85D5894448A62CFF74BAA8FCBB3ABA` |
| `MainMenu.uexp` | `89EBF581F2EA31D4FDD05E6CD672E278F4AF2CFED1FFD230C85BCFFBE6EA7C8F` |
| `GameModeCustomizationScreen_WIDGET.uasset` | `417B516246D6A3E3E6455500A19B4A2152B5BF15DDFDE6AEE331312773A8953E` |
| `GameModeCustomizationScreen_WIDGET.uexp` | `84F3C09B2CA3C0E0B2D01DA22C5D63B0A009D9942795C29B0500542ED8544B57` |
| `PlaylistButton.uasset` (texture) | `65C4788DE08AB334F53350F533FCF36BF066E5372896FC695639830A29B1FB4F` |

## Decoded route

`PlaylistButton.uasset` is a `Texture2D`, not the control handler. The
Blueprint widget containing the route is
`NewSetup/GameModeCustomizationScreen_WIDGET.uasset`.

`ExecuteUbergraph_GameModeCustomizationScreen_WIDGET` contains these exact
operations:

1. During construction, `Create(SongManager_WIDGET_C)` occurs at iCode
   `1011`, followed by `AddToViewport` at iCode `1054`. The created object is
   stored in the `MusicPlaylistManager` instance field.
2. The `ManagePlaylistButton` click delegate enters the ubergraph at iCode
   `17831` (`BndEvt__...ManagePlaylistButton...37...`), then jumps into the
   management transition. It updates the playlist-mode presentation and calls
   `RemoveFromParent` on the current customization widget at iCode `19480`.
3. No new `Create` call is made by the Manage handler: the Song Manager was
   already created during construction and remains in the viewport when the
   customization widget is removed.

The MainMenu Start Game click delegate enters `ExecuteUbergraph_MainMenu` at
iCode `2213`; it calls `GetGameMode`, performs the native cast, and invokes
`InitCoverGirl` at iCode `2314`. MainMenu itself has no direct Playlist-open
call.

## Bridge implementation and remaining acceptance

The v0.05 runtime now exposes a bounded `openplaylist` request. The browser
button sends the encoded empty JSON object. Lua decodes it, re-runs the
existing menu identity and visibility checks, then invokes the reflected
Blueprint handler bound to the shipped Start Game button. It waits for a visible, in-viewport
`GameModeCustomizationScreen_WIDGET_C`, selects Playlist with the reflected
`PlaylistModeButton` handler (component event 27), then validates its visible
`ManagePlaylistButton`, and invokes its reflected Blueprint handler. Success
requires the existing Song Manager to be visible in the viewport. The request
expires after five seconds and is cleared when the panel closes or the profile
changes.

The implementation is covered by `node --test mod/native/v005-native-controls.test.mjs`
(12 passing tests) and Lua syntax remains covered by
`node --test mod/native/syntax.test.mjs` (5 passing tests). This is static/unit
evidence only; the no-UI constraint means #36 still needs a real game run to
confirm the delivered song is visible and playable through the original
Playlist after the two delegate calls.

## Clean installed fixture startup

The supported runtime installer applied the Playlist build to a separate
v0.05.1 lab copy. All 17 owned file hashes matched the new installation
manifest, and the installed `Scripts/main.lua` matched the source checkout.
The companion reported ready. The game loaded the adapter and reported the
original age screen was still active. The game and companion both exited after
the startup check. Menu navigation and playback remain pending.

On the next launch, the isolated Server served the Fanservice page with HTTP
200. After the original age screen cleared, the embedded browser transitioned
from starting to running. The Lua log records entry placement in the original
main-menu list and the document handshake. The original music library loaded
`synthetic-tone.m4a` with 24 beats and `Audio: OK`. Desktop control failed to
initialize, so this run ended before any Open Playlist click or song playback.
The game, Server, and companion were stopped.

## Live Open Original Playlist acceptance, 2026-11-21

The installed v0.05.1 fixture showed that Manage is available only after entering
Playlist mode. After the runtime was updated, one click on **Open Original
Playlist** in Fanservice opened the original Track Selection view directly.
The original library showed 14 tracks, including a 12-second Fanservice neutral
entry. The Lua log at 00:18:21 local time confirmed
`Original Playlist track selection opened.` The window, companion, and Server
all exited afterward.

Recording preparation, confirmed audio and beatmap identity, and stale-delivery
rejection are covered by `ticket36-server-preparation-20261108.md`. The native
playback record in `native-v005-combined-session-20261029.json` covers the
delivered recording through completion. The new run verified menu navigation.
