# 05: Download and use one dataset’s offline map

**Parent:** [Mobile app foundation](../SPEC.md)

**What to build:** A player can download a dataset’s offline map while continuing to use the streamed map, then view the downloaded coverage without a connection.

**Blocked by:** [02: Join a game and display live state](02-join-game-display-live-state.md)

**Status:** ready-for-agent

- [ ] Offer a download from the lobby and game screen when the game area is known. Show the area with a surrounding margin and a bounded zoom range before download.
- [ ] Show Not downloaded, Downloading, Ready offline, or Incomplete with retry. Ready offline requires both the necessary dataset files and matching MapLibre offline coverage.
- [ ] Keep online streaming available before and during download. Use MapLibre’s ambient cache for streamed resources and offline packs for downloaded coverage.
- [ ] On a native device or emulator, download a map, disable connectivity, and verify that the downloaded area renders near the game boundary. Verify that a failed or partial download does not appear ready.
