# 03: Live lobby clock

**Parent:** [Mobile app polish](../SPEC.md)

**What to build:** The selected game card shows a current clock or scheduled countdown and acknowledges fresh data when the player moves to a different game.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Tick a running clock locally, keep paused and ended clocks fixed, and show a countdown for a scheduled game. The server confirms the transition to running.
- [ ] Refresh the lobby when a swipe settles, a carousel dot selects a different game, the app returns to the foreground, or a periodic refresh is due while the lobby is visible.
- [ ] Briefly highlight the selected clock when fresh data arrives for a newly selected game. Keep ticking and same-card refreshes quiet, and apply server corrections even when the time moves backwards.
- [ ] Keep the selected game by ID through a reorder. If it disappears, select an available card or show the empty state. Rapid swipes, delayed responses, and failed refreshes preserve the association between the card and its clock.

**Integration verification (2026-11-30)** — Android 17 release-mode APK: the running clock advanced, a slow swipe selected the paused fixture and its clock stayed at 42 seconds, and tapping a dot returned to the running fixture. Unit checks covered scheduled countdown and server corrections. Native reorder, rapid out-of-order refresh, and highlight timing remain unverified.

**Follow-up** — Lobby cards retain their loaded details when the player switches games. The selected card and its neighbors keep their native map previews mounted.
