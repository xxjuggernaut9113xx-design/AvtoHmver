# Ticket 31 native video acceptance

The isolated Server resolved IDs 111 and 112 as two neutral 12-second
H.264 videos. Both had the effective `slow` and `medium` tags.
The two HTTP stream requests returned 200, and the installed pack
receipt recorded identical bytes for each payload:

| Server ID | Payload SHA-256 |
| --- | --- |
| 111 | `5fe12892033addabc9b58afa5bec4776c77b0352b24a12fb141647febde39782` |
| 112 | `77e07c073a16839618fec115de66c674b0c85462a2a7fd459eb228ab2038440c` |

The original game build was `v0051-hotfix-public-a8f46896`. Its executable
SHA-256 was `a8f46896593d8724cefb9a232db5772df48ae5731da78cfacbec82e98d040c10`.
The archive SHA-256 was
`b9e61427b152feefa22ff459f4eeab3eac49be817c5bdbfaebe50bd514defcec`.
The original Unlocks UI enabled the video pack at zero UP. The one-image
fixture pack was disabled for the run.

A normal Classic Easy session visibly rendered both patterns behind the
gameplay HUD. The native log first reported a category 3 swap to
`1_medium_parity playback_slow.mp4` with streamed playback active at
first frame 0.733 seconds. About 11 seconds later it reported a category 3
swap to `0_medium_parity playback_parity portrait_slow.mp4` and streamed
playback active at first frame 8.833 seconds. Both clips produced prepared
first-frame textures through the native preload path. After declining the
native Temptation prompt, the next draw showed the moving test pattern with
the native frame counter at 310 and video time at 10.333 seconds.

During the run, marking ID 112 missing in the isolated library changed the
next HTTP resolution to ID 111 with `missing_ids:[112]`. The active game
continued using the prepared pair. An attempted one-item replacement was
rejected while the game was running. The library flag was restored, and
the game, companion, and Server all exited.

The bridge downloaded both files before the game opened. The original decoder
read the extracted files during gameplay. Readiness at recorded first frames
was observed. Live HTTP buffering and stale responses during an in-session
network transfer still require a native integration and acceptance run.

## Exact-build HTTP seam check

A second Classic Easy run on the same executable tested the v0.04 probe's
reflected `MediaPlaybackController:PlayMediaEntry` seam. An isolated Lua
probe registered the native hook successfully. It was scoped to the two
owned, enabled fixture MP4s and would substitute their corresponding
`/api/media/{id}/stream` URLs on the loopback Server. The staged archive
SHA-256 was `a47408d287b1923b1b6057a78f7aba0324f5fcd065e247cd0e9056056fbde270`,
with the same two media payload hashes as above.

Both observed transitions logged `OnBeat:NativeDirectOpen` and
`OpenVideo` with extracted local paths. The first displayed clip 112 at
frame 22 (0.733 seconds), and the second opened clip 111 at frame 252
(8.400 seconds). The probe logged no fixture redirection. This hook did
not intercept either observed transition. HTTP support in the decoder and
in-session buffering remain unverified. The test game and Server exited,
and the fixture's previous Lua probe was restored.

## Shipped demuxer HTTP check

The exact game's `avformat-61.dll` (version `61.7.100`, SHA-256
`233cd46f0f5860c032d65d7bd124ae945470883b85e1d1bc248991fe8115a28e`)
opened a neutral MP4 through a loopback HTTP fixture using an
extensionless `/api/media/111/stream?ticket31=probe` path. The fixture
returned HTTP 206 for `bytes=0-`, `bytes=214926-`, and `bytes=48-`.
`av_read_frame` succeeded before and after an `av_seek_frame` request
to 32 seconds. The library API ran in a standalone process using the
game's shipped FFmpeg DLLs. This confirms that the shipped demuxer can
read and seek over HTTP. The game-owned media transition still needs a
way to pass the URL and report loading and buffering.

## Media-pool hook check

On the same exact build, a read-only probe registered the reflected
`CHPackStoreController:GetAllEnabledMedia` hook. An explicit Lua call
returned a table without triggering the hook callback, so it did not
establish callback coverage. An ordinary Classic Easy session reached
`OnBeat:NativeDirectOpen` and began playing fixture clip 111 locally at
frame 22 (0.733 seconds). The probe recorded no hook invocation in that
startup. This leaves the hook unproven as an entry point for either live
URL selection or outage fallback. The game and Server exited and the
previous fixture probe was restored.

## Live HTTP through the original decoder

An ordinary Classic Easy run on `v0051-hotfix-public-a8f46896` visibly
played both neutral clips over HTTP. Temporary instrumentation in the
isolated game process redirected only the two fixture filenames at the
shipped `avformat_open_input` entry point. A loopback proxy forwarded
the game requests to the packaged AvtoHmver Server from
`8b41b05dd1262ea5e76b9c8f88be196d0e7cc300`, executable SHA-256
`de58e233169865167c43f0fe12d6b629a185348b59f05e312a464fdfca7a3fd6`.

The 20 redirected opens returned success. The Server returned 23 HTTP
206 responses, including `bytes=5102-` and `bytes=670750-` for clip 111.
The game's `OnBeat:NativeDirectOpen` log reported clip 111 at frame 22
(0.733 seconds) and clip 112 at frame 272 (9.067 seconds), followed by
prepared first-frame textures on the preload path. Both distinct fixture
patterns were visible behind the live HUD. The probe only redirected
opens for entries chosen by the original game.

The reflected `SetActiveCategory` and `SwapMedia` hooks registered and
recorded no callbacks during the observed Classic transitions. The
installed runtime still needs a session-bound URL handoff and tests for
buffering and stale responses. The probe used a fixed two-clip map and
stopped after 20 redirects. Instrumentation detached, the previous Lua
probe was restored, and the game, proxy, and Server exited.

## Prepared video mapping

A live-staged archive now records the exact native media filenames and
their Server IDs in its bridge receipt. The native companion reads that
receipt only for a currently owned and enabled pack, revalidates the
frozen video IDs with the configured Server, and rejects wrong libraries,
changed profile generations, and altered stream routes. It returns the
receipt identity, preparation identity, and ordered filename map through
the existing companion transport. The preparing command does not open
media. The installed decoder consumer and live buffering acceptance
remain outstanding.

## Delayed range response during Classic gameplay

A second run with the same game and packaged Server again redirected
the two fixture filenames to their matching Server IDs. During active
Classic gameplay, the loopback proxy held one HTTP 206 response for
clip 111 (`bytes=0-`) for 2.5 seconds. The game decoder's open returned
success after 2,517 ms on a worker thread. The game-thread heartbeat
continued throughout the delay, with a maximum observed gap of 280 ms
across the interval.

At 01:11:56.944 UTC the game logged a prepared first-frame texture for
clip 111. At 01:12:19.437 UTC a later beat logged active streamed playback
for that clip. This verifies recovery from the delayed worker open in
this run. The installed runtime's decoder handoff, player-visible
buffering feedback, and rejection of stale responses remain open.
Instrumentation detached, and the game, proxy, and Server exited.

## Exact-build decoder import

The Windows x64 executable for `v0051-hotfix-public-a8f46896` has SHA-256
`a8f46896593d8724cefb9a232db5772df48ae5731da78cfacbec82e98d040c10`.
Read-only inspection of its PE import directory confirmed a direct
import of `avformat-61.dll!avformat_open_input` at IAT RVA
`0xBEEC4D8`. The recorded successful gameplay open did not depend on
the unobserved reflected menu or media callbacks. The import provides
an exact-build boundary to evaluate for the prepared filename map.
A production consumer, its authorization lifetime through gameplay,
and stale-request cancellation still need implementation and acceptance.

## Authorized decoder transport

The v0.05.1 companion can now prepare a nonce-scoped decoder command
with the exact extracted video paths and session-specific loopback URLs.
The relay accepts byte ranges only for the frozen Server IDs. It checks
the game profile, active session, configured origin, and owned and
enabled receipt before forwarding or releasing bytes. It aborts active
requests if that authorization changes. The v0.05 installer includes
the relay and accepts ownership manifests from both previous layouts.

An isolated test used the exact shipped `avformat-61.dll` and packaged
Server hashes recorded above. The decoder opened a neutral MP4 through
the companion relay, read a packet, sought to eight seconds, and read
another packet. The Server received two `bytes=0-` requests for media
111 and returned HTTP 206 for both. Removing the fixture's native
session marker prevented a later open and forwarded no additional
Server request. The companion, relay, and Server exited.

The fixture supplied the game heartbeat and invoked the shipped
decoder directly. An installed game consumer, the real gameplay
session lifecycle, and player-visible buffering still need acceptance.

## Installed decoder and session hooks

The Windows decoder helper and standalone contracts built with the
pinned v0.05.1 loader and Visual Studio Build Tools. After verifying
the executable, loader, and shipped avformat identities, the helper
checks the exact game import and accepts only prepared paths beneath
that install's extracted Fanservice packs. The contracts covered
mixed slash and case spellings of one approved path, passthrough for
other files, and interruption of an in-flight open after session clear.

The v0.05 installer upgraded the isolated original game fixture and
installed decoder SHA-256
`13742329e2dc72a29135293e3039279da8f2ff7170d225b41fd1a328f73c38fe`.
The loader, pack receipt ledger, and the three fixture saves remained
byte-identical. On launch, the current UE4SS log recorded
`Native video decoder and progression session hooks ready.` The game
fixture exited after this startup check.

The native control prepares video for the next ordinary session.
The runtime publishes the companion session marker before arming the
decoder on the original progression start callback. It clears the
route at session end or profile invalidation. Mocked Lua tests exercised
that ordering and ignored callbacks from a foreign progression object.
The startup observation verifies registration. It leaves callback
delivery, visible ordinary gameplay playback, and player-visible
buffering to be verified in a live session.

## Server library identity on native ranges

Native preparation now checks the expected library on a media HEAD
request. The relay requires the same identity on every successful
range response, so an address reused by a different library cannot
serve an identically numbered clip to the active session.

The locked Windows development Server built from the worktree had
SHA-256 `66dd644c86738ca4dd0bcc5ac5b63d46fa8753aeb940e29f34998fa679034d7d`.
It returned HTTP 412 without a range for the wrong library. The exact
shipped FFmpeg opened the neutral fixture via the relay, read a packet,
sought to eight seconds, and read another packet. Both Server requests
returned HTTP 206 with the expected library identity. Withdrawing the
session prevented the next open without forwarding it to the Server.
The isolated relay and Server exited. This was a direct decoder test.

## Original Classic run on 2026-11-28

The installed runtime at `fffa9936` used the decoder and development
Server checksums recorded above. The Fanservice panel confirmed that
the neutral video pack was prepared, and the original game displayed
both neutral clips during an ordinary Classic Easy session. The game
log recorded `NativeDirectOpen` for the extracted MP4 filenames. The
companion heartbeat had no `video_session` during gameplay, and the
UE4SS log confirmed hook registration without recording decoder
activation. These observations leave the Server origin of playback
unverified in the original game. Finish, rewards, and Return to Menu
completed, and the fixture game, helper, and Server exited.

## Saved-video outage and reconnect transport (#33)

With the same development Server and shipped avformat DLL, a disposable
companion downloaded and pinned two neutral clips. FFmpeg opened a clip,
read a packet, sought to eight seconds, and read another packet on each
of three consecutive decoder URLs. The first used the Server. After the
Server stopped, the second read the pinned snapshot and made no additional
upstream requests. After restart with the same library identity, the
third used the Server again. The four live byte-range requests returned
206. Withdrawing the native heartbeat session returned 410, then 404 on
the revoked URL. The relay and fixture Server listeners closed.

This transport test supplied the `/open/` sequence explicitly to the
shipped FFmpeg DLL. The decoder helper's sequence generation passed the
C++ contract test. The native default pack and reconnect notice still
need original-game acceptance.

## Original game Server playback with gameplay HUD detection

The second 2026-11-28 run used the installed runtime from `887ba892`,
original executable SHA-256
`a8f46896593d8724cefb9a232db5772df48ae5731da78cfacbec82e98d040c10`,
and decoder helper SHA-256
`6085bf39e8a052f946a0c3cff10ae529533db458e4e7f0912d5f3033806b9673`.
The Server and avformat DLL matched the checksums in the earlier range
test. The native panel prepared the same two-member neutral pack before
Classic Easy started from the original menu.

The companion heartbeat published the active session at 03:26:07 local
time. The first accepted video opens followed at 03:26:15. Both neutral
test patterns were visible behind the original gameplay HUD, and the
original log recorded a `NativeDirectOpen` transition for each filename.
The companion recorded 23 Server GET responses, all HTTP 206, with 18
for media ID 111 and 5 for ID 112. The native status log showed opening
then ready on two sampled transitions. Return to Menu cleared the active
session marker before Quit. The original game, native companion, and
Server exited.

The test used a healthy loopback connection. Behavior and status while
buffered video packets stall after a successful decoder open still need
direct evidence.

## Controlled packet stall in the shipped decoder

The isolated Server fixture paused media ID 111 after 131,072 bytes
for 1,300 ms. After opening the video and reading its first packet,
the shipped avformat DLL read 300 additional packets. Its longest
packet read took 1,306.9 ms. It subsequently sought to eight seconds
and read the next packet. Both Server responses returned HTTP 206 with
the expected library identity. Withdrawing the heartbeat prevented
the next open, and the fixture listener closed.

The game executable contains separate `AwaitingAsyncFrame` and
`StreamedDecodeStall` diagnostics in its native playback tick. The
decoder test established the post-open delay stimulus. It awaits a
live renderer run to establish whether the game emits those diagnostics
or exposes the stall to the player.

## Delayed ranges during original gameplay

The installed fixture at `5679e151` used a 2,500 ms hold after the
first 131,072 bytes of selected ID 111 range responses. During Classic
Easy, the companion observed 17 held responses. Seven resumed before
being replaced or before the session ended. The game rendered both
neutral patterns and logged ordinary direct opens and warm promotions.
All 28 observed Server responses were HTTP 206 and used the two prepared
media IDs. Return to Menu and Quit succeeded, and the fixture processes
and listener closed.

The game's live log contained no `AwaitingAsyncFrame` or `DecodeStall`
entries, and sampled gameplay showed no buffering indicator. This
establishes recovery from the injected network delay. It does not
establish that the renderer ran out of ready frames or reported that
condition to the player.

## Player-visible Server wait and recovery

The installed `3cef2126` runtime displayed “Waiting for Server video…”
in the original Classic Easy HUD during a held response. The companion
held reads on neutral media ID 111 for 6,500 ms. In the first measured
cycle, the game logged the visible notice at 22:34:21.581 UTC, the
response resumed at 22:34:25.931, and the game cleared the notice at
22:34:26.167. A second wait also appeared and cleared. The original
game continued showing neutral video, with 20 successful Server range
responses across the two prepared IDs. The fixture watchdog ended this
short run. The game, companion and Server closed, and the final notice
record was clear. The earlier normal Return to Menu run verified clearing
the active session marker.

The notice reports that an authorized decoder request is waiting for
Server bytes. The running game can still show frames it already has.
The companion test cleared the status on resumed data. The Lua test
rejected expired, future-dated, and other-session status records. The
live Server harness rejected a withdrawn session, and the host regression
test retried a heartbeat replacement while revoking a genuine profile
change. All 109 native tests passed.

## Ticket #33 relay verification

At `c8471b05`, the isolated Server harness used the shipped avformat
DLL to open, read a packet, seek to eight seconds, and read again from
live video, from the pinned snapshot during a Server outage, and from
live video after reconnect. Invalidating the session guard revoked the
lease. Both listeners closed at the end of the run.

The concurrent-open regression accepted an older first range while it
was still in the decoder's active sequence window. It retained the
original snapshot bytes for repeat ranges and rejected both expired
sequences and attempts to bind an active sequence to another media ID.
At `423f5724`, a real HTTP socket test verified snapshot playback when
the Server disconnected before headers. An injected TLS identity error
failed without exposing snapshot bytes. All 112 native tests passed.

These checks exercise the decoder relay. Original-pack fallback,
the reconnect notice at a gameplay transition, and native image source
switching still need installed-game evidence.

The exact v0.05.1 Hotfix Public IoStore package manifest listed 12,847
game packages. A name search for the original pack store, default pack,
and media pool identified the pack-save struct and pack-entry widget,
but yielded no default pack identity. The installed `Content/Movies`
directory did contain original menu and event background loops. The
global manager loads a background page through `BackgroundVideoManager`
using `SelectedVideoPack`, while the gameplay media pool goes through
`MediaPlaybackManager.SetFullMediaPool`. The presence of background
loops does not identify a default media pack in the gameplay pool.

In the pinned executable, the `LoadStaticImageToSlot` stale-result
log record points to `MediaPlaybackController.cpp` and is referenced by
the async completion handler at preferred VA `0x148248630`. Its first
branch checks the slot and revision before publication, and the stale
branch logs the retained filename. The success branch takes already
decoded dimensions and payload. This locates the existing image stale
guard.

The image file read is earlier in the pinned v0.05.1 executable
(SHA-256 `a8f46896593d8724cefb9a232db5772df48ae5731da78cfacbec82e98d040c10`).
A read-only PE scan matched the slot-load and missing-file log
descriptors to `0x148286110`. A bounded MSVC disassembly shows that it
checks the local filename at `0x148286274` before capturing the filename,
slot and revision and queuing its worker through the thunk at
`0x148265430`. That thunk jumps to `0x148250400`. The worker invokes
the Unreal Core file-read helper at `0x1410107e0` before image decoding.
The preload worker at `0x1482532d0` calls the same helper. The helper's
failure log record identifies `Misc/FileHelper.cpp` and reports a
file-read error. The worker also has a diagnostic that directs WebP
away from ImageWrapper and to buffered FFmpeg decoding.

These preferred addresses come from the shipped executable and bounded
instruction reads. The slot preflight, asynchronous read, and preload
cache all matter for source selection. An HTTP URL passed to this
ordinary static-image slot loader would still reach its local-file
preflight. Live behavior, the WebP read boundary, and source selection
before the stale-result guard remain unverified.

### Installed video snapshot and reconnect

The `ad2e2981` fixture used the rebuilt Server from `10582159`. The native
panel downloaded the neutral two-video pack, then prepared it for a
Classic Easy session. Both frozen IDs received live HTTP 206 ranges.
When the owned Server exited at 04:02:11 UTC on 2026-11-29, new decoder
opens for both IDs returned three HTTP 206 ranges while the Server was
down. Only a pinned snapshot can return those ranges without Server.
The original gameplay HUD continued showing the animated neutral video.
The range tracer did not capture inline response headers, so this source
identification combines the outage interval with the relay's code path.

The receipt maps `0_medium_parity playback_parity portrait_slow.mp4` to
ID 111. Its offline range completed at 04:02:27.598 UTC. The game logged
that filename as active, with a decoded first frame, at 04:02:27.601 UTC.

The same library was available again at 04:02:49.805 UTC. An already
offline open served one further range. Starting at 04:03:01.258 UTC,
fresh opens received live HTTP 206 ranges again. Both media IDs resumed
live reads, and no other media ID was served in the run. The game logged
ID 112's filename as active at 04:03:01.299 UTC, with a decoded first
frame. That was the first active playback entry after reconnect. The old relay
retried one disconnected live open 513 times. Commit `a1275b87` stops
probing that open after its first observed outage, and `4a594665` adds
the option to save media without a soundtrack. All 112 native tests
passed with both changes.

The fixture deadline ended the run before the Finish objective. The game,
companion and Server exited. The video snapshot and reconnect checks
passed in gameplay. The reconnect notice on the displayed transition,
original default pack substitution and image rerouting remain open.

With the retry fix, the shipped avformat harness opened, read, sought to
eight seconds, and read again from each of the three sources in order
using the rebuilt Server. Withdrawing the session rejected the next
range, and both listeners closed. A game-closed upgrade of the same
played fixture replaced only `Native/video-relay.mjs` and
`Scripts/native-controls.js`, preserving the six checked save, profile,
receipt, and HUD state files.

In the exact executable, the `NativeWarmPromotion` and
`NativeDirectOpen` labels are chosen before the native open helper runs.
The successful helper branch publishes transition context through
preferred VA `0x148286860`. It establishes that the game controller
accepted a transition. A rendered media change still needs an image
application or video frame signal. The relay's range chronology alone
cannot establish when the displayed content changed.

### Original pack metadata in v0.05.1

For the pinned executable, the `GetPackManifest` function descriptor
at preferred VA `0x14ed01de0` names `PackName`, `OutManifest`, and
`ReturnValue`. `OutManifest` binds `CHPackManifest` (`0x14ecf7b68`).
Its `Media` array contains `CHPackMediaEntry` (`0x14ecf7b30`), whose
reflected fields are `File`, `Type`, `Tags`, `FullPath`, `UnderlyingType`,
`Category`, and `bIsFavorite`. This establishes the v0.05.1 schema
independently of the older v0.04 reflection inventory.

The v0.05.1 `CHPackInfo` descriptor (`0x14ecf7ba0`) includes `PackName`,
`bUnlocked`, `bEnabled`, and media counts. Neither descriptor names a
default-pack field. The installed Lua bridge already reads pack metadata
and ownership but filters to Fanservice names. A live read of the
unfiltered catalog and an original manifest would establish which packs
the fixture exposes and what paths native playback can use. The static
schema does not establish a stock default identity or authorize enabling
any disabled pack in the saved profile.

### Installed source headers through outage and reconnect

On 2026-11-29, the isolated v0.05.1 Hotfix Public game and rebuilt
Server from `10582159` ran the neutral two-video pack in Classic Easy.
The installed relay and native controls matched the checkout containing
`a1275b87` and `4a594665` (SHA-256 prefixes `88bb5415fbc7` and
`41c76dce22dd`, respectively). The launcher initially returned 404 for
`/fanservice/` because its working directory lacked `static`. Pointing
that directory at the same build's staged installer assets restored HTTP
200 and the original game's Fanservice panel loaded on reload.

The Server stopped at 22:13:47.861 UTC. The relay recorded HTTP 206
with `x-fanservice-source: offline` for ID 112 at 22:14:06 and ID 111
at 22:14:13 and 22:14:25. The original gameplay HUD showed the neutral
video while the Server was offline. One already-live open produced a
502 and repeated local 410 responses before the decoder advanced to a
fresh open. The repeated 410 responses rejected that failed URL.

The same library returned at 22:14:25.890 UTC. ID 112 received fresh
HTTP 206 ranges marked `live` at 22:14:29. The original game logged its
first decoded frame at 22:14:29.218. ID 111 also returned to live ranges
at the later transition at 22:14:44. The trace was scoped to these two
media IDs. It verifies snapshot source routing for both videos and the
transition back to live routing. The rendered reconnect notice,
original-only fallback, and image route remain unverified.

Live ranges stopped after 22:15:23.719 UTC. The same URL that last
served ID 111 returned 404 at 22:15:27.078, followed by repeated 404s
across both IDs. The game still reported an active video session in a
fresh heartbeat at 22:16:26. The gameplay HUD continued to advance
over the retained neutral frame. Classic reached Victory and the
original results reported 4:10, 155 strokes, a highest combo of 109,
140 XP, 19 total UP, and level 5 at 30/210 XP. Return to Menu and Quit
succeeded. The companion and Server exited, and the fixture's asset
junction was removed with the staged files intact. This establishes
settlement in the same run as live streaming, outage, and reconnect.
It leaves sustained Server playback and the cause of the later relay
revocation open.

For the next isolated replay, start the companion with
`FANSERVICE_TRACE_VIDEO_AUTHORIZATION=1`. Its stderr then identifies
whether the lease ended at the heartbeat, range authorization, or
upstream library check. The trace uses fixed reason codes and omits
session tokens, URLs, and file paths. The relay tests distinguish a
failed request authorization from a Server library mismatch and verify
that both still withdraw the lease before exposing bytes.

A Windows regression test reproduced one lease-loss path using real
files and the decoder relay. It removed and replaced the heartbeat
after the companion opened it. Windows reported zero links on the
old handle, which caused HTTP 410 before the fix. The reader now
discards that handle and retries the current path. The same test
received the expected live body after replacement, then confirmed
that a genuinely hardlinked heartbeat still returned HTTP 410 with
an empty body followed by 404 on the revoked URL. The native suite
passed. The earlier installed-game trace did not capture the reason
for its revocation, so the fix still needs an original-game replay.

The follow-up decoder harness used the shipped `avformat-61.dll`
(SHA-256 `233cd46f0f5860c032d65d7bd124ae945470883b85e1d1bc248991fe8115a28e`),
the rebuilt `10582159` Server, and the companion from `ff27f114`.
It caused the actual remove-and-rename race on the temporary Windows
heartbeat during the first request of each offline and reconnected
open. On both opens, the retained handle had zero links. The decoder
opened, read a packet, sought to eight seconds and read again from the
saved snapshot while Server was stopped, then from the same Server
library after restart. There were no upstream range requests during
the snapshot open. The initial and reconnected live opens made four
HTTP 206 range requests total. Withdrawing the active session caused
HTTP 410 and then 404 on that URL. The Server and relay listeners
closed. This is decoder transport evidence. It does not exercise the
original renderer or its background, image, and reconnect-notice paths.

### Preserve the original background around imported media

The user clarified that imported media should leave the original
game background visible around it. The shipped v0.05.1 executable
(SHA-256 `a8f46896593d8724cefb9a232db5772df48ae5731da78cfacbec82e98d040c10`)
contains `SetCropMode`, `SetSingleLayoutBackdropEnabled`, and
`SetScaleBoxReference` near file offset `0x0d1a1878`. Its crop-mode
strings include `Auto`, `ManualFill`, and `ScaleToFit` near
`0x0d1a0a40`. The fields near `0x0d1a7150` include `BoundScaleBox`,
`BoundWidget`, `BoundBackdropWidget`, and `BoundBackdropBlur`. A
direct byte scan recovered those literals. The REA search timed out,
and the literals alone do not establish how the original game applies
the controls.

The read-only `mod/probes/v005-media-layout.lua` probe samples both
managers and the foreground controller's backdrop, scale, and crop
state during gameplay. A mock verified the main-menu age gate, distinct
source reporting, and bounded sampling. The probe also logs the HUD and
each bound widget's last measured position and size in the same Slate
coordinate space. The mock covers a full-width foreground, an inset
foreground, and missing geometry. Use these bounds together with a
visual comparison because cached geometry can lag by a frame and a
widget's bounds alone do not show what it paints.
[Unreal Engine cached geometry](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/UMG/UWidget/GetCachedGeometry)
[Unreal Engine geometry transforms](https://dev.epicgames.com/documentation/unreal-engine/BlueprintAPI/UserInterface/Geometry/GetAbsoluteSize?lang=en-US)

The 2026-11-29 local replay ran the probe in the original game after the
user dismissed the age screen. While the decoder was idle, the foreground
controller reported `Layout_Single_MainImageScaleBox`, stretch value 2 and
`bEnableSingleLayoutBackdropFill=true`. Its `BackgroundBlurSrcImage`
and `BackgroundBlur` widgets were both collapsed. The probe could not read
the HUD geometry or a separate background manager in this state. A live
comparison during decoded playback is still required to determine which
foreground widget obscures the original layer.

### Saved snapshot and reconnect notices

The isolated companion test begins with no notice and serves a saved
video range while upstream is unavailable. It publishes `saved` for the
active gameplay session. The same decoder open stays on saved bytes
after upstream restarts, and a HEAD on the next open leaves the saved
notice in place. After the new open receives live video bytes, the
companion publishes `reconnected`. An old snapshot range still succeeds
without cancelling the newer notice. Ending gameplay clears the notice
and releases the saved generation. The Lua test verifies that the HUD
accepts these statuses within their freshness window and only for the
current session. The intended HUD text is “Playing saved snapshot” and
“Server video restored.” Their appearance in the original game still
needs a live run.

### A replaced snapshot fails before the relay sends saved bytes

The relay now opens each saved range through the file identity captured
when the companion verified and pinned the snapshot. The HTTP
regression replaces the saved file with different bytes of the same
length between ranges. The next range returns 502 with an empty body
and no offline source header. Another request on that decoder open
returns 410. A HEAD on a fresh open while Server is down also rejects
the replaced file, and the next open after Server returns receives live
bytes. All 115 native tests passed.

The shipped avformat harness also opened, read, sought to eight seconds
and read again from live, saved, and reconnected live sources using the
rebuilt `10582159` Server. Heartbeat replacement was injected during the
saved and reconnected opens. Guard invalidation revoked the lease, and
both listeners closed. This verifies the decoder transport and snapshot
read path without starting the original game.

### Original gameplay replay and stock-pack candidate

The isolated runtime from `6f5a434f` opened its in-game Fanservice panel
and prepared the owned, enabled neutral two-video pack on the rebuilt
`10582159` Server. The game registered both local media entries. After
filtering, its own Classic Easy start reported `SetActiveCategory:
Category 0 has 0 entries` and `StartPlayback: No media in pool`.
The HUD advanced past two minutes with a blank foreground, and the
relay received no decoder requests. An original layout change and
manual media swap did not start the decoder. The outage launcher
therefore left Server online. After returning to the main menu,
the isolated game, companion and Server closed.

During the replay, the original store logged `Base_Game_CG` in the
fixture profile's unlocked and enabled lists. Its enumerated installed
catalog contained only the two Fanservice packs. The same stock ID is
embedded as UTF-16LE at file offset `0x0d222918` in the pinned game
executable. This identifies a candidate for direct lookup, while playable
manifest entries and disabled-pack fallback remain unverified. The
catalog probe initially failed to unwrap a returned entry. The staged
revision tolerates opaque entries and checks the stock ID directly.
A Lua mock passed the age gate, opaque-entry and unlisted-ID cases.

### Native image and video snapshot downloads confirm the library

The v0.05 companion sends the selected library ID on each image and
video snapshot request and verifies the response before opening a
staging file. The mixed-media test saved an image and video, then
refused a refresh whose video response named a replacement library
and another whose video response omitted the identity. The existing
generation and its bytes survived both attempts. The same check
refused a manifest entry that pointed at a different media ID before
contacting the stream route.

The actual rebuilt `10582159` Server accepted the v0.05 companion's
snapshot request for two neutral videos. The shipped decoder opened
the live, saved and reconnected streams, read, sought to eight seconds
and read again. Ending the lease closed the relay and Server listeners.
All 116 native tests passed. This verifies save and refresh behavior
for the mixed fixture and video decoding on the real Server. Native
gameplay image source switching remains unverified.

### Fresh-profile game replay with rendered outage and reconnect notices

The prior blank run used a disposable save whose native blacklist
contained the first test clip and whose favorites list contained the
second. The last successful replay had two playable entries and zero
favorites. A fresh game profile and a byte-verified copy of the
companion snapshot removed that fixture dependency.

The installed `c93862a3` runtime used the pinned v0.05.1 game and the
rebuilt `10582159` Server. Original Unlocks enabled the neutral
two-video pack at zero UP. The in-game panel refreshed it through
**Save media without soundtrack**, then prepared the Server videos.
Classic Easy started with two cards and zero favorites. The original
store probe enumerated two Fanservice packs and zero original packs.
Direct lookup of `Base_Game_CG` reported owned and enabled but returned
no manifest and zero resolved files. This API did not expose a playable
fallback for the stock ID.

The pinned v0.05.1 Blueprint builds the foreground pool by passing
`BP_GlobalManager.CardManager.AllCards` to `FilterMediaIntoCategoriesAsync`.
The resulting arrays go to `MediaPlaybackManager.SetFullMediaPool`.
The native trace in the original-background retest registered both
neutral Fanservice files and reported two total inputs to that filter.
The fixture inventory contained those two foreground videos and stock
background movies. The game kept the stock ID enabled, but the
retained catalog, card pool, and fixture files yielded no playable
default foreground pack. Positive fallback acceptance requires an
exact-build installation with a playable original gameplay pack.

On 2026-11-30 at 04:15:15.124 UTC the launcher stopped the fixture
Server. The relay returned HTTP 206 with the offline source for both
frozen IDs, 111 and 112. On the original HUD at 27 of 100 strokes,
“Playing saved snapshot” appeared over a rendered neutral video frame.
The same library was reachable again at 04:15:55.254 UTC. The next
normal media transition opened ID 112 live at 04:15:58.732 UTC and
the original HUD showed “Server video restored” at 32 of 100 strokes.
ID 111 also returned to HTTP 206 from live Server on open 18.
The notice was gone by 76 of 100 strokes and the native video was
still rendering. In the finish window, the original end action produced
Victory at 3:15 with 126 strokes, 124 XP and 17 UP. Across the run, the
trace contained 43 live and eight offline HTTP 206 responses and only
the two frozen IDs. The game, companion and Server exited. The saved
snapshot remained with zero active pins.

The original renderer showed the portrait video in `MainImage` and
filled both side margins with a blurred copy of the video. During
playback the bound `BackgroundBlurSrcImage` and `BackgroundBlur` became
visible with single-layout backdrop fill enabled. The separate native
background manager and cached Slate geometry were unavailable to the
probe. This demonstrates the imported backdrop that currently covers
the original background. The scoped background change, native image
switching and original-pack fallback are still open.

The exact build's `ECropMode` descriptor table at `0x14d1a25c8`
assigns `Auto` to 0, `ManualFill` to 1 and `ScaleToFit` to 2.
The replay confirms the active value was 0 with the backdrop enabled.

The single-slot video layout now uses `ScaleToFit`, disables the
imported controller's backdrop fill, and renders the foreground at
90 percent around its center. Both edges remain inset even when the
video and viewport have the same aspect ratio. The change applies
only while the native foreground controller reports a streamed file
from a Fanservice pack. On the next original video, a hidden layout
or menu return, it restores the prior settings. The Lua mock verifies
the startup gate, inset, original video, hidden layout and menu
restoration. Static images and layouts with several video slots have
separate native paths and remain open.
[Unreal Engine widget render transforms](https://dev.epicgames.com/documentation/unreal-engine/API/Runtime/UMG/Components/UWidget?application_version=5.5)

The pinned v0.05.1 game ran the installed `22488c20` mod from the
isolated Windows fixture. At five of 100 strokes in Classic Easy,
the neutral portrait video was centered with margins on all four
edges. The imported blur was absent and the margins were black.
Dynamic Backgrounds was on. The original game log recorded zero
background packs, selected `Default`, and could not resolve
`normalbeatbackgroundloop.mp4`. The stock file was present under
`CockHero/Content/Movies`. This run verifies the video inset and
blur removal.

The retest copied the game's own `normalbeatbackgroundloop.mp4` and
`temptationbackgroundloop.mp4` into the isolated user profile's
`Saved/Backgrounds/Default` directory, with each SHA-256 verified
against its source under `CockHero/Content/Movies`. The original
background manager selected `Default` and loaded the normal loop
from that directory at 04:18:47.845 UTC on December 1, 2026. Live
screens at five and eleven of 100 strokes showed the moving pastel
background on all four sides of the two different neutral portrait
videos. The native log also selected the stock temptation loop at
04:19:24.696 UTC. The game, Server and companion were closed after
the check. The asset placement was confined to the disposable profile.

The second screen is retained locally under
`.test-tmp/ticket33-clean-profile-replay/original-background-around-imported-video.jpg`
(SHA-256 `029bc3b7955a026545cf457af73466732fede23d8c1755b13016337a8472896e`).

The relay regression suite also exercised a Server that sent valid
range headers and four bytes, then stalled. The relay closed that
partial response and rejected another range for the same decoder open
with HTTP 410 without contacting the Server. The next open received the
saved bytes during the outage, and a subsequent open returned to live
bytes after recovery. All 117 native tests passed. These are relay-level
results for the stalled-body case.

The follow-up used the `f87883b0` relay, the rebuilt `10582159` Server,
and the exact game's shipped avformat 61.7.100 in a separate process.
The demuxer opened, read a packet, sought to eight seconds and read
another packet from live Server, the pinned saved snapshot with the
Server listener closed, and live Server after restarting the same
library. Invalidating gameplay revoked the lease. Both listeners
were confirmed closed after the run. The original game stayed closed.

### Current original-game batch preflight

The shipped avformat harness repeated all three opens against rebuilt
Server `c9166c95` (SHA-256
`76ca7e44ce467b8d4cab3414518a3d97b2514b1ec90df204cf6d311e0739b9a0`).
It opened, read and sought through live, saved and reconnected
playback. Session invalidation revoked the relay; both listeners closed.
This run used a simulated game heartbeat with the original game closed.

The live-game fixture preflight verified all 20 installed runtime
files, the rebuilt Server hash, the current snapshot manifest and
its two media files, the extracted neutral still and videos, and
both original background loops. The selected saved generation had
zero active pins. The local batch launcher, checked with the
PowerShell parser, uses those disposable profiles and holds the
game open for up to 30 minutes across its normal menu returns.

The batch can display the original background around the imported
video, exercise a Server outage with the saved snapshot, verify
live recovery and the HUD notices, complete the timed round, and
inspect the imported still in a second round. A playable native
foreground pack is still required to exercise original-pack
fallback. The still round checks presentation and native image
playback. Switching its source during an outage remains open.

### Installed original-game batch, December 1, 2026 local time

The pinned game used the installed `c9166c95` mod and rebuilt Server
with the retained two-video snapshot. Server stopped at
00:15:46.572 UTC on December 2. The live HUD at 17 of 100 strokes
showed “Playing saved snapshot.” The original animated background
was visible around the neutral portrait video. The trace recorded
five saved HTTP 206 responses during the outage.

The same Server library returned at 00:16:24.765 UTC. Two new
decoder opens received live HTTP 206 at 00:16:26.309 and .346 UTC.
The next open returned 410 at 00:16:26.408, and a previously valid
open returned 404 at 00:16:29.638. The video frame froze while the
animated background and gameplay continued. Only prepared IDs 111
and 112 appeared in the request trace. The fixture did not capture
the reason for the lease revocation because the helper started
without authorization diagnostics. The native round still reached
Victory at 3:24 with 118 strokes, 122 XP and 11 UP.

The same game process returned to the original menu. Unlocks disabled
the video pack and enabled the one-card PNG pack at zero cost. The
owned Server stopped again and its listener closed before the second
round. The game's filter admitted one entry. Its static loader read
the extracted `0_medium_parity portrait.png`, dropped an obsolete
slot revision and displayed the current PNG during play. The imported
image filled both sidelines with a blurred copy and obscured the
original animated background. This confirms local imported still
playback without Server and reproduces the remaining still-layout bug.
The still source was the extracted pack, and the fixture still had no
playable original foreground pack.

The game, companion, and Server exited. The saved generation remained
with zero pins. Screens and the HTTP trace are retained locally under
`.test-tmp/ticket33-clean-profile-replay` and
`.test-tmp/ticket33-installed-outage-89b0a1b7fd9b4c29bb379b49de44aeb6.jsonl`.

The helper now distinguishes a well-formed heartbeat that arrives up
to two seconds past the existing three-second freshness limit. Media
requests receive HTTP 503 without live or saved bytes during that
interval. A fresh heartbeat still has to match the active session,
profile, origin and pack authorization before the relay accepts a new
open. A longer gap revokes the lease. A regression exercised temporary
unavailability, recovery and expiry without the original game. All
118 native tests passed, and the separate shipped avformat harness
passed live, saved and reconnected opens against Server `c9166c95`.
The heartbeat timing in the failed installed run remains unconfirmed.

The exact v0.05.1 controller exposes reflected `StaticImageTexture`,
`PendingStaticTexture`, `BoundWidget` and `SlotWidgetsArray` fields.
The reflected `LoadStaticImage` wrapper takes `FilePath`, returns a
boolean at `0x1481ca90a`, and has no slot argument. The executable
also calls the separate `LoadStaticImageToSlot` directly. That path
decodes asynchronously and checks a slot revision before publication.
An input path alone cannot identify the image currently presented by
the widget.

The read-only layout probe now compares the bound image brush's
resource with the controller's static and pending textures. Its Lua
fixture verified that it distinguishes a presented static texture
from a pending one, emits no local filename, and samples only inside
the existing game and age guards. Live evidence for the reflected
brush resource and its source-path association is still required.

The next grouped game run can correlate the sole neutral PNG in the
fixture (240 × 480 from its PNG header) with the dimensions of the
texture actually bound to the foreground brush. The probe records
texture changes using per-controller sequence numbers and reports the
widget's render scale alongside its geometry. The Lua fixture verifies
that a pending texture promoted into the static field keeps the same
sequence number. The probe emits neither addresses nor media paths.
This diagnostic does not establish ownership for production stills.

### Installed reconnect and still replay on December 2

The pinned v0.05.1 game ran the installed `a683c83c` relay and the
`709dc2d` read-only layout probe with the rebuilt `c9166c95` Server.
The standalone executable directory initially lacked the packaged Web
assets. A temporary junction to the verified current-user installer
assets restored HTTP 200 to the in-game panel without restarting the
game. It was removed after the run.

The Server stopped at 07:23:46.022 UTC. The original HUD showed
“Playing saved snapshot” over moving neutral video at 19 of 100
strokes, with the original background visible around the clip. The
same library returned at 07:24:24.693. New live opens for frozen IDs
112 and 111 returned HTTP 206 at 07:24:25.174 and 07:24:25.193. The
HUD logged the reconnect label at 07:24:26.402. A screen observation
at 42 of 100 strokes showed the notice gone and live video moving.
Fresh live opens still succeeded at 07:24:45.978. The trace recorded
14 live and eight saved HTTP 206 responses, all for the two frozen
IDs. It also recorded one HTTP 502 followed by 92 HTTP 410 responses
for the interrupted open before the first successful offline reopen.
The companion logged `heartbeat-session-ended` after returning to the
main menu. The trace and the probe excerpts are retained under
`.test-tmp`.

For a second round in the same process, original Unlocks disabled the
video pack and enabled the one-image pack. The Server stopped again
at 07:25:16.990. At 07:25:39.719 the game requested the local PNG for
slot 0 and discarded its superseded revision. The still rendered,
and a blurred copy covered the original background. The probe
observed playback mode 3, 240 × 480 desired size, crop preference 0,
1.0 scale, and a visible, enabled blurred backdrop. `BoundWidget`
yielded no valid foreground image on that still route, so checking
its brush cannot establish which still is shown. The game, companion,
and Server exited. The saved snapshot remained with zero active pins.
Original-pack fallback still requires a playable original pack.

The engine log joined the absolute Fanservice PNG path to slot 0
revision 2 and to the subsequent `Slot 0 image applied: 240x480`
line after the stale revision 1 was dropped. Three later swaps
published the same file with revisions 3–5.

The pinned completion callback at `0x148248630` checks the slot and
revision at `0x148248661`. It fetches the image widget from
`SlotWidgetsArray` at `0x1482492a3` and submits the decoded texture
at `0x1482492ba`. The callback subsequently copies its filename
into a string at controller offset `0x240`, but the swap path also
writes that controller string at `0x14828b378`, before calling the
async loader at `0x14828b388`. Reading the string by itself would
attribute a previous image to the new request while decoding or
after failure. The read-only probe now samples the slot brushes and
checks which one shares the backdrop texture when the mode has no
valid `BoundWidget`. The Lua fixture covers this case with two
distinct textures. Runtime layout still needs a source association
at publication that covers both cached and newly decoded stills.

### Cached and decoded still publication calls

The pinned executable was rehashed before reading the setter calls. Both
decoded completions dispatch through the same virtual slot, `0x328`, at
`0x1482492ba` and `0x14824e2a0`. Each six-byte instruction decodes as
`ff9028030000`. The three cached branches at `0x148289957`, `0x14828aa6a`,
and `0x14828cc45` load the same slot into `r9` and dispatch with the
three-byte instruction `41ffd1`. The branches pass the widget in `rcx`,
the selected texture in `rdx`, and clear `r8d`. These calls provide a
publication boundary even if a still reuses the same texture address.

The first completion stores the filename at closure offset `0x30`. The
second completion stores it at `0x18` and reads its length at `0x20`.
Other calls in the same functions also use virtual slot `0x328` without
constructing those arguments. Their receiver and role remain unverified.
Matching only the virtual slot, or reading the controller's requested
filename, cannot establish that an imported still is visible. This is
static evidence from the tested build. The native observer and the
actual-game layout retest are still pending.

### Reject repeated requests on a failed decoder open

The December 2 trace showed 92 requests on the same failed open
before the decoder made a fresh open. Failed and expired opens now
return empty HTTP 410 before allocating relay work or rereading the
game heartbeat. Fresh opens still check current session and library
authorization. A loopback test verified that 12 repeats received
empty responses with no additional authorization checks, then a
fresh open used the saved snapshot and a later open returned live.

All 118 native tests passed. In a separate fixture outside the game,
the shipped avformat DLL opened, read, and sought in live media,
the saved generation during Server shutdown, and live media after
reconnect to `c9166c95`. Ending the synthetic session revoked the
lease. Both listeners closed after the check. This change reduces
work per failed request. The installed game's retry count has not
been measured with this change.

### December 3 grouped original-game preflight for #33

The isolated v0.05.1 installation now contains the updated owned relay
(`80d52099a60390908855df77bbee6a7817fb3dfdcf09a67e9195a25f1f07d690`).
The installer verified the original executable and pinned loader and
reported that it retained the companion state, music sessions and video
status. The installed read-only layout probe also matched its source.
All 118 native companion tests passed after staging.

The local launcher `.test-tmp/ticket33-control-loop.ps1` passed
`-VerifyOnly`. It verified the game, relay, layout probe, neutral test
pack, and Server binary extracted from the current-user installer in
[Actions run 47192663339](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47192663339).
The Server served the packaged Web panel before and after restart with
the same library identity, which matched the staged saved snapshot.
The preflight closed both Server processes and left the game and
companion closed.

In the interactive run, the launcher allows repeated offline and online
transitions in one game process. Start with the prepared video pack and
capture the moving foreground and surrounding original background before
and during the outage. Keep the session active during reconnect and
capture the first normal media change, the short HUD notice, and the
new live open of a frozen member. Then change packs in original Unlocks
and repeat the offline check for the portrait still, correlating the
layout probe with the slot-publication log. The neutral test pack can
exercise ordinary original import. The genuine original gameplay pack
and its default fallback identity remain unavailable.

### December 4 installed outage, reconnect and image results

The grouped run used the pinned v0.05.1 fixture and the staged relay
above. Original Unlocks enabled the two-video fixture and disabled the
still pack. The in-game Fanservice panel prepared the saved video pack
for the next round. In Classic Easy, moving neutral video occupied the
center with the animated original background visible on both sides.

The Server stopped at 03:24:57.840 UTC. The running session showed
“Playing saved snapshot” over both neutral videos, with the original
background still visible. The trace recorded twelve saved HTTP 206
responses on prepared IDs 111 and 112. The same Server library answered
again at 03:25:35.302. The first traced fresh live open returned HTTP 206
at 03:25:41.059. At 28 of 100 strokes, the original game visibly rendered
“Server video restored.” At 30 of 100 the notice was gone and the video
was still advancing. The tracer matched only IDs 111 and 112 and started
recording decoder opens during the outage. It cannot establish the
absence of other IDs on its own.

The Server stopped again at 03:26:50.965. The same game process then
started a round with only the extracted 240 × 480 PNG enabled. The
engine logged slot publications and the neutral still rendered without
the Server. Single layout continued to cover the game background with
a blurred copy. Cycling the built-in layouts showed two, three and six
foreground panels, all covering the original background, before
returning to the blurred single layout.

Finally both visible packs were disabled in original Unlocks while the
Server remained offline. The original game reported zero media for
every gameplay pool. Continuing showed a white foreground placeholder
with the animated original background around it. This establishes the
empty fallback result for this fixture. A playable genuine original
pack is still needed to verify and fix the session-scoped default
fallback. The still background layout also remains open.

The game exited through its own menu. The helper and both Server
processes closed, the listener was gone, and the saved profile retained
one snapshot with zero active pins. Local trace
`.test-tmp/ticket33-batch-749b6cb730854f378e32223f7d5551de/requests.jsonl`
SHA-256 is
`67f0157b14108ba00414135674e13904d2f54bb9f218a8885b389422dd9632fd`.

The grouped run also exposed a probe limit. The original five-minute
window started at the first menu and expired before the later image
round. The read-only probe now starts a fresh five-minute window when
the gameplay HUD opens, clears texture identity observations when it
closes, and samples subsequent rounds in the same game process. The
Lua fixture held the initial menu open beyond five minutes, confirmed
the gameplay-only window still expired as intended, then verified that
a second round started recording again with fresh texture numbering.
The newer probe still needs an original-game run.

The next isolated run will trace every decoder media ID and both
numbered and unnumbered opens. The tracer records GET and HEAD
requests, start and completion times, and finished or interrupted
responses. It labels relay leases with local sequence numbers and
omits their URL tokens. A loopback fixture verified that it captures
an unexpected media ID and distinguishes a retired lease's rejection
from a fresh lease serving a snapshot. A live trace with that wider
coverage remains pending.

### Ignore old decoder waits after playback advances

A relay regression kept a range on decoder open 1 pending while open 2
received live bytes. Before the change, the pending older range continued
to signal “Waiting for Server video.” The relay now counts waits for the
current or a newer open. The regression verifies that a later range on
the current open can still show the warning, and both authorized ranges
can finish. All 119 native companion tests passed. The game HUD has not
yet been rechecked with this change.

### Video membership and preparation during a Server outage

The retained December 4 game log lists five foreground swaps during
the video round. Every swap used one of the two prepared fixture files.
The last saved swap occurred at 03:25:32.194 UTC. The first normal swap
after the Server returned at 03:25:35.302 occurred at 03:25:41.165,
following the fresh live HTTP 206 at 03:25:41.059. This links the
recorded live request and restored notice to the game's next transition.

The companion can prepare a new decoder session during a transport
outage if a verified, pinned snapshot covers all installed video
members. The command keeps the receipt's video IDs and original
paths. The next decoder open can return to the same library after
reconnect, and an older saved open keeps its original bytes. An
incomplete copy, a permission denial, or a replacement library
cannot publish a command. The 123 native companion tests passed,
including connection failure during Server resolution and during
the decoder preflight request. Offline entry through the original
game's Server-hosted panel still needs a live check.

The original menu now offers a separate Saved videos action. It opens
an embedded local document and lists saved packs for the current
library using the companion. Preparing a saved pack keeps the existing
ownership, enabled-pack, and session checks. The player can return
to the original menu to start a round after preparation. The local
document permits only saved-pack reads and decoder preparation.
Tests cover menu reparenting, stale replies after document changes,
blocked actions, and preparing with the current saved-pack revision.
All 125 native tests, 28 runtime installer tests, and 17 bridge and
ownership tests passed. The installed original-game replay is pending.

The isolated Windows installer replay upgraded the exact CI source at
`06d904aa` to the local Git archive at `c6f47242`. Only `Native/host.mjs`
and `Native/video-relay.mjs` changed among the 20 owned files. All 20
were removed normally, and all 11 protected files retained their hashes.
Two local builds of the new source ZIP matched SHA-256
`82906a803e92e0f639df30a846d391f47d4c7e7e508b43d383fd005604a4a1b8`.
The game stayed closed for this check. The lifecycle report is in
`.test-tmp/ticket33-mod-lifecycle-c6f47242/lifecycle.json`.

The follow-up archive at `fd1a0a4d` repeated the Windows installer
lifecycle. Only the three owned scripts for the menu, bridge and
controls changed. Normal removal cleared all 20 owned files without
changing any of the 11 protected files. Two source archives matched
SHA-256 `5a81026166eb3ee6c534b0b0c52bee0811bb6d165446560c9c0db39a5c1e9779`.
The same archive is staged in the separate original-game fixture. All
20 installed files matched the ownership manifest, and the pack files
and layout probe kept their hashes. With the game closed, the batch
preflight verified the standalone Server from run `47299907922`,
the same library before and after restart, and its downloaded snapshot.
The launcher can stop Server before opening the game and reconnect it
within the same session. Live menu and playback verification remain.

With network access disabled, desktop Edge opened the exact staged
Saved videos `data:` document without changing its URL. The installed
bridge and controls rendered a matching pack, read its current revision,
and issued the decoder prepare request from the visible button. The UI
then showed the original-menu instructions. The check used simulated
native replies and generated no HTTP requests or JavaScript errors.

The [GitHub mod compatibility run](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47440232380)
passed all 125 native companion and Lua tests at `9290273a`. The
[Windows mod source job](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47440232623)
uploaded artifact `15896836506`. The raw artifact and inner archive
matched their published SHA-256 digests and passed ZIP CRC verification.
All 118 files matched the exact Git source. The archive's mod tree
matches the source used to stage the original-game fixture.

[Run 47474396482](https://github.com/xxjuggernaut9113xx-design/AvtoHmver/actions/runs/47474396482)
uploaded Windows mod source artifact `15913580324` at `5eadfb6c`.
Both ZIPs passed CRC and SHA-256 verification and all 118 files matched
the reported Git revision. The inner SHA-256 was
`502a387571a6d728035727587bd229db4a4d568887384b3fc71e53e4a3926f2b`.
The only mod source change from the staged game was the compatibility
registry text. The runtime files matched the staged candidate.

### Snapshot fallback before the first live byte

A numbered decoder open with a verified snapshot could fail when the
same Server returned valid headers and then stalled without sending
video. The relay now waits for the first read before selecting a
source for that fresh GET. On a timed-out or disconnected read, it
rechecks the session and uses the saved generation. Parallel ranges
on that open use the same generation. Once an open serves live bytes,
it still requires a fresh decoder open to switch sources.

The regression used a real loopback HTTP Server that flushed 206
headers without a body. The initial and parallel ranges returned
the exact saved bytes. After recovery the existing open stayed
saved and the next open returned live bytes and marked reconnect.
The partial live body test continued to reject switching after live
bytes had reached the decoder. All 126 native companion tests and
28 runtime installer tests passed. This change awaits an original-game
replay.

The shipped `avformat-61.dll` then opened the saved MP4 through
the fixed relay after a loopback Server flushed a 206 response
without sending body bytes. The DLL read 24 packets and sought to
eight seconds. A later decoder open read and sought in a different
live MP4 after the Server recovered. Range comparisons confirmed
each open kept its selected bytes. Revoking the fixture lease
returned HTTP 404 on a subsequent request, and both listeners
closed. Python called the shipped DLL directly in this check.

The build archive at `023da7b3` used LF line endings for the mod
installer replay and had SHA-256
`94aa1e8bcf505065210d439455ae825cde12a19e8e44d643c5500c814fb9b799`.
The exact-version installer upgraded the isolated original-game
fixture from its previous Saved videos runtime. It changed only
`Native/video-relay.mjs` among the 20 owned files and preserved
all 57 checked game, pack, profile, probe, and companion files.
The Saved videos launcher preflight matched the updated hashes,
restarted the fixture Server with the same library and confirmed
the saved snapshot belonged to it. It closed the Server and left
the game closed. The installed gameplay replay remains open.

The extracted original `BP_CHSaveGame.uexp` (SHA-256
`13a2dd57ce1a20ede7f26d1b1ea20f7c3516d649a70e78a87efe14cd901a0d6b`)
has adjacent single-entry arrays at offsets `0x2723` and `0x2738`
containing `Base_Game_CG`. Its paired asset contains the original
EnabledPacks and UnlockedPacks names. This and the new-profile catalog
probe support a stock seed ID. The probe still found that this ID had
no native manifest or media, so a playable stock foreground pack for
this build is still required to verify the session fallback.
