# 04: Recover from rejected access and interrupted actions

**Parent:** [Mobile app foundation](../SPEC.md)

**What to build:** A player can switch away from an unreachable server, recover from a confirmed loss of access, and understand what happened when a connection drops during a game action.

**Blocked by:** [03: Restore the last open game and reconnect](03-restore-last-game-reconnect.md)

**Status:** ready-for-agent

- [x] Offer Switch server on the reconnect screen. A verified switch clears the prior sign-in, lobby, and restore target. Sign-out also clears session-scoped restore data.
- [ ] An explicit session rejection clears the session and returns to sign-in. Definitive game access loss clears the selected game and returns to the lobby with an explanation. Temporary failures preserve the saved game view.
- [x] An interrupted action with no confirmation shows an unknown outcome. Wait for fresh state before enabling actions and never replay the action automatically.
- [ ] Verify the distinct outcomes for temporary failures, session rejection, and game access loss. Verify that late responses from a previous session or game are ignored and interrupted actions are not replayed.

Mobile recovery uses the existing position broadcast as confirmation. The Android debug app verified server switching and distinct session and game rejection screens against a controlled Socket.IO fixture. Tests also cover temporary failures preserving the saved view, a lost confirmation, late updates, and no action replay.

The existing backend reports a missing runtime and a missing membership with the same handshake error. The client preserves the saved view and retries that ambiguous response. It returns to the lobby and clears the view if it receives a definitive `game-access-lost` code. The current backend does not emit that code.
