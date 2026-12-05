# Ticket 60 artifact checks, 2026-11-21

The first checks used an isolated source archive from commit
`8b41b05dd1262ea5e76b9c8f88be196d0e7cc300`.

## Bundled Web assets

`node mobile/prepare-web.mjs` staged 120 files. The 117 committed static
inputs and three migration files matched byte for byte except for the two
expected script tags injected into `index.html`. All staged JavaScript
passed syntax checks. Repeated staging produced identical bytes. This
checks the assets placed in the Android WebView bundle. Installed Android
and physical device behavior still need acceptance.

SHA-256 of the manifest, with lines in relative-path order formatted as
`<sha256>  <relative path>` followed by LF, was
`d61c4faf16f692a6ffe91343abbdec632432538e517c355d417d9e43249773e3`.

Two isolated `git archive` copies of `7c52936ff6516c5160a855b52dc7b55e7ffc739f`
also staged 120 files and produced byte-identical results. All 85 staged
JavaScript files passed `node --check`. The sorted manifest SHA-256 was
`f72c942d9ce7dfd57f52e1d1973c247980d14b87708e6aa01741e2c1a9c96b0f`.
Compared with the earlier bundle, only the staged `fanservice/play.js`
and `fanservice/sw.js` changed. The installed Web and Android records
below still apply to the earlier artifacts.

On 2026-11-22, headless Edge used the packaged Server's own Web assets
without intercepting resource requests or advancing the clock. The
Server resolved five tagged entries from two synthetic videos in a
disposable library. The browser decoded video and received HTTP 206
for three of the five frozen media IDs during a normal Classic
session. At 100 strokes and 150.28 seconds, holding Finish recorded
exactly one session and one win and cleared the checkpoint. The
browser and packaged Server exited after the check.

An isolated copy of the same Server executable and tools served all
139 committed static files from `5d1d6168`. The sorted packaged-static
manifest SHA-256 was
`b952da503f17f24df59874915cc2665a83b5fe04a4b1c9750962b0ce0fc7a960`.
Headless Edge decoded the neutral media and received HTTP 206 ranges
for three of the five frozen IDs. Holding Finish at 100 strokes and
162.84 seconds recorded one session and one win, cleared the checkpoint,
and produced no page errors. The browser and Server exited. This run
verified the current static files against the retained Server executable
listed below.

A subsequent run used the rebuilt Server from `10582159` (SHA-256
`3ce956919cd834c3fa578f8126f08fa2ce0ffbe8fb1b6071d7ed22ce22df2bad`) and
the same 139 committed assets. Before gameplay, `Range: bytes=0-4`
with the correct library identity returned HTTP 206 and echoed that
identity. A different identity returned HTTP 412. Classic completed at
100 strokes and 126.56 seconds, with a win, one persisted session, and
the checkpoint cleared. Three of the five frozen media IDs returned
HTTP 206 in gameplay. No page errors occurred, and the browser and
fixture Server exited.

The same rebuilt Server and staged Web assets passed a separate offline
Classic run. All 139 staged static files matched the `10582159` source
archive byte for byte. Headless Edge used the normal Download snapshot
control to save five neutral clips and confirmed that the service worker
cached the player. The harness stopped the owned Server and verified
its loopback listener was closed. In a new tab in the same browser
profile, the cached library opened through the service worker. The
normal Play saved snapshot control opened the player, and all five
frozen members used local Blob URLs. The video decoder reported a frame
size and advancing playback time. Holding Finish settled Classic at
100 strokes and 176.91 seconds, with one saved session, one win, the
checkpoint cleared, and all five expected members. The browser and
fixture Server exited. This verifies offline playback after reopening
the Web app in the same browser profile.

## Windows native mod lifecycle

The actual runtime installer identified `v0051-hotfix-public-a8f46896`
and verified the pinned loader and CEF helper in an isolated copy of the
required game files. It installed the component from baseline
`6307b5409c2967180e2b161c144a9401eeb433af` and upgraded it to the current
source. The upgraded component changed `Scripts/bridge.js`,
`Scripts/main.lua`, and `Scripts/native-controls.js`. All 17 managed files
matched the installer manifest after the upgrade and were removed by the
normal removal command. The game identity and loader files and all four
synthetic save, profile, and retained protocol files kept their original
SHA-256 hashes. The installer retained its disabled manifest for the
protocol files it preserved. This lifecycle check did not run the game.

The same isolated fixture passed a new lifecycle check from `8b41b05d`
to `e69657bf38783aac2320169b66b6d08836980768`. It installed 17 baseline
files and upgraded to 20 managed files, with nine new or changed files.
Every managed file matched the manifest, and removal deleted all 20.
The disabled manifest remained. All 11 protected files kept their SHA-256
hashes, covering the game identity, loader, and saved-state sentinels.
The opt-in decoder was the retained exact-build helper, SHA-256
`6085bf39e8a052f946a0c3cff10ae529533db458e4e7f0912d5f3033806b9673`.
Authenticode reported both the decoder and CEF helper as unsigned.

The original-game HUD run left a 57-byte `.fanservice-video-status`
record, which the installer initially refused as unowned. With
`ad2e2981`, the same played fixture accepted upgrade, removal and
reinstall of all 20 managed files. The game identity, native saves,
companion profile, media receipts, heartbeat and HUD status file
retained their hashes across the three operations (11 protected files).
The installer suite passed all 28 tests, including verification that an
oversized HUD status record remains protected and blocks updates.

### Reproducible v0.05.1 mod archive and installed upgrade

The Windows runtime with saved-playback and reconnect notices was tested
from an extracted source archive of
`c41d6f023b9926a2dfe96254d70c6761f9b5a450`. Two independent runs of
`git archive --format=zip --output fanservice-mod-source-c41d6f02.zip c41d6f02 LICENSE mod`
produced SHA-256
`8c34a269bc8899eedd7a347d43be0d1af9c707bd08ba025902b9e364d44df4bb`.
The earlier `4389e40299c63f094e734693b44f20efc30fa9c4` archive SHA-256
was `7560ec3a85be46558651cb72263b9b21885f62634ee51403c839f2efa15e6c7b`.
The separate CEF and decoder helpers were unsigned. Their SHA-256 values
were `278ba5379ecc43c41fe3142d629a0ade0e1f447d5f2a102bf4f9f89fa7a04c86`
and `6085bf39e8a052f946a0c3cff10ae529533db458e4e7f0912d5f3033806b9673`.
The archive contains tracked mod source and the license. Installation
uses the separately acquired exact game and pinned loader archive.
[Runtime installation instructions](../../../mod/V005-RUNTIME-QUICKSTART.md)

In an isolated game tree, the normal installer installed all 20 owned
files from the earlier archive and upgraded from the newer one. Each
stage matched its installer manifest. The upgrade changed exactly
`Native/host.mjs`, `Native/video-relay.mjs`, `Scripts/main.lua`, and
`Scripts/video_session.lua`. The normal removal command deleted all 20
owned files and left the disabled ownership manifest. Eleven protected
files retained their original hashes through installation, upgrade, and
removal. They covered the game identity, loader, save, companion snapshot
and retained protocol data. The game stayed closed during this check.
The v0.05 Python suite passed 69 tests and skipped one test requiring
permission to create a Windows symlink.

A separate full original-game run used the later `c93862a3` installed
runtime with the rebuilt `10582159` Server. Classic Easy rendered live
and saved videos, displayed both in-game source notices, then finished
at Victory after 3:15 with 126 strokes, 124 XP and 17 UP. The run retained
its saved generation and released its session pin. This is full-session
evidence for the installed Windows mod during an outage and reconnect.
[Live game playback evidence](ticket31-native-video-20261121.md#fresh-profile-game-replay-with-rendered-outage-and-reconnect-notices)

Two independent `git archive --format=zip --output fanservice-mod-source-22488c20.zip 22488c20 LICENSE mod`
runs for `22488c20eeca5c1fef3b2ac46f75eaa5b3aa7bd0` produced SHA-256
`38823802fed1ab6830ceab6c8f702684964272ab99afbfaacaf9ae4973739d8c`.
The archive is staged locally at
`E:/avtohmver-build/ticket60-mod-22488c20-exact/fanservice-mod-source-22488c20.zip`.
The exact-build check initially rejected the retired lifecycle fixture
because its `.ucas` was absent. Restoring the stock archive from the
verified isolated original-game fixture satisfied the normal compatibility
check. The standard installer accepted an install from the `c93862a3`
archive (SHA-256
`fc0b48278d80da42212d23b50e20e573a87274ad482a30207588ef59feae7fa4`),
then an upgrade from `22488c20`. Both installed manifests matched
all 20 managed files. Only `Scripts/main.lua` changed on upgrade.
Removal deleted all 20 files and kept the disabled ownership record.
All 11 protected files matched their pre-install hashes. The CEF and
decoder helpers matched the hashes recorded above and were unsigned.
The game stayed closed during lifecycle verification. The same runtime
revision passed 117 native tests, 28 installer tests, and the separate
rendered original-background check.
[Rendered original background](ticket31-native-video-20261121.md#preserve-the-original-background-around-imported-media)

The release workflow now stages a Windows mod source archive and its
checksum beside the Fanservice Server artifacts when drafting a
versioned release. A local run of the exact staging commands verified
the checksum and ZIP integrity for 131 entries from `f87883b0`. The
archive contained `LICENSE` and the tracked `mod` source, including the
installer. The local run did not create a tag or start GitHub release CI.

Two independent mod ZIPs of `c9166c959c852f8d8013968c8364c22933ec2a34`
matched SHA-256
`2a2ad5741de2f7b00954e79710844baa4500d963b70ff66822d5a00fec54abf9`.
In the pinned original-game fixture, the installer upgraded from
`22488c20` to `c9166c95`, verified all 20 managed files, and removed
all 20. Only `Native/video-relay.mjs` changed. All 11 protected files
kept their original hashes. The pinned helpers remained unsigned and
the game stayed closed.

The December 2 lifecycle replay archived `7c5f167ef7b862668bd066b585b2e3ad3873fafa`
twice with `git archive --format=zip <commit> LICENSE mod`. Both ZIPs
matched SHA-256
`2f65c164b12c8db904131310e9fd498784382f4259bff6d21385a3fbcbc18662`.
The ZIP and detailed hash report are under
`E:/avtohmver-build/ticket60-mod-7c5f167e-lifecycle`.

In the isolated pinned game tree, the standard installer installed
the `c9166c95` baseline from its archive, upgraded to this archive,
then removed all 20 managed files. `Native/host.mjs` and
`Native/video-relay.mjs` changed on upgrade. The retained ownership
record was disabled, and all 11 protected files kept their SHA-256
hashes. The CEF and decoder helpers matched the previously recorded
hashes and Authenticode reported both unsigned. The game stayed
closed.

The next replay installed `7c5f167e`, upgraded to `ea597ee3`, and removed
all 20 installer-owned files. Only `Native/video-relay.mjs` changed on
upgrade. All 11 protected files retained their SHA-256 hashes. Two
independently generated `ea597ee3` archives matched SHA-256
`b7243d8edec3dff7283ffb92c1a83eb3266baeef12ffb765fd166ae1779df390`.
The archive and lifecycle report are under
`E:/avtohmver-build/ticket60-mod-ea597ee3-lifecycle`. The helper hashes
and unsigned status matched the previous replay. The game stayed closed
throughout this installer check.

All 20 files in the December 2 played fixture verified against its
own manifest. Eighteen matched the archive installation byte for byte.
`Native/video-relay.mjs` and `Scripts/video_session.lua` matched with
CRLF and LF line endings normalized. The separate layout probe was
not a managed runtime file. The clean archive's 118 native Node tests
passed. The 70 Python v0.05 tests from the same revision produced
69 passes and one permission-dependent symlink skip.
[December 2 installed gameplay evidence](ticket31-native-video-20261121.md#installed-reconnect-and-still-replay-on-december-2)

## December 2 CI and fullscreen browser replay

The initial branch dispatch at `d9c8e825` passed lockfile validation,
Clippy and the test matrix on Windows and Linux. The separate
dependency audit flagged four packages. The Linux browser job also
stopped at the old mobile item-control assertion, which expected the
hotbar before the fullscreen session started. The Windows installer
job was skipped. [Initial branch run](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/46836375458)

The patched `ea0c4b68` run passed dependency security and Linux
validation. The Windows build now depends on validation so its
installer check can run alongside browser acceptance. A release tag
still requires both jobs and the dependency audit. [Patched branch run](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/46924649419)

Locally, all 18 browser runner checks passed with the `ea0c4b68`
Web assets and test files over the retained isolated Rust fixture.
At a 568 × 320 touch viewport, the regression reproduced a center
tap opening Pause and unintentionally opening Inventory on the older
build. The same tap opened only Pause with the change. The combined
run used Edge. A separate WebKit 27.2 check passed center touch,
keyboard and assistive activation, early release, and one held
Finish. The wider WebKit HUD smoke timed out waiting for natural
Finish eligibility on both revisions. These observations cover
local browser runs with synthetic media. Physical iPhone Safari and
the stock Windows installer remain separate acceptance runs.

## Windows Server build

`cargo build --offline --locked --release -p avtohmver --bin avtohmver-server`
passed with Rust 1.98.0 on Windows x64 MSVC. The executable reported
`avtohmver-server 0.3.4`. The standard NSIS build produced both scopes.

- Server executable SHA-256 `de58e233169865167c43f0fe12d6b629a185348b59f05e312a464fdfca7a3fd6`
- Current-user installer SHA-256 `3a4b2d4cbe11b4b2d63a9d7667b7d80d519a172a4cd2c2e2b21a3e209d607541`
- All-users installer SHA-256 `425a3e82959dbacf1ee44a678a74d2897b7ff497d11175886e913a9a4dc5630d`

Both standard installers are unsigned. Their registration and lifecycle
checks require the ephemeral runner used by `smoke-server-installer.ps1`.

The rebuilt Windows Server and installers used a clean `git archive` of
`105821597adf06bf184070afef4862b5b2b9eff1` and Rust 1.98.0, Windows x64
MSVC. One `cargo build --offline --locked --release` invocation selected
the `avtohmver`, `avtohmver-desktop`, and `avtohmver-viewer` packages and
their binaries `avtohmver-server`, `AvtoHmver`, and `avtohmver-viewer`.
The standard `packaging/windows/build-server-installers.ps1` script
packaged the Server for both scopes. Its executable reported 0.3.4.

- Server executable SHA-256 `3ce956919cd834c3fa578f8126f08fa2ce0ffbe8fb1b6071d7ed22ce22df2bad`
- Current-user installer SHA-256 `edcdbc9712f1d1ddd3e637d0bb308b3074da815681ee570034dff7b9b60b463c`
- All-users installer SHA-256 `217a68dccc4eaca24b8408aac4b310ed738cabefff5e0c6cc58040705adf8e89`

Both NSIS archives passed 7-Zip integrity testing. Each extracted Server
executable matched the rebuilt binary. All 139 packaged static files in
each installer also matched the committed source, with manifest SHA-256
`b952da503f17f24df59874915cc2665a83b5fe04a4b1c9750962b0ce0fc7a960`.
Authenticode reported the binary and both installers as unsigned.
These rebuilt packages still need installed lifecycle testing.

The next Windows Server candidate was compiled from the clean
`c9166c959c852f8d8013968c8364c22933ec2a34` source ZIP with the same
locked release command and Rust 1.98.0 MSVC. Its files are staged under
`E:/avtohmver-build/ticket60-windows-c9166c95/server`.

- Server executable SHA-256 `76ca7e44ce467b8d4cab3414518a3d97b2514b1ec90df204cf6d311e0739b9a0`
- Current-user installer SHA-256 `a9fe7132f0ab30677cb1370277226300e5b8530168681bf7f469a958c2154d0b`
- All-users installer SHA-256 `c6051337b6a67102562e2ea598c9b7657ba75c4d954d57eeecfd0a0418c83f7a`

Both NSIS archives passed 7-Zip integrity testing. Each extracted binary
matched the Server executable, and its 139 static files matched the
clean source byte for byte. Authenticode reported all three files as
unsigned. The formal installed Server lifecycle remains open.

The rebuilt executable and 139 files extracted from its current-user
installer served a complete Web Classic run in headless Edge. The
browser decoded the neutral videos and recorded HTTP 206 for three
of the five frozen IDs. Holding Finish at 100 strokes and 159.61
seconds recorded exactly one completed session and one win and
cleared the checkpoint. The owned browser and Server exited.

The same extracted current-user package passed a separate offline
Web Classic run. Download snapshot saved all five clips and the
service worker cached the player. The harness stopped the owned
Server and confirmed its port was closed, then reloaded the Web app
and used Play saved snapshot. Edge decoded video from the saved
generation. At 100 strokes and 185.56 seconds, the fixture recorded
one session and one win, cleared the checkpoint, and retained all
five frozen IDs. The browser exited after the check.

The staged executable ran with disposable configuration and library
directories. `/api/system/info` reported Server `0.3.4`. Both
`/fanservice/` and `/api/fanservice/v1/capabilities` returned HTTP 200.
The fixture process and listener were stopped after the check.

`build-fanservice.py --no-shortcuts` staged the same executable and built
a separate installer and ZIP with the retained tools bundle. The isolated
verifier matched 139 packaged static files to the archived source and
verified 339 owned files during install and same-version reinstall.
Uninstall removed all 339 owned files. All five synthetic library,
configuration, profile, save, and user data sentinels survived each phase.

- Isolated installer SHA-256 `25ee383246e23e1935747ae295fb7c7b72c354387dbc9bd000607bd618a6baa1`
- Isolated ZIP SHA-256 `aafad4156bc4984202f8ef2fac371918745a80d8b6ec1472ebabce55693fcd22`

## Android debug APK

The committed source used cached dependencies with `npm ci --offline`,
Capacitor sync, and Gradle `:app:assembleDebug`. The APK identified as
`org.fanservice.viewer` version `0.3.11` (code `311`), min SDK 24 and
target SDK 36. All 120 staged Web files matched its `assets/public`
entries. `apksigner verify --min-sdk-version 24` verified APK signature
scheme v2 with the debug signer. APK SHA-256 was
`5679dd5ba84e9644e8da14552d54fceaaf88f10fa737f5162bb3182b7ff52a32`.

After the initial ART profile failure and the offline dependency miss,
`gradlew.bat --no-daemon --max-workers=1 :app:assembleRelease` completed
with the pinned local SDK and JDK 24. The unsigned APK was 6,275,934 bytes
with SHA-256
`ed3bae1434ea20bcadcde19a55de337919e6dccfb99fc9a121cd45e5b067b86b`.
Its package, version, and SDK levels match the debug artifact. ZIP
integrity and byte equality passed for all 120 staged Web assets. The two
generated Cordova files matched the debug APK. `apksigner verify` confirmed
the release APK had no valid signature. Release signing and
physical-device acceptance remain open.

The Android rebuild used a clean archive of `10582159`, `npm ci --offline`,
`node prepare-web.mjs`, `npx cap sync android`, and the cached SDK and
Gradle dependencies. Both `:app:assembleDebug` and `:app:assembleRelease`
passed with `--no-daemon --max-workers=1`. Both APKs identify
`org.fanservice.viewer`, version `0.3.11` (code `311`), min SDK 24, and
target SDK 36. `zipalign -c -v 4` passed for both. All 120 staged Web
assets matched both APKs byte for byte, with the same sorted manifest
SHA-256 `f72c942d9ce7dfd57f52e1d1973c247980d14b87708e6aa01741e2c1a9c96b0f`.

- Debug APK SHA-256 `37746e786fdd28eb1ea36383eecbda3b77d391e49de6d9ccd79bc391789bf5d5`
- Unsigned release APK SHA-256 `14db897b60c19b7ef3c79648726c183c635f6096074f0eb3fd458539ff13d5d9`

The debug signature passed APK Signature Scheme v2, with certificate
SHA-256 `60b891b9af05e07549b69fd7f1f114774366a86e338555b869f68f6a3b40c7ac`.
`apksigner` confirmed the release APK has no signature. Neither rebuilt
APK was installed in this artifact verification.

Two disposable headless API 35 boot attempts on 2026-11-28 failed to
reach `sys.boot_completed=1`. The second trial timed out after 270
seconds. It never reached `adb install` or gameplay. The emulator and
its dedicated ADB server exited. Installed acceptance for the rebuilt
APK remains open.

On 2026-11-29, a disposable API 35 retry with a 420-second boot
budget reached the package manager and installed the rebuilt debug
APK. The pulled installed APK matched `37746e786fdd28eb1ea36383eecbda3b77d391e49de6d9ccd79bc391789bf5d5`.
The app opened its local Library and started Classic with a neutral
image and video. The session reached 100 strokes and enabled Finish.
After a 1.3-second Enter hold sent through WebView DevTools, the check
timed out waiting for a finished win. Settlement and progression
persistence remain open for this artifact. The emulator and its
dedicated ADB server exited.

A second retry used the same APK and verified its installed digest.
It reached the origin migration pages. After the WebView reached the
local Library route, ADB could no longer find the app process before
the Library became ready. The touch hold never ran. The test stopped
its emulator and ADB server.

A third isolated API 35 run installed and hash-verified the same rebuilt
debug APK. Its fixture pack included an empty description as required
by the saved-pack model. Classic played the neutral local media. The
WebView reported decoded 32 × 32 video with its clock advancing, and
the neutral image reported its 192 × 64 intrinsic size. At the objective,
an Android `input swipe` held the center of the actual media surface
for 1.5 seconds. WebView recorded trusted `touch` pointer-down and
pointer-up events. Classic settled at 101 strokes and 187.55 seconds,
with one saved session, one win, and the checkpoint cleared. The harness
exited with code 0 and stopped the emulator and its ADB server. This
verifies the installed debug APK's full session on API 35. It leaves
release signing and physical-device acceptance open. The exact
artifact's in-place debug upgrade is covered below.

## Windows Host build

The `c9166c95` clean-source release build also produced Windows Host
and Viewer 0.3.4. The standard installer builder used the retained
Windows media tools and packaged both scopes. The files and
`artifacts.json` are staged under
`E:/avtohmver-build/ticket60-windows-c9166c95/desktop`.

- Host executable SHA-256 `a857dd7ea71b771cb10fa09be65b4a86b843f6c4955fd46f244a76532d8343fb`
- Host current-user installer SHA-256 `c5d4fc1361c4485772dc65f49884ec406674f6be0786e1bf7645cf0b75879bbb`
- Host all-users installer SHA-256 `52bf7eee469c151635f6b13e8a3de9a081e539dab4cb9a9db562b9eea9492d08`
- Viewer executable SHA-256 `6615a8c63ecb5960734468ea0509a940d9229a8674bab7e89cee4b0933111166`
- Viewer current-user installer SHA-256 `bffd0b398f95797d33ed4584e9de662c7516a7a90e39ffd28db31472d5fb34de`
- Viewer all-users installer SHA-256 `3b849f123559438b2a2b2e1c56ee9269cec6ae6b9110451c36065d6031d6a5ec`

All four installers passed 7-Zip archive integrity checks, and each
extracted executable matched its rebuilt binary. Authenticode
reported the executables and installers as unsigned.

For current-user lifecycle acceptance, the `10582159` installers
first installed Host and Viewer into separate isolated directories.
The `c9166c95` installers upgraded both in place. The test checked
the hashes of both binaries before and after the upgrade, the
current-user registration, and the installed Start Menu shortcuts.
Both stock uninstallers removed the installation, registration and
test shortcuts. The disposable library database, configuration,
preferences and default-path data sentinel kept their hashes. The
original Host shortcut matched its backup after restoration. Both
builds report version 0.3.4. Installed all-users lifecycle and a
version-number-changing upgrade remain open.

The exact installed `c9166c95` Host ran a 60-second Progressive
session in a separate current-user fixture. Pause held the active
clock at 00:02 across two observations. Resume advanced it, and
the native checkpoint held at 00:30 until Continue. The fixture
rendered `Distinct still.png` and reported unavailable media for a
phase without a playable match. Host showed Completed at 01:00 and
reported that session media stopped. File → Quit returned code 0.
After the stock uninstall, a read-only query found exactly one new
`native-session-v1` row with `duration_s=60`, `item_count=7` and
`ended_state=completed`. The post-session fixture files kept their
hashes through uninstall, and the original Host shortcut was restored.

The exact installed `c9166c95` Viewer validated the rebuilt Server
on the same computer's Tailnet address and played `Parity video 0.mp4`
with the bundled player. The decoded frame and clock held at 7 seconds
while paused. The +10s control moved the clock to 17 seconds while
still paused. Resume advanced the clock to 38.5 seconds, and the
player reached Finished at 40.083332 seconds. File → Quit returned
code 0. The stock uninstaller removed the Viewer and registration,
and the saved Server identity survived uninstall. The harness archived
the fixture preference, cleared it from the active profile, and closed
the owned Server and listener. This run used one physical computer.

`cargo build --offline --locked --release -p avtohmver-desktop --bin AvtoHmver`
passed with Rust 1.98.0 on Windows x64 MSVC from the same source archive.
The executable reported `AvtoHmver Host 0.3.4`, was unsigned, and had
SHA-256 `fa19334f372c89f49c1b1129c7a4d29da69e6c4d094e9b8f7c36cadb67a3a5a9`.
The release executable played the neutral 40.083-second video in its
isolated library. Playing `Distinct still.png` through the same library
selection action displayed the magenta image, showed `Stopped`, and
reset progress to `0 / 0 sec`. File → Quit exited with code 0 and the
library lock reopened exclusively. This verifies the playback fix from
the built binary. The installed session is recorded below.

On 2026-11-22, the same release executable ran a 60-second Progressive
session from its native GOON setup in the isolated library. The session
started through the button in the regular UI and reached
`Completed · cooldown · 01:00 active` automatically. The fixture
initially had no interactive sessions. A read-only SQLite query after
File → Quit returned exactly one `native-session-v1` row with
`duration_s=60` and `ended_state=completed`. The process exited with
code 0. This exercised the timed native runtime from the release
binary with rating-matched media disabled. It was separate from the
installed lifecycle check below.

## Windows Viewer build

`cargo build --locked --release -p avtohmver-viewer --bin avtohmver-viewer`
passed from the same source archive after storage was reclaimed. The
46,893,568-byte executable reported `AvtoHmver Viewer 0.3.4` and had
SHA-256 `683d48ceea1528ebb8c83783d073abc76a537f9f062f19fa7508170c9bda0d0e`.
Authenticode reported it as unsigned.

## Windows desktop installers

The same source archive's `packaging/windows/build-desktop-installers.ps1`
used the two release executables and the staged tools from
`packaging/bundles/bundles.lock`. It completed successfully and produced
four Windows 0.3.4 setup executables.

- Host current-user (146,555,216 bytes) SHA-256
  `aefd057276ef884abe1b928dbf2c5c783cca0be1fc5f1465eb3c841f9fefce39`
- Host all-users (146,552,210 bytes) SHA-256
  `0409c7934595a60129028af43dfa256d4626bcf5257f520accda6a8316294f6e`
- Viewer current-user (49,095,222 bytes) SHA-256
  `14587b9a6317ef580ea49d3682842f8e55e94798e478bb6ae20a87ec7dbecde0`
- Viewer all-users (49,091,742 bytes) SHA-256
  `2f0c841bd4bf4c3f7985e748a20af358a5da5322e5669e7129eb213ac80fa146`

Each installer passed the 7-Zip archive integrity check, and the
extracted executable matched the corresponding release binary SHA-256.
Authenticode reported all four installers as unsigned.

The rebuild from `10582159` used the same locked Cargo command recorded
for Server and `packaging/windows/build-desktop-installers.ps1` with
the retained runtime tools. Both executables reported version 0.3.4.

- Host binary SHA-256 `270da7f2a0f89502d4e732f5c1484b6b05735824a6bff56592428a7b33d9dd91`
- Host current-user installer SHA-256 `a4ceb59f0b956a46dda091dd95dec5efe2d9d67cd2392e9f97bbff29ec36e254`
- Host all-users installer SHA-256 `828fd153a97df4d3c18707af2d6a3c6ff204d8a6f22213498ef7037dba56c580`
- Viewer binary SHA-256 `dd5b3cf5573d9a6b07641260f2edb4ef5a9e8b5e3f37fa573a135bfd611a65dc`
- Viewer current-user installer SHA-256 `b0ef0dba6da548929a8a2d233a3ef84536085d67d6c436d6bee77bfe77c534f5`
- Viewer all-users installer SHA-256 `35428c8ebcf2819259169692564363a3fa9dcb3aae1398120b56a85af8df21ba`

All four new installer archives passed 7-Zip integrity testing, and
each extracted executable matched its rebuild checksum. Authenticode
reported the two binaries and four installers as unsigned.

On 2026-11-29, the rebuilt Host used the disposable native library and
played `Parity video 0.mp4`. The local player rendered the neutral video,
showed `Paused`, and held at 7.833333 seconds after settling. Resume
restored `Playing` and advanced to 14.208333 seconds. The fixture timed
out while configuring the timed-session run, before it started. The
Host process and its window closed.

A follow-up on 2026-11-29 ran the exact rebuilt Host binary directly
from its staged directory against the disposable library. Through the
native GOON controls, a Progressive session started with 60 seconds and
rating-matched media enabled. The session named `Distinct still.png`
and reached `Completed · cooldown (9s) · 84 BPM · 01:00 active` after
continuing through the native checkpoint. The UI reported that GOON
media stopped. File → Quit closed the window and returned exit code 0.
A read-only SQLite query confirmed exactly one additional
`native-session-v1` row with `duration_s=60`, `item_count=9`, and
`ended_state=completed`. This run verifies the rebuilt Host session
runtime. Installed lifecycle evidence is tracked below.

The rebuilt current-user Viewer installer placed the exact Viewer
binary verified above. Viewer validated the rebuilt Server on the same
computer's Tailnet address and streamed the 40.083-second neutral clip.
Pause showed `Paused` and held at 30.416668 seconds. The −10s control
sought to 20.416668 seconds while paused. Resume played to `Finished` at
40.083332 seconds. Closing the window left the process alive, so the
fixture stopped its owned Viewer process. The standard uninstaller
removed the binary and registration and preserved the saved Server
identity. The fixture preference was archived and removed from the
active profile. Its Server stopped and the listener closed. Physical
second-device playback and version-to-version upgrade remain open.

On 2026-11-22, the source archive's
`packaging/windows/smoke-desktop-installers.ps1` passed against the exact
current-user Host and Viewer installers above. The stock installers
installed silently, reinstalled over the same version, and uninstalled.
The shared data sentinel survived. The old Host executable and original
Start Menu shortcut were verified byte for byte after restoring the
shortcut. The temporary current-user registrations, startup entries,
installed files, and test data directory were absent after cleanup.
This run covered the current-user lifecycle with a synthetic sentinel.
The all-users lifecycle and version-to-version upgrade with real saved
data remain open.

The current-user installers from `8b41b05d` and `10582159` also passed
an upgrade between distinct build artifacts in fresh install directories.
For each edition, the harness installed the baseline, verified the
installed executable SHA-256, ran the rebuilt setup over that same
directory, and verified the new executable SHA-256, registration, and
shortcuts. Both builds declare version 0.3.4. The rebuilt uninstallers
removed their respective install directories, registry entries, and
shortcuts. At each stage, the disposable library database, configuration,
native preferences, and a sentinel under the default app-data directory
retained their SHA-256 hashes. The preexisting legacy Host shortcut was
restored and matched its backup. The test removed only its default-path
sentinel and empty data directory. This covers an upgrade between the
two named current-user artifacts. A version-number change and the
all-users lifecycle remain separate gates.

A second Host trial launched the exact rebuilt executable from the
directory installed by the current-user setup after the same in-place
artifact upgrade. The normal native controls started a 60-second
Progressive session with rating-matched fixture media. Pause held the
displayed active clock at 00:21 in two observations. Resume restored
Running and the clock advanced. The interface named `Distinct still.png`
and eventually reported `Completed · cooldown (9s) · 84 BPM · 01:00 active`.
File → Quit exited with code 0. The stock uninstaller removed the test
installation and registration and preserved the post-session fixture
file hashes. A read-only query after uninstall found exactly one new
`native-session-v1` row with `duration_s=60`, `item_count=9` and
`ended_state=completed`. The original Host shortcut was restored and
verified against its backup.

On 2026-11-23, the exact current-user Host installer above registered
version 0.3.4. The installed executable matched the release hash and
opened the isolated test library from its installed directory. Through
the normal native controls, a 60-second Progressive session displayed
`Distinct still.png` with rating-matched media enabled and reached
`Completed · cooldown · 01:00 active`. The UI reported that other
requested ratings had no playable match in this fixture. This run
observed a local image but did not observe in-session video playback.

File → Quit exited with code 0, and the current-user uninstaller
removed the fixture executable and registration. After uninstall,
the isolated database retained the prior completed session and exactly
one new `native-session-v1` row with `duration_s=60`, `item_count=10`,
and `ended_state=completed`. Checksums of the fixture's local image
and video were unchanged, the previous Host shortcut matched its
backup, and the Host and its Server listener had exited.

The exact current-user Viewer installer above installed its matching
0.3.4 executable. The installed Viewer validated the packaged Server
at this machine's own Tailnet address, opened the fixture Library, and
played the 40.083-second neutral Server video with its installed
`tools/libmpv-2.dll`. Decoded frames and the player clock advanced.
Pause held the clock at 8.166667 seconds and the button changed to
Resume, although the status text still read `Playing`. Resume advanced
the clock, the +10-second control sought forward, and at the end the
player reported `Stopped`.

The Viewer returned to its Library and File → Quit exited with code 0.
Uninstall removed the Viewer executable and registration while retaining
its saved host entry with the verified Server instance identity. That
fixture-only preference was archived and removed from the active user
profile. The fixture Server stopped. The Viewer and Server ran on the
same computer, so a physical second-device check remains open.

The shared desktop UI now displays `Paused` while otherwise-playing
media is paused. A fresh development Viewer built with
`cargo build --locked -p avtohmver-viewer --bin avtohmver-viewer`
streamed the same clip. Pause displayed `Paused` and held the clock at
9.041667 seconds. Resume displayed `Playing` and advanced the clock.
The Feed kept its error message when paused on a deliberately broken
preview. The development Viewer process was stopped after its window
closed, and the fixture Server was stopped. The installer hashes above
still identify the earlier build.

## Physical-device source reconciliation

The earlier [iPhone 17 Pro record](iphone17pro-manual-20261109.json)
documents physical Safari playback, rotation, same-file return, and
hold-to-Finish. It records a checksum for an earlier resume-fix
`play.js`, but that checksum differs from the file in the stated
`8e4aef3a` commit. The later hold-to-Finish observation records workspace
commit `2916c3e` without instrumenting Safari's loaded assets. Twenty-two
files under `static/` differ between that later commit and the rebuilt
source `10582159`. The record does not identify the current served
artifact on the phone.

The [earlier Android upgrade record](ticket57-android-upgrade-164a5743-20261109.json)
used an API 35 emulator and a debug APK from `164a5743`. Its APK hash
differs from the debug APK above. A physical-device run with the current
iPhone Web assets and a physical same-signer Android upgrade with
retained data still need acceptance.

GitHub closed #58 and #59. The retained #58 record supplies the physical
observations above. The retained #59 upgrade record identifies an
emulator and debug APK. Neither record supplies current physical-device
acceptance for this release gate.

### Current Windows Server and iPhone-shaped WebKit preflight

The archived `c9166c95` current-user Server executable served the Library
and Fanservice over both its Tailnet IP and MagicDNS name. A client on
the same Windows computer received HTTP 200 for both pages, verified a
neutral PNG byte for byte, and checked MP4 HEAD metadata plus leading
and suffix HTTP 206 responses against the original clip. The fixture
listener closed after the check.

Playwright 1.64.1 WebKit ran the same archive's Web assets in a
390 × 844 iPhone-shaped touch context with virtual time and synthetic
neutral media. Rotation cancelled an active touch hold and preserved
the portrait and landscape controls. Prejac finished. The Edge run
exercised normal and perfect timing, both Mercy choices, a restored
hold and replay, fixed-base continuation, and bank payout. It recorded
12 edges, 510 bank points, a win, and one settled session. The four
asset hashes in the Edge report match the clean archive.
The separate media-resume smoke passed same-image recovery in Edge
and WebKit and MP4 position recovery in Edge.

Twenty-two Fanservice Web files differ from the `d1468623` revision
referenced in the #58 closure. The release still needs Safari testing
from a physical iPhone on the Tailnet, including playback, rotation,
interruption recovery, and offline transfer. Android is excluded from
the current #60 acceptance criteria.

## Installed Android debug artifact

On 2026-11-22, a disposable API 35 emulator cloned from the existing
test configuration booted and accepted a fresh install of the archived
`org.fanservice.viewer` debug APK. The installed base APK, pulled with
ADB, matched SHA-256
`5679dd5ba84e9644e8da14552d54fceaaf88f10fa737f5162bb3182b7ff52a32`.
Launch completed the Android origin migration and opened the visible
local Library with its profile initialized. The gameplay driver stayed
connected to the earlier migration WebView after the activity recreated.
The corrected driver selected the current Library WebView after migration
and loaded a synthetic local pack containing an image and a video.
On a fresh install of the same debug APK, normal Classic gameplay
reached its 100-stroke objective. The driver held the enabled Finish
control through the WebView. The run ended as a win at 101 strokes and
176.85 seconds, recorded exactly one session and one win, and cleared the
in-progress checkpoint. The emulator and its dedicated ADB server exited.
This was the installed debug APK on an emulator. Release signing and
physical Android operation remain open.

The retained 0.3.10 debug APK (versionCode 310, SHA-256
`710c7139b38a6547dbd7226604396f18d86bcab14974b7d302cf57d7a7d349c9`)
and the 0.3.11 debug APK above (versionCode 311) both verified with
signer SHA-256
`60b891b9af05e07549b69fd7f1f114774366a86e338555b869f68f6a3b40c7ac`.
Dedicated API 35 emulator retries stalled during boot before either
APK could be installed for the upgrade. The signer match establishes
compatibility for the test but does not establish data retention.

A subsequent run with a cold clone of the other retained API 35 test
emulator booted and installed the exact 0.3.10 baseline. The old HTTPS
WebView opened its local library and saved a synthetic owned and enabled
pack, settings, an imported file, an offline snapshot, and its durable
pin. The candidate `adb install -r` exited unsuccessfully. The initial
harness captured only the exit code, so the cause and post-upgrade data
retention were unverified. The test closed its emulator and ADB server.

### In-place debug upgrade with retained data

On the next completed API 35 test, ADB pulled and verified the exact
0.3.10 installed base APK before seeding the existing HTTPS WebView.
The fixture created an owned and enabled local pack, saved settings,
imported a neutral image, and stored an offline snapshot under the
legacy key with a durable session pin. It also wrote a random marker
to the application's private files directory.

`adb install -r` returned `Success`. No uninstall or data clear ran
after seeding. The installed base APK matched the 0.3.11 candidate
checksum above. The package UID remained `10209` and the app-private
marker survived. The displayed package `firstInstallTime` shifted by
exactly five hours, from `2026-11-22 23:57:55` to `2026-11-23 04:57:55`.

The upgraded app staged and restored Viewer+ data and opened the
visible Library at `http://localhost` after migration from
`https://localhost`. The check verified the same library profile pack,
ownership, enablement, device binding, settings, and saved snapshot.
The current snapshot and durable session pin resolved the same
generation, and the imported and snapshot image bytes both matched
their pre-upgrade SHA-256
`0aad0fc500f42740ba1976ee01e9649164584e12e7ef672ac04bb03f013cc52c`.
The emulator and its dedicated ADB server exited. The physical
same-signer Android upgrade and release signing checks remain open.

### Current candidate upgrade trial

The retained AVD did not contain the historical 0.3.10 APK listed
above. An isolated `git archive` of `0359f716bc84d037171bb1d3334946c9128fc3c7`
built a new HTTPS-origin 0.3.10 debug baseline using `npm ci --offline`,
Capacitor sync, and `gradlew.bat --offline --no-daemon --max-workers=1
:app:assembleDebug`. Android tools verified package `org.fanservice.viewer`,
versionCode 310, and APK SHA-256
`055fb583dd05adf646bb1e4789159e191f963658f187fc9e86502e6f7a166593`.
Its signer certificate SHA-256 matches the `10582159` debug APK above.

Two API 35 trials installed this verified 0.3.10 APK, seeded fixture
data, then installed the exact `10582159` 0.3.11 APK in place. The
package UID remained `10209`, the app-private marker survived, and the
Library opened at `http://localhost`. The detailed trial verified the
same device ID, saved snapshot, durable pin, and both image hashes
(`0aad0fc500f42740ba1976ee01e9649164584e12e7ef672ac04bb03f013cc52c`).
The seeded pack and settings were missing. Both were recent WebView
localStorage writes, and both trials force-stopped the baseline before
verifying the writes across a baseline restart. The next trial must
establish that precondition before it can attribute the missing keys
to the upgrade. Both trial emulators and ADB servers exited.

The follow-up reproduced the missing pack and settings after a
force-stop and restart on 0.3.10, before installing 0.3.11. It then
reseeded the fixture, sent the app to the background, waited eight
seconds, force-stopped it, and reopened 0.3.10. That restart confirmed
the complete pack and settings, device ID, both media hashes, saved
snapshot, and durable pin. `adb install -r` then installed the exact
rebuilt 0.3.11 APK. The installed base digest matched the candidate,
UID remained `10209`, and the original app-private marker survived.
After the HTTPS-to-HTTP migration the Library opened with the same
pack, ownership, enablement, device identity, settings, snapshot and
pin. Both image hashes matched the baseline. The runner exited with
code 0 and stopped the isolated emulator and ADB server. This verifies
a version-to-version debug upgrade for the two named artifacts on
API 35. Physical-device upgrade and release signing remain open.

The same APK pair also passed an interrupted-upgrade trial on API 35.
After verifying the seeded data across a 0.3.10 restart, the harness
installed the exact 0.3.11 candidate with `adb install -r`. It observed
the app-private migration state and ran `adb shell am force-stop
org.fanservice.viewer` while the persisted phase was `exporting`. The
phase was still `exporting` after the process stopped. Relaunch opened
the HTTPS compatibility Library and reported that the prior migration
was interrupted. The original owned and enabled pack, device ID,
settings, local image, downloaded snapshot, and durable pin were usable
there, with both image hashes matching the legacy baseline. Activating
the visible Retry migration control completed the export and restore.
The HTTP Library retained all those records and the matching hashes.
The test exited with code 0 and stopped the emulator and its dedicated
ADB server.

A separate API 35 clone repeated the same verified upgrade and
force-stopped the exact candidate with its persisted phase at
`importing`. The harness confirmed that phase after the stop. It did
not measure how many writes had reached the HTTP destination. On
relaunch the HTTPS compatibility Library again reported the interruption
and retained the pack, settings, device identity, image bytes, saved
snapshot, and pin. The visible Retry control reopened the HTTP Library,
where all of those checks passed again. The runner exited with code 0
and stopped the emulator and ADB server. A quota-pressure run and a
stop after verifying partial destination writes remain separate checks.

## Installed original Windows game full session

On 2026-11-28, the disposable v0.05.1 Hotfix Public fixture prepared
the neutral video pack from the installed Fanservice panel, then
launched Classic on Easy from the original menu with a 100-stroke
objective. The original Finish control produced Victory. Results
reported 4:15, 126 strokes, a highest combo of 113, 134 XP, and 17 total
unlock points. The resulting level was 3 with 48/145 XP. Return to Menu
opened the original main menu. `PlayerSave.sav` and `ProgressionSave.sav`
changed from their in-run hashes, and `BP_CHSaveGame.sav` kept its hash.
The game, native companion, and fixture Server exited.

The November 28 run verified Finish, rewards, and the menu flow. A
controlled delay in a separate run displayed and cleared the original
HUD's “Waiting for Server video…” notice. The later full installed
session at `c93862a3` independently verified active Server video,
saved playback, live playback after reconnect, and Victory. The
source and artifact identities are recorded with each run.
[Original HUD and full installed playback evidence](ticket31-native-video-20261121.md#fresh-profile-game-replay-with-rendered-outage-and-reconnect-notices)

## Current Rust checks

With the formatting fix in `7647c8e3` and the P-HAR lint fix in
`eab9446b`, workspace formatting and strict all-target Clippy passed.
The full `avtohmver` library test binary ran 365 tests, with 355 passed
and 10 opt-in tests skipped. A separate P-HAR run passed all 11 focused
tests including the opt-in official checkpoint check. The 12 media
route tests passed, including the rebuilt Server's library identity
handshake contract. These checks precede final release acceptance.

On 2026-11-29, `cargo test --workspace --locked` exited with code 0 on
Windows at `16337df68d64e43ae798b7233f2e00c82cd9da04`, using the retained
`E:\avtohmver-curator-rs-fixed-target` directory. The desktop library
reported 85 passed and 5 ignored, including a pass for the playback
layout matrix. Viewer reported 3 passed. The worktree carried existing
uncommitted changes to `static/fanservice/play.js` and
`static/fanservice/run.js`, so this records the tested worktree and
does not establish a clean final-release build.

A clean `git archive` of `c9166c95` passed all 431 JavaScript tests,
formatting, five worker protocol tests, and verification of 63 Fanservice
assets and bundled licenses. All 139 Web files matched the previously
tested `10582159` Server bundle byte for byte. The complete clean
source ZIP SHA-256 was
`00f129f09a115232104d582ef110483d06a8b44b39ce94e5bf2054a8bcc8ddfe`.

The same clean archive passed `cargo test --workspace --locked --offline`
on Windows with exit code 0. The Server library passed 355 tests with
10 opt-in cases ignored, the desktop library passed 85 with five
ignored, and Viewer passed all three. No tests failed.

The clean archive also passed `cargo check --workspace --all-targets
--locked --offline` and `cargo clippy --workspace --all-targets
--all-features --locked --offline -- -D warnings`, both with exit
code 0.

## Server uninstall with a locked executable

GitHub Actions run [46924649419](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/46924649419)
built the standalone Windows editions and reached the stock current-user
Server smoke. The Server registered, started, served the loopback system
endpoint, and started again after reapplying the same installer. Uninstall
removed the registration, but the executable remained.

Commit `d89ddbb9` makes the uninstaller retry deleting the executable before
removing itself and the other files it needs on a retry. Both stock Server
installer variants compiled locally. An isolated NSIS test compiled the
production uninstall section with inert registration scripts and a neutral
file in place of the executable. A handle that denied deletion past the
retry bound caused the directly invoked uninstaller to exit with code 1 and
preserve the executable and uninstaller. On a second attempt through the
normal NSIS entry point, the uninstaller waited until the fixture released
the lock, then removed both files and preserved an unrelated sentinel.
The [stock Server smoke step in run 46977826175](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/46977826175/job/143825682889)
passed at `d89ddbb9` on GitHub's disposable Windows runner. It checked the
installed task target, Server HTTP startup, same-version reinstall after
a test-controlled stop, uninstall of the running instance and preservation
of the data sentinel and unrelated install-directory file. The newer
installer-controlled stop is tested separately below.

### Reinstall while the Server is running

Commit `43e40f1a` stops the registration that targets the existing Server
executable and waits for writable access before extracting a replacement.
The stock current-user smoke now requires a new Server process after
reapplying the same package while the original process is running.

Both stock NSIS variants compiled locally. Under Windows PowerShell 5.1,
the upgrade helper refused to stop a simulated registration for another
executable and stopped a matching registration in each scope. An isolated
current-user NSIS test used the production upgrade logic with simulated OS
registration and distinct 0.3.3 and 0.3.4 fixture payloads. It refused a
mismatched registration, then waited for the old file's lock to clear,
installed and registered the replacement payload, and preserved the
unrelated sentinel. The fixture did not run an actual Server or replace a
published older version.

On Windows, the same upgrade helper ran against a real scheduled task
with a unique fixture name and a harmless executable. The task started
the executable and Windows denied writable access while its image was
loaded. The helper stopped the task, cleared the process and image lock,
and left the task registration and executable bytes intact. The fixture
task was then unregistered and its process confirmed gone. This checks
the real Windows stop and lock behavior with a fixture executable.

### Package byte comparison for the reinstall change

Built both Server installers with `packaging/windows/build-server-installers.ps1`
from a clean archive of `43e40f1a`, using the standalone Windows Server
binary from GitHub Actions run `46924649419` at `ea0c4b68`. The diff between
those commits changes packaging, a browser test, and evidence files. The
Rust and Web build inputs match. Both installers passed `7z t`. The extracted
Server binary matched the downloaded binary and all 139 static files and
both PowerShell lifecycle scripts matched the clean archive byte for byte.
Windows reported `NotSigned` for all three executables.

- Standalone GitHub Actions Server SHA-256
  `8121cb737590e610d4c625ac07b9022b638129c25c42c45b9eb7c53248cd6b47`
- Locally assembled current-user installer SHA-256
  `09d3000662a3ba7d915768d6d7172048c341757e7e73c35e5a2e88dca0099704`
- Locally assembled all-users installer SHA-256
  `e950ace5f73ef4565c0414e426e2b4120b04a070554f82b6e4c87e9671992b14`

Run `46977826175` built the standalone Windows Server again at `d89ddbb9`.
Its SHA-256 was
`c46d1ef7f251ef41c658e6a858c941cb1afe59df17efda93827a4d5ae09260db`.
The two GitHub binaries were both 20,072,960 bytes. All 24 differing bytes
were in the PE/COFF timestamp, debug-directory timestamps, and CodeView
GUID. The executable code and all bytes outside those fields matched. Use
the exact hash from each run to identify the binary embedded in its installers.

### GitHub Actions run 46987637499 artifact verification

Verified both non-expired artifact downloads from [run 46987637499](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/46987637499)
at commit `650071f73dee26ef348b7c83f2153bcf88e4c6ba`. The raw GitHub
artifact ZIPs matched the byte lengths and SHA-256 digests returned by the
Actions API and passed per-entry ZIP integrity checks.

- `avtohmver-windows-installers`, artifact `15666089689`, 410,042,313 bytes,
  SHA-256 `da148eae5361b55877bad6a9ff1f00216a745a8ad61423d36df6f8504d49a493`.
- `fanservice-server-windows-packages`, artifact `15667319682`, 335,958,766
  bytes, SHA-256 `7fb3e10de2c6b6c1bc39762d9525c10881e9feb83615f4843961506fd86a4a61`.

The first artifact contained exactly six `0.3.4` installers, one per
Server, Host, and Viewer scope. Each passed `7z t` and carried the exact
binary from the separately uploaded artifact for its edition in the same
run. Both Server installers matched the clean source archive for all 139
Web files and both PowerShell lifecycle scripts. The six Host runtime
files and two Viewer DLLs matched the separately uploaded, verified runtime
artifact. All six installers carried the repository license, and the four
desktop installers matched the source icon and third-party notices.

The second artifact contained `fanservice-server.zip`,
`fanservice-server-setup.exe`, and `SHA256SUMS.txt`. Each of the 339 ZIP
files matched its counterpart extracted from the setup. The contents
matched the same-run Server binary, all 139 Web files, all six runtime
files, and the source license, presentation assets, and documentation.
The archive also contained the two generated launchers and README. Both
files listed in `SHA256SUMS.txt` matched their listed SHA-256 checksums.

Windows Authenticode reported `NotSigned` for all seven setup files,
all seven extracted uninstallers, and all three AvtoHmver binaries.
Among the packaged runtime files, only `d3dcompiler_43.dll` returned
`Valid`. Its signer was Microsoft Corporation, certificate thumbprint
`7535269B94C1FEA4A5EF6D808E371DA242F27936`. The other five runtime
executables and DLLs returned `NotSigned`. ZIP integrity was checked with
CRC and SHA-256.

SHA-256 for the verified inner packages:

- Server current-user `2f37ebf7196e1ad64acceb8c6dbe5bc2e160b7d6677307526ac0f5ca755d75ea`
- Server all-users `411a85e7448a3959d3dd0e7c0af53cbe24409d3d38fbaa8c3474bf2c4b89ca2a`
- Host current-user `69094e1fc752399b24fb24dfe9a36667c38368fdcdab92ac4d3cac5a90f4af60`
- Host all-users `63988f12c7694109976ffe742eeaa78174d30ac5024c1378067d824eb5e04f22`
- Viewer current-user `e092c87b215a0221aa740519988939bab53db48314cfa3162d507d6183bb81c6`
- Viewer all-users `99c2cd27b0854a4080973383421bf03f7b4ea4ea61152a125d6c1f239a87b4f6`
- Fanservice Server ZIP `143501a9680c87706190638c44fe6f4ab26919ee8bc99688497502aa70f1c43f`
- Fanservice Server setup `87ff638a9a7bfcef657ef1abd80076aa03031ef5a8a99329d0fa3e3a26ff223a`

The [Windows installers job](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/46987637499/job/143869033598)
passed both Server lifecycle scopes and the Host/Viewer current-user
smoke. The workflow overall failed in the separate browser economy
smoke at `tests/fanservice_economy_smoke.cjs:71`. GitHub skipped the
release job. No tag or release was published.

#### Installed Viewer playback from run 46987637499

The verified current-user Viewer installer installed the exact separately
uploaded Viewer executable. The Viewer connected through the same
Windows machine's Tailnet address to the unpacked Server from the same
run, browsed the disposable library and played a neutral color-bar MP4.
Pause stopped its position at 5.54 seconds. The +10s action moved the
paused position to 15.58 seconds, and Resume advanced it to **Finished**
at 40.08 of 40.08 seconds.

Closing the window left the Viewer process running. The fixture process
was stopped explicitly so the normal uninstall and cleanup could finish.
The installer-owned executable and registration were removed. The saved
fixture Server identity survived uninstall and was verified before fixture
preferences were removed. The Server stopped. This run verifies playback
and uninstall data preservation for that installer.

The same installed Viewer reproduced the lingering process when closed
from Library without opening media. **File → Quit** exited with code 0.
Only Host loads the keep-running-in-tray preference, so Viewer retained
the UI's default `true` and the shared close handler hid its window.
The fix limits that branch to Host. A local Windows Viewer rebuilt with
`cargo build -p avtohmver-viewer --locked --offline` connected to the same
fixture. Title-bar Close exited with code 0 from Library and again after a
four-second remote MP4 reached **Finished**. The fixture Server exited
after both checks. The rebuilt shutdown fix still needs a CI installer
replay.

The [browser job in run 46977826175](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/46977826175/job/143816606476)
passed at `d89ddbb9` using the isolated Server and browser fixtures. Its
log includes the byte-for-byte media archive round trip, the mobile
fullscreen HUD and offline recovery smoke, and the music timeline test
that stopped the earlier run. The latter exercised the restored lead-in,
pause and buffering, the final beat and control drain, and one settlement.
The job supplies automated browser evidence. Physical Safari and the
original Windows game remain separate acceptance checks.

### Host and Viewer installer payload comparison

Built the four Host and Viewer NSIS installers with
`packaging/windows/build-desktop-installers.ps1` from a clean archive of
`43e40f1a`. The standalone binaries and pinned runtimes came from GitHub
Actions run `46924649419` at `ea0c4b68`. Desktop Rust and packaging inputs
match across the two commits. All four installers passed `7z t`. Each
extracted binary matched its downloaded standalone executable. Both Host
installers contained six matching runtime files and both Viewer installers
contained two matching runtime DLLs. Authenticode reported `NotSigned` for
the standalone executables and all four installers.

- Host standalone `32bb6cec2253281de824b8b9213bdc2b1d0277b4c1aae8509a2e547852f51e4d`
- Host current-user `38ba37b771323e6dc8f73c0cc8622dec4523bb21095e2af997a33396dbfa9718`
- Host all-users `7d28878ba15ce3f07394b0cb7851247e4eba5d40b5b636f55b894542974535da`
- Viewer standalone `60952e1b80345c05324425d9cae01355f86ac1e86c2d5d6f5140600d42ca0b0f`
- Viewer current-user `1a63dc81ceeb34a3371c30b7913f7a0df457dc73bea72478fbfb020566f4e20a`
- Viewer all-users `db452759eacab27a516f23e145a9524f766dc748222692836be8d3a840c6f841`

Run `46977826175` rebuilt Host and Viewer at `d89ddbb9`. The downloaded
executables differed from run `46924649419` by 24 bytes for Host and 22
bytes for Viewer. Every differing byte belonged to the PE/COFF timestamp,
debug-directory timestamps, or CodeView GUID. All other bytes matched.

- Host from `46977826175` SHA-256
  `837ae58f1b6e3d004f62df7cec6d72f04195aa8cc66494721cd394d297c97a1f`
- Viewer from `46977826175` SHA-256
  `557572519402c1df0a7d7a687d39ac9c70be3fa3b718108cbbdadc84a12db462`

The [Host and Viewer installer smoke step in run 46977826175](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/46977826175/job/143825682889)
passed current-user install, reapplication of the same package and
removal for each edition. The script checked executable, license and
runtime presence after installation, executable removal and retention of
the user-data sentinel. It left application playback to separate tests.

### Windows CI artifact verification

Run [46977826175](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/46977826175)
completed successfully at `d89ddbb9`. The six Windows installers and the
Fanservice Server setup and ZIP were downloaded from that run. `7z t`
passed for the NSIS installers and the ZIP passed CRC verification. Each
packaged executable matched the separately uploaded binary for its edition
from the same run. The stock Server installers and both Fanservice Server
packages contained all 139 matching Web files. Six Host and Fanservice
Server runtime files and both Viewer DLLs matched the verified runtime
inputs. The Fanservice SHA-256 manifest matched both files it lists.
Authenticode reported `NotSigned` for all seven installers.

- Server current-user `5f3e4df3491d8ece9d9b914832f874ca09b08e1f4c0d7648f51c5e3c3330ee13`
- Server all-users `670e3fcb2d5eea7057c2ba26f8ee9d3f169f26de920c10ae2cc6b16954fd4175`
- Host current-user `dd459c0d8081202ce96ef7a0e5078d3f012ad76fc559090de97ba2075d275120`
- Host all-users `565b306da9873b9cfad58041e1918c3665253c172d8d3168204d318c9a49138d`
- Viewer current-user `29f6ce1a183cd15ba68975a6e771cf437bc15fccb21ba8383d56f0559c591655`
- Viewer all-users `ca71361673e8538ecd83b5dde6c0697784d556786c7c0c6fbf0091416480477a`
- Fanservice Server ZIP `3e6171840f7eb55a043a59a1e3b4ed930e4050d402eab9f15e354d35dfacd177`
- Fanservice Server setup `6e3cae1035c603b8c1d55cd98e84f041d5c7209b9a6ac56d94254ff65afc7d5d`

### Tailnet preflight with the GitHub Server build

The standalone `d89ddbb9` Server from run `46977826175` served the tested
clean Web payload and a disposable neutral library. A client on the same
PC used both the Tailnet IP and MagicDNS. Library and Fanservice returned
HTTP 200, the PNG matched the fixture bytes, and the MP4 HEAD and leading
and suffix byte ranges matched.

The existing Tailnet HTTPS route serves a different checkout's static files.
The test tried to add a temporary HTTPS port forwarding to the fixture's
Viewer-only gateway. Tailscale refused the update with HTTP 401 and asked
for Windows local administrator privileges because the existing Serve
configuration contains a filesystem path. The existing route stayed in
place, no test HTTPS route was added, and both fixture listeners closed.
Physical Safari and offline service-worker acceptance are still open.

The same fixture's local Viewer gateway served exact bytes for
`play.html`, `play.js`, `run.js`, and `sw.js`, returned the expected MP4
byte range, and denied a Host-only source write with HTTP 403 even when
the request supplied a loopback forwarded address. Both listeners closed
after the check. This verifies the intended backend for a temporary
HTTPS route.

### Installed Host timed session from run 46987637499

The current-user Host 0.3.4 installer from commit `650071f7` had SHA-256
`69094e1fc752399b24fb24dfe9a36667c38368fdcdab92ac4d3cac5a90f4af60`.
The installed executable matched the same-run Host binary
`b5c21763a87176a41ff0af364f94ac5d099ae6be7dbd7b99fd23d944f87dafea`.

With a disposable copy of the library and preferences, the installed Host
ran a 60-second Progressive session with rating-matched media enabled. It
showed `Distinct still.png` in the session and reached
`Completed · cooldown (9s) · 84 BPM · 01:00 active` without using End.
The fixture database gained one `interactive_sessions` row with
`duration_s=60`, `item_count=10`, `ended_state=completed`, and plan
`native-session-v1`. This run established automatic completion. The
separately documented pause/resume check used an earlier artifact.

File → Quit closed the Host window and process. The launcher returned an
empty child exit-code field, so the Host exit code was unverified. The
uninstaller succeeded, removed the installed executable and registry
entry, and the pre-existing Start menu shortcut was restored with an
identical SHA-256.

### Installed Viewer shutdown fix from run 47192663339

[Run 47192663339](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47192663339)
passed at `00738bdaaace99698d0aa6e5fbb2e6d59ea91460`. Both Windows and
Ubuntu validation, dependency security, the Fanservice browser suite,
the platform builds, and the Windows installer job passed. The Windows
job passed the stock Server lifecycle and preservation checks, the
all-users service lifecycle, and the package upgrade and removal checks.
GitHub skipped the release job.

The current-user Viewer installer had SHA-256
`36c627b60923801bc0fab3d46d00abe1a9e7bd17c3f9d7189f22c4de25ef1173`.
The installed executable matched the standalone Viewer from that run
(`14e493142c7af1a8cde2bb2450ff3886f110c7c55858cf404181171d7564d032`).
Windows Authenticode reported `NotSigned` for both.

Using the same PC's Tailnet IP, the installed Viewer connected to the
verified disposable `650071f7` Server fixture. The selected neutral MP4
rendered, paused at about 10.42 of 40.08 seconds, advanced to 20.42 seconds
with +10s while still paused, resumed, and reached Finished. Clicking the
title-bar Close button from the completed Player stopped the Viewer with
exit code 0. Uninstall removed the executable and registration while
retaining the saved fixture Server identity. The fixture-only preferences
were then removed and the fixture Server process and listener closed.

### Windows mod source artifact on non-release runs

Commit `9a94b60f` stages and uploads the licensed Windows mod source
archive and SHA-256 checksum on ordinary CI runs. The tagged release
job downloads that artifact from its own run. Running the workflow's
Bash packaging step locally at that commit produced
`fanservice-windows-mod-source-9a94b60f.zip`, SHA-256
`e91179d5da4fabf977dc8b534ab1413546dbf16b91abfbd517973f7173bf3379`.
The checksum matched and the archive's 131 entries passed ZIP CRC
verification. The archive held the license and the tracked `mod/`
tree, including the v0.05 installer source. All nine packaging contract
tests and all 28 v0.05 installer tests passed. The new job has local
packaging evidence.

The `windows-mod-source` job passed on non-tag
[run 47259869846](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47259869846)
at `da723695860c0449e3934197a730a44382f4a5a9`. The raw Actions artifact
ZIP matched GitHub's SHA-256
`a7a4495c737b9cd6c0231ab9b7df2b6eab634d399e92bafd790ca12748427ebe`.
It contained the source ZIP and its checksum sidecar. The inner
`fanservice-windows-mod-source-da72369.zip` matched the sidecar hash
`c35b1ab8e109fd5fdca7f13d42b35260c20c4247f58dfa6494575f7c126cebe9`.
Both ZIPs passed CRC verification. The inner ZIP named the exact Git
commit in its archive comment, and all 118 files matched a Git archive
of `LICENSE` and `mod/` with Linux line endings byte-for-byte.
The Windows-generated ZIP had a different container SHA-256.

The extracted CI archive then upgraded the isolated v0.05.1 fixture
from the `7c5f167e` mod and removed cleanly. Twenty owned payload
files were verified against their manifests and removed. Only
`Native/video-relay.mjs` changed on upgrade, and all eleven protected
fixture files retained their original hashes across install, upgrade
and removal. The separately supplied pinned CEF and decoder helpers
both reported `NotSigned` in Authenticode. The archive itself ships
source. Its game was left closed throughout the lifecycle check.

Run `47259869846` completed successfully. Both platform validations,
dependency security, Fanservice browser tests, native builds, Windows
installer checks, and the Windows mod source job passed. The Windows
job passed current-user and all-users Server lifecycle and the desktop
profile-preservation installer smoke. The tagged release job was skipped.
The same-run Viewer package also passed
[the installed Viewer shortcut check](../../parity/evidence/D-02.md).

#### Windows package contents and signatures from run 47259869846

Both downloaded package bundles from the green run matched the Actions
API byte lengths and SHA-256 digests. All six accompanying edition and
package downloads used in the check passed ZIP CRC verification.

- `avtohmver-windows-installers` (`15807988849`), 410,095,857 bytes,
  SHA-256 `71ecf9606f5aaa14d31a42084a2b0c2c67e2749e2d6f073d2ff969316db26d56`.
- `fanservice-server-windows-packages` (`15807953980`), 335,961,242 bytes,
  SHA-256 `f482cce050b093cf7d700ea67b29c06d4b86328df0a98dbafd573fc72fe17a2e`.

All six edition installers passed 7-Zip integrity checks and matched
their same-run standalone binaries and source license. Both Server
setups matched all 139 Web files and both lifecycle scripts from the
tested commit. Each Host included the six verified runtime files and
each Viewer included the two expected runtime DLLs. The supplemental
Fanservice Server setup passed 7-Zip verification and matched all 339
files in its ZIP. Its shipped SHA256SUMS passed for both the setup
(`1dffaf799d0fc77e34c91e52c99dc7fda098c610c8c42f7c2b3304cdf3dd6d1c`)
and ZIP (`76a8e96bc8f6326d2ae8c3bbe7d55cd94786e7f24bd8b6ca0b5ccf9f8b317294`).

Authenticode reported `NotSigned` for all seven setups, all seven
uninstallers, the three application binaries, and five runtime files.
The matching `d3dcompiler_43.dll` in both Host packages had a valid
Microsoft signature. The verified digests and signature results are
retained in the local `verified-windows-package-report.json`. The
release job was skipped.

#### Expanded contents and Authenticode replay for run 47259869846

The checks were replayed against the same GitHub ZIPs using the exact
run revision. All six edition installers had the expected top-level
files and directories. Host and Viewer icons and third-party notices
matched the checked-in sources. Both Server scopes carried the same
source-exact registration script at the installed and NSIS upgrade paths.
The 139 Web files and 339 Fanservice supplemental ZIP members matched
again.

Authenticode covered 55 packaged EXE and DLL entries with 25 distinct
SHA-256 hashes. It reported `NotSigned` for 50 entries, including all
seven setups, edition executables, uninstallers, and extracted NSIS
plugin DLLs. All five `Valid` entries were byte-identical copies of
Microsoft's `d3dcompiler_43.dll`, SHA-256
`4b074a3976399dc735484f5d43d04b519b7bdee8ac719d9ab8ed6bd4e6be0345`.
The report includes per-file hashes, signature status, signer and
thumbprint at
`E:/avtohmver-build/ticket60-ci-47259869846/verifier-replay-report.json`
with SHA-256
`201911ec51e1c4d9b51dd1d12ebb0c13ca8e0c0a2a5c4966569794efb7ababcc`.

## Current Windows mod source and installer replay

[Run 47299907922](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47299907922)
built the Windows mod source at `06d904aa4a819b53aa5a86e657bc5919b3d81f05`.
GitHub artifact ID was `15823318170`. The 305,344-byte outer ZIP matched
its GitHub SHA-256
`2fc6a371e13982399fc4a35f9ffa370ee0de510ed39feb9453d3a3b9811385be`.
The inner ZIP matched its published checksum
`408b2a56a619beda1ed91dc38d6ef519c2c57fa375c1ff55828cf37fbde308b5`.
Both ZIPs passed their CRC checks. All 118 files matched the exact Git
revision byte-for-byte with LF checkout normalization disabled. The
local archive used for comparison had a different container hash.

Using the standard installer against a disposable v0.05.1 game tree,
the baseline at `da723695` installed correctly. Upgrading to the exact
downloaded ZIP changed only `Native/video-relay.mjs` among the 20 owned
files. The ownership manifest matched installed bytes before and after
upgrade. All 20 owned files were removed normally, and all 11 protected
fixture files retained their hashes throughout. The two reused native
DLLs reported `NotSigned` through Authenticode. The game stayed closed.
All 119 native companion tests passed locally on the tested revision.

The artifact and lifecycle records are in
`E:/avtohmver-build/ticket60-ci-47299907922-mod/verified-mod-source.json`
and `E:/avtohmver-build/ticket60-mod-ci-47299907922-lifecycle/lifecycle.json`.

## Current Web and browser integration checks

The [Fanservice browser job](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47299907922/job/144932751432)
passed all 18 checks against the isolated fixture at
`06d904aa4a819b53aa5a86e657bc5919b3d81f05`. The Chromium job exercised
archive export and offline playback, fullscreen and rotation layouts,
interruption and Return Edge replay, synced pack updates, and native
companion protocol fixtures for both compatibility builds. The Classic
trace recorded 100 strokes, 100 feedback pulses, natural completion and
exactly one winning settlement on the browser's virtual clock. This
run uses Chromium and synthetic fixtures. Physical Safari and original-game
results are tracked in their separate device and runtime records.

Browser diagnostics artifact `15824860766` was downloaded as the raw
1,344,549-byte GitHub ZIP. It passed all ZIP CRC checks and matched
the GitHub SHA-256 `754d6f7346028735c00530e4eb4ca6aa354fc210af0acf650e071f7723427dc3`.
The retained run log and original ZIP are under
`E:/avtohmver-build/ticket60-ci-47299907922/`.

### Full Classic session after the Server stopped

On Windows, the standalone Server from the same run (artifact
`15823827844`) served the 139 Web files extracted from the exact Git
revision. The Server executable SHA-256 was
`7136f0ec48a1b14df2abced3710169220365f1a26aba10ed35b3722555098db2`.
The artifact ZIP matched GitHub's size and SHA-256 and passed ZIP CRC
verification. The executable reported `NotSigned` in Authenticode.

Using a fresh Edge context and disposable library, Download snapshot
saved all five neutral videos. The service worker cached the player.
The owned Server stopped and its port closed. A new tab then reopened
Fanservice through the service worker, used Play saved snapshot, and
decoded and advanced a video from the saved bytes. A Classic session
ran for 162.44 seconds to its 100-stroke objective. Holding Finish
recorded one completed session and one win, cleared the checkpoint and
retained the same five media IDs throughout. No page errors were
reported. The browser, Server and temporary library were cleaned up.
This verifies the offline desktop browser path with committed Web
assets alongside the Actions Server executable.

### Windows installers from run 47299907922

The [installer job](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47299907922/job/144940053821)
passed at `06d904aa4a819b53aa5a86e657bc5919b3d81f05`. It exercised
install, in-place upgrade and removal for both Server scopes and for
current-user Host and Viewer. Server's task and service checks covered
registration and listener lifecycle. The tests preserved the fixtures'
data sentinels and the Viewer's saved Host profile. All workflow jobs
passed apart from the tag-only release job, which was skipped.

Both raw ZIPs matched GitHub's byte counts and SHA-256 digests and passed
ZIP CRC verification. Artifact `15824994615` contained all six edition
setups and had SHA-256
`76ff9e5ade42ea49060bc4ab2673fbb7e9ffe5216e7c2978d635ba51547fec90`.
Artifact `15824889729` contained the Fanservice Server setup, standalone
ZIP and checksum manifest and had SHA-256
`c0635f6e2bcfe3aceed49dd13106349d62bb7d987391e98a4ded99b51e381374`.
Each edition matched its independently uploaded executable and the
expected tools, licenses and scripts. The 139 packaged Web files
matched the exact Git revision. The supplemental installer matched all
339 files in its checksum-verified standalone ZIP.

Authenticode reported `NotSigned` for 50 of the 55 inspected EXE and DLL
entries, including all setups and first-party executables. The five
`Valid` entries were byte-identical copies of Microsoft's
`d3dcompiler_43.dll`. The archived job log, ZIPs and per-file checksum
and signature report are under `.test-tmp/ticket60-ci-47299907922-windows/`.
The report SHA-256 is
`bb7e71fae1b72e28a0426e7f6a18a9f7b6ca12b2ad74c0335b82e0115116dd32`.

#### Installed Host timed session with video

The current-user Host installer from run `47299907922` had SHA-256
`967f011be97a1c0d519974f8a98c23ce98bc3a44926376c6252ff8600c7d068f`.
The installed executable matched the standalone Host SHA-256
`4b6a109b7f14bb340b9c69dcbf46249954da053325985935cc64d1c9309886cf`.
The disposable library contained five identical copies of a silent
320×560 H.264 color-bar video, rated from 1 to 5. The file SHA-256 was
`8ce60080facd0d0188bdc11885b6cea9e84b699a1a0aaf7d737949acddc02b28`.

The installed Host started a 60-second Progressive session with
rating-matched media enabled and displayed decoded, moving video frames.
Pause held the active clock at six seconds and the frame held after one
final decoded frame arrived. Resume advanced the video and clock, and
the session switched to the rating-3 video during its medium phase.
It completed at 01:00 without pressing End and stopped the video.
The database gained exactly one completed row with `duration_s=60`
and `item_count=8`. The fixture video had no audio track.

File → Quit exited with code 0, the listener closed, and uninstall
removed the app and registry entry. All five media hashes persisted,
and the prior Host shortcut was restored.

### Windows packages and browser evidence from run 47440232623

[Run 47440232623](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47440232623)
passed Windows and Linux validation, browser integration, and installer
checks at `9290273acf38e50978d78141b1184263dab8ea3d`. The two Server
scopes and current-user Host and Viewer lifecycle checks passed.
The tag-only release job was skipped.

Windows installer artifact `15899283071` and Fanservice Server artifact
`15899213474` matched GitHub's sizes and SHA-256 digests. The six edition
setups matched their standalone executables and expected files. The
139 Web assets matched the Git source, and the Fanservice Server setup
matched all 339 files in its checksum-verified standalone ZIP. All
seven setups were `NotSigned`. Of 55 inspected executable and DLL
entries, the five valid signatures were identical copies of Microsoft's
`d3dcompiler_43.dll`. The remaining 50 entries were `NotSigned`.

Browser diagnostics artifact `15898762579` also matched GitHub's size
and SHA-256 and passed ZIP CRC verification. The Classic browser
diagnostic recorded 100 strokes, 100 pulses, a natural finish, and one
winning settlement. The Windows package report is retained in
`.test-tmp/ticket60-ci-47440232623-windows/verified-windows-package-report.json`
with SHA-256 `647387a26e5d8a5eb90fe989175fde76297af74e00366eb4a0c8c24b03e44aca`.

#### Packaged playback runtime checks

Two opt-in Windows playback tests passed using the same verified
`libmpv-2.dll` bundled in run `47440232623`. The DLL SHA-256 was
`88504ee5560942a955405e99dfb5971368e4cf851321f36565bf2a667271db1b`.
The native music worker decoded a generated WAV, held its clock within
80 ms while paused, resumed without reloading, reported a missing file,
and recovered on retry. The native player decoded a software-rendered
frame from the neutral H.264 MP4 used for the installed Host session.
These checks used a local Rust test executable and the packaged DLL.
The music probe ran at zero gain and verifies the decoded clock.

#### Browser diagnostics from the Launcher candidate

[Run 47474396482](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47474396482)
passed Windows and Linux validation and the Fanservice browser job at
`5eadfb6c`. The 1,344,604-byte browser diagnostics artifact `15914130649`
matched the published SHA-256
`2c62221f9d5a7a1208db9c14c955ee1fb280a211ae0b4051e08247f5ca08c274`
and passed ZIP CRC verification. The inventory report passed. The
Classic diagnostic recorded 100 strokes and 100 pulses, a natural
finish, and exactly one completed winning session. The archived ZIP is
in `.test-tmp/launcher-ci-47474396482/`.

The same run's standalone Windows Server, Viewer, and verified tools
artifacts passed the published archive size, SHA-256 and ZIP CRC
checks. The artifact IDs and archive digests were
`15913293054` / `76c0b5279d2b6d01f9c916d26c2e56883757c667105e564d88c3865ebe462abd`
for Server, `15913139297` / `d608c866782eb46e6beaa43e517b0a8223db604eccdfff22a4ed73d704fa9bbd`
for Viewer, and `15914050880` / `5014dd05e799ee56ceff0ce3b6f725f3b7fc4b60e2cfafbc694e403f0411d73e`
for the tools. The tools archive contained the expected six files.
The standalone executable hashes were
`e639e3310c6a0a9cb9358b592edb6c27c380ff8813c0cc65c41638b460e28215`
for Server and
`26d128ce5cd37f4ac9f820d67f0a9ee5f9cc288228aca6d3bf32cbd349866af9`
for Viewer. These archives are staged under
`D:/avtohmver-parity-build/launcher-ci-47474396482` for exact
installer payload comparison.

#### Windows installer and signature replay from the Launcher candidate

The Windows installer job in [run 47474396482](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47474396482)
passed the Server and desktop lifecycle steps, including data
preservation. Both uploaded installer archives matched the published
byte lengths and SHA-256 digests and passed ZIP CRC checks.

- `avtohmver-windows-installers`, artifact `15915395931`,
  SHA-256 `d1908f41c3a101c87f41834930410eb24d2c0b6096ed0ff3090d38f50d001e23`.
  All six setups passed the extraction test. Each executable matched
  the separately uploaded same-run edition binary. The Server setups
  matched all 139 Web files and both lifecycle scripts from the source
  archive. The Host and Viewer tool files matched the verified tools archive.
- `fanservice-server-windows-packages`, artifact `15914556350`,
  SHA-256 `b9427da1fc5b91519e61101f50e149c055eda44ca760914016eea73a9044c1c8`.
  Both listed inner package digests matched `SHA256SUMS.txt`. All
  339 entries in the supplemental ZIP matched the setup's extracted
  files. Server executable, Web files, runtime tools and license matched.

Authenticode returned `NotSigned` for all seven setups and 50 of
the 55 executable or DLL entries when counting all occurrences.
The five valid signatures were packaged copies of Microsoft's
`d3dcompiler_43.dll`, thumbprint
`7535269B94C1FEA4A5EF6D808E371DA242F27936`.
The local `verifier-replay-report.json` beside the archives on D: has
SHA-256 `1c77af5012fd3f08c51343a5ed6d9c4f8676e57ee1246de6802277b73e1ef2eb`.
The [installed Launcher and Library replay](../../parity/evidence/D-01.md)
used the verified current-user Host setup from this run. The release
job was skipped.
