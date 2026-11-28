# Mobile app foundation

Status: ready-for-agent

## Problem Statement

A player needs to connect to a Jet Lag server, sign in, find a game, and recover from interruptions during play. A lost connection or app restart should leave the last usable game information available and make it clear which information is current. Players also need a way to prepare maps for games in areas with poor coverage without managing individual tiles.

## Solution

Rebuild the mobile foundation around the server address, authentication, lobby, and join flow in the Figma mockup. First deliver the path from server verification to a playable connection with a fresh game snapshot. Then support a read-only saved game view through disconnects and offline relaunches. Add optional offline maps managed by dataset, alongside online streaming.

## User Stories

1. As a new player, I want to verify a server address, so that I can connect to the intended Jet Lag server.
2. As a new player, I want to create an account on that server, so that I can sign in.
3. As a returning player, I want the app to restore my saved sign-in, so that I can get back to my game without entering credentials again.
4. As a signed-in player, I want the lobby to show the games available to me with their dataset, mode, elapsed time, and player count, so that I can choose a game.
5. As a player whose lobby fails to load, I want a retry while keeping my sign-in, so that I can recover from a temporary failure.
6. As a player joining a game, I want visible progress until the first snapshot arrives, so that I know when the game is ready.
7. As a player joining a game, I want to return to the lobby during a failed or slow connection, so that I can choose a different game.
8. As a player who loses signal during a game, I want to read the last known game information with a reconnecting status and last sync time, so that I can see what was confirmed.
9. As a player who reopens the app offline, I want to see the game I left open, so that I can recover its view even after a long time away.
10. As a player who reopens the app before a newly selected game ever loaded, I want it to retry that game, so that I can resume joining it.
11. As a player switching games, I want to see only data for the newly selected game, so that I can trust the information on screen.
12. As a player leaving a game, I want to return to the lobby even offline, so that the game stays closed on the next launch.
13. As a player viewing a running clock while offline, I want it to keep ticking as a labeled estimate, so that I can keep track of time.
14. As a player viewing a paused or ended game offline, I want its clock to stay fixed, so that the display matches the last confirmed state.
15. As a reconnecting player, I want the server's fresh clock to replace the estimate, so that I can continue from the actual game time.
16. As a player whose action was interrupted, I want to know when its outcome is unknown, so that I can check the refreshed game before deciding what to do.
17. As a disconnected player, I want automatic recovery and a manual retry, so that I can resume quickly when signal returns.
18. As a player whose server is unreachable, I want to switch servers from the reconnect screen, so that I can use another server.
19. As a player whose session is explicitly rejected, I want to return to sign-in, so that I can restore access.
20. As a player who has lost access to a game, I want to return to the lobby with an explanation, so that I can select an available game.
21. As a player whose saved view is missing, unreadable, or mismatched, I want to see progress for the selected game, so that I can wait for fresh information.
22. As a player whose saved view lacks some map assets, I want the available game information to remain readable, so that I can still refer to it.
23. As an online player, I want to stream the map before and during a download, so that I can use the map immediately.
24. As a player preparing for a game, I want to download the game map from the lobby or game screen when the area is known, so that I can use it offline.
25. As a player downloading a map, I want to review its coverage and zoom range and see progress and retry options, so that I know what will be available.
26. As a player using a downloaded map, I want coverage around the game area as well as inside it, so that I can pan near the boundary.
27. As a player managing storage, I want downloads grouped by dataset, so that I can tell which maps are ready offline and remove the ones I no longer need.
28. As a player using several datasets or servers, I want compatible public map coverage to be reused, so that I can save bandwidth and storage.
29. As a player using a revised dataset, I want it to reuse matching downloaded coverage and fetch what changed, so that updates use less data.
30. As a player removing a downloaded map, I want the saved game view and other datasets' downloaded coverage to remain available, so that I can free storage without losing unrelated information.

## Implementation Decisions

- Use the existing Expo and React Native mobile stack, shared contracts, and backend as the starting point. Make targeted contract changes if required to distinguish explicit session rejection and definitive game access loss from transient failures.
- Model server and session, lobby loading, selected game, game sync, and offline map availability independently. A connected socket is waiting for game state until its join snapshot is accepted. Enable game actions once the game is live.
- Use REST for server verification, authentication, session revalidation, lobby data, and datasets. Use the selected game's Socket.IO connection for game state and actions. Build the player-visible game view from the join snapshot and subsequent updates. If a patch cannot be applied, reconnect for a fresh snapshot.
- Keep one securely stored sign-in bound to its server. A successful server switch ends the previous session and clears the lobby and game selection. Scope asynchronous results to their original session and game so late results cannot overwrite the current view.
- Persist the selected game separately from a compatible saved game view scoped to server, user, and game. Restore only matching, readable data. Keep it through temporary failures with no offline expiry. Clear the restore target on deliberate exit, sign-out, successful server switch, or definitive loss of access. Keep a newly selected game eligible for retry before its first snapshot.
- Keep the saved game view read-only until a fresh snapshot arrives. Retry with backoff while open, retry promptly on foreground, and provide manual retry. If an action has no confirmed outcome after a disconnect, report the uncertainty and avoid automatic replay.
- Derive the offline clock from the last confirmed timeline and elapsed time when it was running. Label it estimated, hold paused or ended clocks fixed, and accept corrections in either direction after sync.
- Use MapLibre React Native for streaming, ambient caching, and offline packs. Treat dataset files and base-map coverage as separate resources. Key dataset revisions by server and dataset revision identity and check pack compatibility by style/source, padded bounds, and zoom range.
- Offer downloads for a known game area at bounded zoom levels, with an area margin. Show not downloaded, downloading, ready offline, or incomplete with retry. Require matching coverage and required dataset files for ready offline. Missing optional assets allow partial rendering.
- Retain public base-map packs across sign-out and server switches. Track dataset references, reuse compatible coverage, and request additional coverage as needed. Swap references once replacement coverage is ready. Remove a pack after its last dataset reference is gone and let MapLibre manage physical resource reclamation.

## Testing Decisions

- Prefer one automated seam at the mobile flow boundary. Drive the same user actions and lifecycle events the screens use, and assert visible state, recovery actions, and whether game actions are available or sent. Use controlled REST, socket, persistence, clock, and map responses to exercise deterministic failures and relaunches. Keep assertions independent of reducer shape, component layout, and individual tile storage.
- Cover first-run verification and sign-in, temporary authentication and lobby failures, initial join and updates, reconnect after disconnect or patch failure, explicit session and game access rejection, and late callbacks after game or server switches.
- Cover offline relaunch with a matching view, mismatched or missing data, deliberate exit while offline, switching games before the first snapshot, an interrupted action, and clock estimation and correction.
- Cover streaming during download, partial offline rendering, dataset revision reuse, additional coverage, and removal of one or the last dataset reference.
- Use the existing mobile auth and socket flows and backend auth, lobby, and join behavior as integration prior art. No automated mobile test suite surfaced in the repository scan. Verify the native MapLibre integration on device or emulator by downloading a map, enabling airplane mode, restarting, and checking coverage and restore behavior.

## Out of Scope

- Full gameplay UI redesign or changes to game rules.
- Offline game actions and automatic replay of interrupted actions.
- Multiple saved sign-ins or a per-game archive of saved game views.
- App-managed individual tile storage or eviction.
- Backend redesign beyond gaps needed for this mobile flow.

## Further Notes

- Deliver in order: connect, sign in, load the lobby, and join with a fresh snapshot; then restore and reconnect from a saved game view; then manage offline maps by dataset.
- [Figma mobile mockup](https://www.figma.com/design/1wpniWRed6Rt8hlqD2Hhhh/Jetlag?node-id=4-35)
- [ADR 0001 — Restore the last game view offline](../../docs/adr/0001-restore-the-last-game-view-offline.md)
- [ADR 0002 — Manage offline maps by dataset](../../docs/adr/0002-manage-offline-maps-by-dataset.md)
