# 06: Compact map credits

**Parent:** [Mobile app polish](../SPEC.md)

**What to build:** Players see the required credits for the current map source and can reopen them from a small native information control.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [x] Remove the MapLibre logo from the app's maps. Present the active source's required credits when the map appears, then make them available through a compact, accessible information control.
- [x] Verify the default and a configured map source on native builds. Preserve the provider's credits and any required links.
- [x] Keep credits reachable on lobby and game maps, including while game overlays or reconnect notices are visible.

**Closed: 2026-11-30** — Android 17: initial credits and the map information control worked with the default source, including in the offline saved game above reconnect notices. A separate configured-style build displayed its custom attribution link. Removing a pack no longer opens credits over the Saved maps manager.
