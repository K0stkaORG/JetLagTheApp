# 09: System-aware dark mode

**Parent:** [Mobile app polish](../SPEC.md)

**What to build:** Players get a readable light or dark appearance that follows their device, including while using a saved offline map.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Follow the device appearance at startup and update when it changes while the app is open. Keep sign-in, lobby, status bars, menus, notices, Debug, and offline map management readable in both modes.
- [ ] Use a dark basemap where a compatible style is available. Keep labels, game overlays, the location marker, controls, and attribution legible on light and dark maps.
- [ ] Verify appearance changes on Android and iOS. In airplane mode, keep an available downloaded map usable even if its compatible style is light. Preserve existing download and compatibility rules.

**Integration verification (2026-11-30)** — Android 17: switched appearance live, verified the dark basemap while online and the light downloaded basemap in airplane mode. The saved game and checkmark survived the switch. Native iOS remains unverified.
