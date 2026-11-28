# 03: Restore the last open game and reconnect

**Parent:** [Mobile app foundation](../SPEC.md)

**What to build:** A player can lose signal, reopen the app offline, and see the game they left open read-only until fresh state arrives.

**Blocked by:** [02: Join a game and display live state](02-join-game-display-live-state.md)

**Status:** ready-for-agent

- [x] Persist the selected game independently from the saved game view. Restore only readable data matching the server, user, and game, with no offline expiry. Missing, unreadable, or mismatched data shows progress for the selected game. A matching view still renders available information when optional assets are absent.
- [x] Show reconnecting status and the last sync time. Continue a running clock as a labeled estimate, hold a paused or ended clock fixed, and accept corrections in either direction on resync.
- [x] Retry with backoff while open, promptly on foreground, and on manual retry. Replace the saved view with a fresh snapshot before re-enabling actions.
- [x] Back to lobby clears the restore target immediately, even offline. Show a reconnect message when the lobby cannot load. A newly selected game remains the retry target across relaunch even if its first snapshot never arrived.
- [x] Verify offline restart, leaving while offline, switching games before a snapshot, and recovery to live state. Results from an earlier game must not change the current view.

**Closed: 2026-11-29**

Verified on the Android debug app with a controlled Socket.IO server. Covered offline force-stop and restore, a fixed paused clock and an advancing estimated running clock, leaving offline, switching before the first snapshot, wrong-game packets, and automatic recovery. The mobile integration test also checks that a fresh server clock can correct the display backward.
