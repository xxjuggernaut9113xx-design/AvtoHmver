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
