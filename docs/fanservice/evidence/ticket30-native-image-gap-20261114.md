# Ticket 30 native image integration

The Server resolver returns a deduplicated union of explicit media IDs and live rules. It bounds each request to 500 explicit IDs, 32 rules and 10,000 results, checks underlying media paths, and returns absent explicit members in `missing_ids`. The route tests cover overlapping membership, changed library state on a later resolution, and empty results. This verifies Server resolution independently of original-game session admission.

The exact `v0051-hotfix-public-a8f46896` runtime has displayed a prepared neutral PNG through original gameplay using the native `.chpack` archive path. The current v0.05 adapter has no native session-admission operation that resolves the live Server selection and binds its media to that game’s pools. The original pack manager reads enabled archive/cache manifests. Its v0.05 media-entry structure also differs from v0.04, so the older structure cannot be reused for direct assignment.

Native acceptance still needs a game-owned pool handoff, empty and missing-member admission feedback, and independent checks that a live library edit changes the next session while the active session retains its original media identities. The existing locally delivered image does not verify these behaviors.

## Server-to-pack verification, 2026-11-20

The isolated library returned protocol 1 for media ID 1 with the effective
tags `medium` and `parity portrait`. Its stream returned HTTP 200 and
`image/png`. The bridge-installed archive contained
`media/0_medium_parity portrait.png`. The Server response, source file, and
archive entry matched at 12,640 bytes, with SHA-256
`f2572beb962be420f9f0cccd832ede1d7da961a70a5fdc79b01357a00dd0a211`.
Ordinary native playback of this resolved pack and the active versus next
session membership check remain pending.

An isolated startup on 2026-11-21 UTC used executable SHA-256
`a8f46896593d8724cefb9a232db5772df48ae5731da78cfacbec82e98d040c10`.
The game's log reported discovery and successful extraction of the Server-built
archive. The extracted PNG retained the hash above. The original store listed
one media item, with the pack locked and disabled on the fresh profile. The
fixture process exited after the startup check. Enabling the pack through
Unlocks and observing its image during gameplay remain unverified.

## Live Classic and next-resolution acceptance, 2026-11-21

On the same executable hash, the original Unlocks store showed the generated
pack as the only pack and unlocked and enabled it at zero UP. The original
Classic setup started a normal Easy run. The neutral color-bar image was visible
behind the active HUD at the start and at 18 seconds. The native log reports
one filtered media entry and `LoadStaticImageToSlot` for the same
`0_medium_parity portrait.png`. A later draw logged a native slot swap for the
same filename in category 1. The extracted file matched the Server hash above.

During the run, a real Server resolution with explicit ID 1 and an overlapping
source rule returned IDs `[1,111,112,113,115]` with ID 1 appearing once.
Marking ID 1 missing in the disposable library changed the next HTTP resolution
to `[111,112,113,115]` and returned `missing_ids:[1]`. The active game
continued displaying the installed image. Restoring the library flag returned
the initial resolution. An explicit selection of only ID 999999 through the
CLI identified the missing member and rejected the empty pack before archive
creation. The two retained Rust resolver tests also passed for empty and
overlapping selections. The game, companion, and Server exited afterward.

The supported path prepares the pack before entering the native game. An updated
resolution can replace that pack after the game closes.
