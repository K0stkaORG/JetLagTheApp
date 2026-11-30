# 04: In-game menu and Debug

**Parent:** [Mobile app polish](../SPEC.md)

**What to build:** Players use the top-left hamburger menu to leave, access the existing offline map workflow, or open Debug. Testers can inspect current game information and toggle overlays from either build type.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Replace the in-game back button with a hamburger menu containing Leave game, Offline map, and Debug. Keep camera targets with the map control.
- [ ] Leave game returns to the lobby even while disconnected and clears the saved game view's restore target as before.
- [ ] Debug replaces the current game details entry and is visible in both debug and signed release builds. Show timeline and game phase, player roster and online status, and last-sync time when available.
- [ ] Toggle the game area and player markers independently, and include the possible hiding area whenever it is rendered as a separate overlay. Toggles change local rendering and respect the player's existing visibility rules.
