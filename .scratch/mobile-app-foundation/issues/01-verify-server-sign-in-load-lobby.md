# 01: Verify a server, sign in, and load the lobby

**Parent:** [Mobile app foundation](../SPEC.md)

**What to build:** A player can connect to a Jet Lag server, register or sign in, reopen the app with their saved sign-in, and choose from the games available in the lobby.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] Verify the server URL before accepting it. Show an actionable error for an invalid or unreachable server.
- [x] Support registration and sign-in using the existing REST contracts. Persist one sign-in securely and scope it to the verified server.
- [x] Restore and revalidate a saved sign-in on launch. Keep it through temporary failures and offer a retry.
- [x] Show the dataset, mode, elapsed time, and player count when available. A failed lobby request offers a retry and preserves the session.
- [x] Verify first-run sign-in, relaunch with a saved sign-in, and retry after a temporary lobby failure through the mobile flow.

**Closed: 2026-11-29**

Reimplemented from scratch. Verified the Android release on an emulator against the existing backend and a disposable PostgreSQL database. Covered invalid and unreachable addresses, registration, a rejected password, direct sign-in, and saving and restoring a sign-in. Injected temporary revalidation and lobby failures and a malformed lobby response to verify Retry, then checked the populated lobby fields with a controlled response. Upgrading from the old mobile client requires signing in again.
