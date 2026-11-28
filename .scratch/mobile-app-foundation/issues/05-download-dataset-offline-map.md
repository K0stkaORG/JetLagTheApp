# 05: Download and use one dataset’s offline map

**Parent:** [Mobile app foundation](../SPEC.md)

**What to build:** A player can download a dataset’s offline map while continuing to use the streamed map, then view the downloaded coverage without a connection.

**Blocked by:** [02: Join a game and display live state](02-join-game-display-live-state.md)

**Status:** ready-for-agent

- [x] Offer a download from the lobby and game screen when the game area is known. Show the area with a surrounding margin and a bounded zoom range before download.
- [x] Show Not downloaded, Downloading, Ready offline, or Incomplete with retry. Ready offline requires both the necessary dataset files and matching MapLibre offline coverage.
- [x] Keep online streaming available before and during download. Use MapLibre’s ambient cache for streamed resources and offline packs for downloaded coverage.
- [x] On a native device or emulator, download a map, disable connectivity, and verify that the downloaded area renders near the game boundary. Verify that a failed or partial download does not appear ready.

**Closed: 2026-11-29**

Verified in the Android debug app using a controlled tile source. A failed pack stayed Incomplete, Retry completed the download, and the saved game rendered tiles near the padded boundary in airplane mode. OpenFreeMap Bright remains the streaming default. Offline packs require an offline-enabled style URL because the public tile host limits request concurrency and the installed React Native API does not expose that control.
