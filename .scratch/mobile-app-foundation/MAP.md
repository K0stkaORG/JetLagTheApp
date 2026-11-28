# Mobile app foundation

## Notes

- [Feature spec](SPEC.md)

- [01: Verify a server, sign in, and load the lobby](issues/01-verify-server-sign-in-load-lobby.md)
- [02: Join a game and display live state](issues/02-join-game-display-live-state.md)
- [03: Restore the last open game and reconnect](issues/03-restore-last-game-reconnect.md)
- [04: Recover from rejected access and interrupted actions](issues/04-recover-access-and-interrupted-actions.md)
- [05: Download and use one dataset’s offline map](issues/05-download-dataset-offline-map.md)
- [06: Manage offline maps and share coverage across datasets](issues/06-manage-and-share-offline-maps.md)

## Decisions-so-far

- Deliver server selection, sign-in, lobby, and joining a game as the first end-to-end milestone.
- [Restore the last game view offline](../../docs/adr/0001-restore-the-last-game-view-offline.md)
- [Manage offline maps by dataset](../../docs/adr/0002-manage-offline-maps-by-dataset.md)

## Fog

- Confirm whether the backend exposes definitive session and game access failures to the mobile client.
- Choose the default offline map margin and zoom range when implementing downloads.
