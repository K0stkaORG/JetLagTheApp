# 05: Offline map download and management

**Parent:** [Mobile app polish](../SPEC.md)

**What to build:** Players can save and inspect an offline map from the lobby card or the in-game menu and manage their saved maps by dataset from the lobby.

**Blocked by:** [04: In-game menu and Debug](04-in-game-menu-and-debug.md)

**Status:** ready-for-agent

- [ ] Put a compact download control on the lobby map preview and the in-game entry in the hamburger menu. Offer downloads when the dataset has a known game area and compatible map source.
- [ ] Indicate download progress and provide retry after failure. Show a saved checkmark when the current dataset files and compatible map coverage are ready. Tapping it displays coverage and status.
- [ ] Open a dedicated saved-map manager from the lobby toolbar. Players can remove a saved map by dataset even after its game disappears from the lobby.
- [ ] On a native build, verify streaming during download, usable coverage in airplane mode, and that removing one dataset leaves the saved game view and any packs still shared by other datasets available.

**Integration verification (2026-11-30)** — Android 17: downloaded from the lobby, opened coverage from the checkmark, cold-started the saved game with the downloaded basemap in airplane mode, and removed one of two datasets with identical coverage while the other stayed ready. Automated regressions cover retry visibility, revision compatibility and shared pack retention. Native failure retry and intermediate download progress remain unverified.
