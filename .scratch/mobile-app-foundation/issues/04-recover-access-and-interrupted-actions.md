# 04: Recover from rejected access and interrupted actions

**Parent:** [Mobile app foundation](../SPEC.md)

**What to build:** A player can switch away from an unreachable server, recover from a confirmed loss of access, and understand what happened when a connection drops during a game action.

**Blocked by:** [03: Restore the last open game and reconnect](03-restore-last-game-reconnect.md)

**Status:** ready-for-agent

- [ ] Offer Switch server on the reconnect screen. A verified switch clears the prior sign-in, lobby, and restore target. Sign-out also clears session-scoped restore data.
- [ ] An explicit session rejection clears the session and returns to sign-in. Definitive game access loss clears the selected game and returns to the lobby with an explanation. Temporary failures preserve the saved game view.
- [ ] An interrupted action with no confirmation shows an unknown outcome. Wait for fresh state before enabling actions and never replay the action automatically.
- [ ] Verify the distinct outcomes for temporary failures, session rejection, and game access loss. Verify that late responses from a previous session or game are ignored and interrupted actions are not replayed.
