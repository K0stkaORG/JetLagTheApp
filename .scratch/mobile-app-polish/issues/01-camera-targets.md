# 01: Bottom-right camera controls

**Parent:** [Mobile app polish](../SPEC.md)

**What to build:** Players reset north and move the camera between their location, the possible hiding area, and the game area using the bottom-right controls.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [x] Place the north-reset compass and camera button at the bottom right of the full game map.
- [x] A tap centers on the player's local device location whenever the camera is away from it. Once centered, a tap fits the possible hiding area if available. The next tap from that view returns to the player's location.
- [x] A stationary hold opens the full pill before the finger moves. A quick left drag expands it progressively.
- [x] Order the available icons from left to right as game area, possible hiding area, and my location. Highlight the icon under the finger and select the icon at the release position. Release outside the pill cancels a drag.
- [x] Omit unavailable area targets. Fit the game area itself using map padding to keep the geometry clear of controls. Use only the possible hiding area already visible to the current player.
- [x] Give the icon-only controls accessible names and an equivalent way to select a camera target without dragging.

[Approved interaction prototype](../camera-gesture-prototype.html)

**Closed: 2026-11-30** — Implemented the full-map compass and camera target control with local positioning, role-filtered area fitting, and accessibility actions. Verified on an Android 17 emulator with a local game fixture and injected GPS. Checked compass reset, tap cycling, animated hold, proportional drag, release-position selection, outside cancellation, geometry padding, unavailable targets, and Android accessibility actions. iOS remains unverified.

**Integration verification (2026-11-30)** — Integration regression on Android 17: stationary hold opened the camera pill, the possible hiding area target fit its geometry, and a quick left drag selected the game area.
