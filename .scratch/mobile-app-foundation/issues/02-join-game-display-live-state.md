# 02: Join a game and display live state

**Parent:** [Mobile app foundation](../SPEC.md)

**What to build:** A player can select a game, see progress through the first snapshot, and view a minimal game screen with live updates and a streamed map.

**Blocked by:** [01: Verify a server, sign in, and load the lobby](01-verify-server-sign-in-load-lobby.md)

**Status:** ready-for-agent

- [x] Use the selected game's Socket.IO connection. Show joining progress until the app accepts that game's first snapshot.
- [x] Render player-visible game state and apply subsequent updates. Enable game actions only once live. If a patch fails to apply, reconnect for a fresh snapshot.
- [x] Stream the MapLibre base map online without requiring an offline download. Allow the player to return to the lobby during a slow join.
- [x] Verify that socket connection alone does not mark the game live, and that a fresh snapshot and a subsequent update change the visible game state.

**Closed: 2026-11-29**

Verified with a Socket.IO integration test and an Android debug build. The emulator stayed in Joining after connecting, returned to the lobby during a slow join, displayed the snapshot and streamed map, rendered the state patch, and recovered from a failed patch after a fresh snapshot.
