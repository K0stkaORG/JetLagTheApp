# 08: Background location sharing

**Parent:** [Mobile app polish](../SPEC.md)

**What to build:** Players can keep sharing their location while the screen is locked or they switch apps, within the operating system's background location support.

**Blocked by:** [07: Automatic foreground location sharing](07-automatic-foreground-location.md)

**Status:** ready-for-agent

- [ ] Explain why the game uses background location and respect the OS permission choice. If only foreground access is granted, continue sharing while the app is visible.
- [ ] With background permission, verify fresh fixes reach the selected running game while the phone locks or another app is foregrounded on supported Android and iOS builds.
- [ ] Preserve the foreground sharing lifecycle and recipient rules in the background. Confirm that pause, disconnect, leave, sign-out, and access loss prevent further sends, and that recovery waits for fresh live game state.
- [ ] Keep sharing status accurate when background permission is absent or revoked, the OS suspends updates, or the app returns to the foreground.

**Integration verification (2026-11-30)** — Android 17 release-mode APK: the fixture recorded fresh coordinates with Launcher visible and again while the screen was asleep. It recorded no positions between pause and resume. Emulator testing exposed a missing manifest permission and restored tasks without a foreground service. Both were fixed and Android sharing was rerun. Native iOS and permission revocation remain unverified.
