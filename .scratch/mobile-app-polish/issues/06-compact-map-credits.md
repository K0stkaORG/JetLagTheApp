# 06: Compact map credits

**Parent:** [Mobile app polish](../SPEC.md)

**What to build:** Players can open the required credits for the current map source from a small native information control.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [x] Remove the MapLibre logo from the app's maps. Make the active source's required credits available through a compact, accessible information control. Open credits only on request.
- [x] Verify the default and a configured map source on native builds. Preserve the provider's credits and any required links.
- [x] Keep credits reachable on lobby and game maps, including while game overlays or reconnect notices are visible.

**Closed: 2026-11-30** — Android 17: initial credits and the map information control worked with the default source, including in the offline saved game above reconnect notices. A separate configured-style build displayed its custom attribution link. Removing a pack no longer opens credits over the Saved maps manager.

**Follow-up** — Open attribution from the information button only. Opening a map or changing the selected game leaves the attribution dialog closed.
