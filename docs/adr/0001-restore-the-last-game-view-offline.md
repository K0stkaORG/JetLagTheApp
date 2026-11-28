# Restore the last game view offline

When a player loses connectivity in a game, the mobile app keeps their last known game view available in read-only mode. Persist that view for the current game so a player who closes and reopens the app offline can still see it. The app uses the existing REST and Socket.IO contracts as its starting point and resumes live play after receiving fresh game state.

Restore only the last open game for the saved sign-in. A deliberate exit clears the restore target immediately and returns the player to the lobby, even offline. If the lobby cannot load, it shows a reconnect message. Persist the selected game separately from its saved view so a newly selected game can resume connecting after relaunch, even if its first snapshot never arrived. Show game data only when it belongs to the selected game. The view has no offline expiry. Sign-out, a successful server switch, or a definitive loss of session or game access ends restore.

While offline, advance a previously running game clock as a labeled estimate and hold a previously paused or ended clock fixed. Apply the fresh server clock on reconnect, even if the displayed time jumps backward. If the connection drops before an action is confirmed, show that its outcome is unknown, wait for fresh state before enabling actions, and avoid replaying it automatically.

Reconnect automatically with backoff while the app is open, retry promptly on foregrounding, and offer manual retry and a way to switch servers from the reconnect screen. A rejected session returns to sign-in. A definitive loss of game access returns to the lobby with an explanation. A matching, readable saved view can render partially if optional assets are missing. A missing, unreadable, or mismatched view leaves the selected game waiting for a fresh snapshot.

Support downloaded offline maps through MapLibre React Native so the map can remain usable when the player restores a game without connectivity.
