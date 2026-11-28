# 01: Verify a server, sign in, and load the lobby

**Parent:** [Mobile app foundation](../SPEC.md)

**What to build:** A player can connect to a Jet Lag server, register or sign in, reopen the app with their saved sign-in, and choose from the games available in the lobby.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Verify the server URL before accepting it. Show an actionable error for an invalid or unreachable server.
- [ ] Support registration and sign-in using the existing REST contracts. Persist one sign-in securely and scope it to the verified server.
- [ ] Restore and revalidate a saved sign-in on launch. Keep it through temporary failures and offer a retry.
- [ ] Show the dataset, mode, elapsed time, and player count when available. A failed lobby request offers a retry and preserves the session.
- [ ] Verify first-run sign-in, relaunch with a saved sign-in, and retry after a temporary lobby failure through the mobile flow.
