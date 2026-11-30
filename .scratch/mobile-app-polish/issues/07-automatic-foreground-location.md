# 07: Automatic foreground location sharing

**Parent:** [Mobile app polish](../SPEC.md)

**What to build:** Players who grant foreground location permission automatically share fresh fixes during a joined, running game while the app is visible.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Start publishing without a manual sharing action once permission and a fresh live state confirm the selected game is running. Preserve the existing recipient and delivery confirmation rules.
- [ ] Indicate permission denial, GPS unavailability, or a stalled connection. Keep normal sharing status unobtrusive and show the last confirmed update when available.
- [ ] Suspend on pause or connection loss. Stop on game end, leave, sign-out, server switch, or loss of access. Resume with a fresh fix after the selected game is live and running again. Verify that a delayed fix cannot publish to a previous game and that offline or unconfirmed fixes are not replayed.
- [ ] Keep saved game views read-only for publication. The device's GPS remains independently available for the local camera when permitted.
- [ ] Verify foreground permission and location behavior on a native build and verify the received updates through a controlled game session.

**Integration verification (2026-11-30)** — Android 17 fixture: foreground permission triggered automatic GPS publication, followed by the game menu showing the server-confirmed time. Airplane mode showed waiting for the game connection, and leaving returned to the lobby. Controlled Socket.IO tests covered dropping fixes across a pause and accepting only a matching confirmation. Native denial and access-loss checks remain unverified.
