# Mobile app polish

## Notes

- [Feature spec, ready-for-agent](SPEC.md)
- [01: Bottom-right camera controls](issues/01-camera-targets.md)
- [02: Keyboard-friendly sign-in](issues/02-keyboard-friendly-sign-in.md)
- [03: Live lobby clock](issues/03-live-lobby-clock.md)
- [04: In-game menu and Debug](issues/04-in-game-menu-and-debug.md)
- [05: Offline map download and management](issues/05-offline-map-download-and-management.md)
- [06: Compact map credits](issues/06-compact-map-credits.md)
- [07: Automatic foreground location sharing](issues/07-automatic-foreground-location.md)
- [08: Background location sharing](issues/08-background-location.md)
- [09: System-aware dark mode](issues/09-system-aware-dark-mode.md)
- [Camera gesture prototype](camera-gesture-prototype.html)
- [Restore the last game view offline](../../docs/adr/0001-restore-the-last-game-view-offline.md)
- [Manage offline maps by dataset](../../docs/adr/0002-manage-offline-maps-by-dataset.md)

## Decisions-so-far

- Keep the server and account forms usable with the keyboard open. Use the return key to advance or submit, and show bare hostnames in server address guidance.
- The in-game hamburger menu replaces the top-left back button and contains the in-game offline-map action.
- The in-game Debug menu is available in both debug and release builds during this iteration.
- Remove the MapLibre logo and keep provider credits accessible through a native information control.
- The compass and camera controls sit at the bottom right.
- When the camera is away from the player's location, the primary camera action centers on the player. A stationary hold reveals the full pill of camera icons. Sliding left immediately also stretches the button into the pill. The icon under the finger is highlighted, and releasing over it selects that target. The possible hiding area and full game area are available directly from this gesture.
- The approved [camera interaction](issues/01-camera-targets.md) switches a centered player's tap to the possible hiding area when available. The camera targets live on the map control, outside the hamburger menu.
- Refresh the lobby clock on game selection, periodically on the selected game, and when returning to the app. Show a countdown before scheduled starts.
- Tapping the saved offline map checkmark opens its coverage and status. The lobby's saved-map list handles removal.
- Continue sharing location with permission when the phone locks or the player switches apps during a joined, running game.
- Follow the device's light or dark appearance and keep downloaded maps usable in either theme.

## Fog

- Confirm the native gesture feel and background delivery on Android and iOS during implementation.
