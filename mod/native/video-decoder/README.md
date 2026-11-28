# Exact v0.05.1 video decoder handoff

This opt-in UE4SS Lua module patches only the verified v0.05.1 game's direct
`avformat-61.dll!avformat_open_input` IAT slot at RVA `0xBEEC4D8`. It replaces
only prepared absolute filenames supplied in an atomic map with companion
loopback URLs from one lease. Clearing or replacing the map makes an older
in-flight open fail closed rather than publishing its decoder context.

Build with the retained pinned external headers and loader:

```powershell
python mod/native/video-decoder/build.py --dependencies D:/reJOIce/Deliverables/fanservice-native-session-20261026/delegate-reader-build/deps --loader E:/fanservice-mod-lab/ticket36-clean-75386ff3e7ba4d38935345acd7db1bbf/CockHero/Binaries/Win64/ue4ss/UE4SS.dll --output E:/avtohmver-build/video-decoder-ticket33
```

Lua API:

- `FanserviceVideoArm(session, map) -> true, "armed"`
- `FanserviceVideoClear()`
- `FanserviceVideoStatus() -> "idle" | "opening" | "ready" | "unavailable"`

The module verifies the executable, UE4SS loader, and shipped avformat hashes
before checking and replacing the exact import. Unknown builds fail closed.
The build runs the standalone contract test; it does not launch the game.
