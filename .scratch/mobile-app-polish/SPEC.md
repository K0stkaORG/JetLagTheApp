# Mobile app polish

**Status:** ready-for-agent

## Problem Statement

On mobile, the server and account forms can be obscured by the keyboard. Players have to tap between fields, and the server address prompt makes a full HTTPS URL look mandatory. The lobby clock stays frozen between refreshes, so browsing games gives players an outdated view of when a game will start or how long it has run.

During play, the compass can sit under the clock, the map offers no quick way to find the player or fit a relevant area, and the map logo competes with the game controls. Offline downloads and removal feel out of place. Game details are hard to use and mainly serve as diagnostics. Players have to send their positions by hand. The app also needs a readable dark appearance for play in low light.

## Solution

Make sign-in keyboard-friendly, keep the selected lobby clock current, and put map actions where players use them. Move the compass and camera control to the bottom right. A tap takes the player to their location, and a hold or left drag reveals camera targets. Keep offline download status close to the map and use the in-game menu for offline maps, Debug, and leaving the game.

Send location automatically with permission during live play, including while the phone is locked or another app is foregrounded when the OS allows it. Show why sharing is interrupted. Follow the device's light or dark appearance throughout the app and preserve access to downloaded maps in either appearance.

## User Stories

1. As a player entering a server address, I want the focused field visible when the keyboard opens, so that I can see what I type.
2. As a player signing in on a small screen, I want to reach Continue with the keyboard open, so that I can submit without dismissing it first.
3. As a player connecting to a standard HTTPS server, I want to enter a bare hostname, so that I can join without typing a URL scheme.
4. As a player connecting to a self-hosted server, I want explicit HTTP, HTTPS, and deployment subpaths to work, so that I can use the address my host provides.
5. As a player entering a server address, I want the keyboard's action key to verify it, so that I can continue without lifting my hands from the keyboard.
6. As a player logging in, I want Next to focus my password, so that I can complete the form with the keyboard.
7. As a player logging in or creating an account, I want the password field's action key to submit through the same validation as Continue, so that either path behaves consistently.
8. As a player browsing the lobby, I want a running game clock to tick, so that I can tell how long a game has been running.
9. As a player viewing a paused or ended game, I want its clock to stay fixed, so that I can tell it is no longer advancing.
10. As a player waiting for a scheduled game, I want a countdown, so that I know when to expect it to start.
11. As a player swiping between games, I want the clock to refresh when the new card settles, so that I see the selected game's current time.
12. As a player using the carousel dots, I want the same clock refresh as when swiping, so that both navigation methods give me current information.
13. As a player switching cards, I want the updated clock to highlight briefly, so that I can tell when fresh data arrives.
14. As a player staying on a card or returning to the lobby with the app still open, I want the display to catch up to server-side changes, so that I can notice a game starting, pausing, or ending.
15. As a player browsing the lobby, I want the selected game to stay selected when the list changes order, so that a refresh does not interrupt my choice.
16. As a player using the map, I want compact map credits with an information control, so that I can read the credits without having a logo compete with gameplay controls.
17. As a player rotating the map, I want the compass at the bottom right and a tap to reset north, so that I can orient myself without covering the time.
18. As a player exploring away from my location, I want one tap to return to my phone's position, so that I can quickly orient myself.
19. As a seeker already centered on myself, I want a tap to fit the possible hiding area when available, so that I can see where to look.
20. As a player opening camera choices from any map view, I want a stationary hold to reveal the complete pill, so that I can see the choices before moving my finger.
21. As a player who knows the gesture, I want to drag left immediately and see the pill stretch with my finger, so that I can choose a target in one motion.
22. As a player selecting a camera target, I want the icon under my finger highlighted and the release position to determine the target, so that I can change my mind while sliding.
23. As a player who drags outside the pill, I want releasing there to cancel the gesture, so that I can keep the current map view.
24. As a player who cannot use the drag gesture, I want accessible descriptions and another way to select each available target, so that I can use the same camera functions.
25. As a player preparing for a game, I want a small download control on the lobby map, so that I can save the game's map before joining.
26. As a player already in a game, I want the offline map action in the hamburger menu, so that I can download coverage without going back to the lobby.
27. As a player saving a map, I want to see progress, errors I can retry, and a checkmark when the map is ready, so that I can tell when I can rely on it.
28. As a player with a saved offline map, I want tapping its checkmark to show coverage and status, so that I can see what is available before losing connectivity.
29. As a player managing storage, I want the lobby's saved-map list to let me remove downloads by dataset, so that I can free space even when a game is no longer available in the lobby.
30. As a player leaving a game, I want a clear **Leave game** action in the hamburger menu, so that I can return to the lobby even while disconnected.
31. As a tester using either a debug build or a signed release build, I want the in-game Debug menu accessible, so that I can inspect a game on the build I actually use.
32. As a tester, I want phase, player roster, and last-sync information together, so that I can diagnose what the current view is showing.
33. As a tester, I want to toggle visible game overlays locally, so that I can isolate rendering issues without changing the game for anyone else.
34. As a player in a running game, I want my position to send automatically after I grant permission, so that I can play without repeatedly opening a menu.
35. As a player who has granted background location, I want sharing to continue while my phone is locked or another app is open, so that I can keep playing with my phone in my pocket.
36. As a player granting only foreground location, I want sharing to work while the app is visible, so that I can participate without granting more access.
37. As a player with interrupted sharing, I want a visible status and the last confirmed update when available, so that I can distinguish a GPS problem from a connection problem.
38. As a player who leaves or loses access to a game, I want sharing for that game to stop, so that subsequent fixes do not reach it.
39. As a player reconnecting to a game, I want the app to resume with fresh positions once it has a live view, so that stale positions do not appear as current movement.
40. As a player using dark mode on my phone, I want readable forms, lobby cards, map controls, and game menus, so that the app is comfortable to use in low light.
41. As a player using the map in dark mode, I want map labels, overlays, and the location marker to remain legible, so that I can navigate while playing.
42. As a player using an offline map, I want it to remain available when the device appearance changes, so that a theme change does not leave me without coverage.

## Implementation Decisions

### Server address and account forms

- Use the same submit path for a button press and the keyboard action. The nickname field advances focus. The server field verifies the address, and the password field submits login or account creation. Preserve validation and duplicate-submission protection.
- Keep fields and submit actions reachable with the keyboard open on Android and iOS, including when a small screen or large text requires scrolling.
- Update guidance to show a hostname without a scheme. Bare addresses already default to HTTPS. Preserve explicit HTTP, HTTPS, deployment subpaths, and server verification.

### Lobby clock

- Use the lobby response's game time and phase as the clock sample. Tick locally between samples while running. Freeze paused and ended times. Show a countdown for a scheduled start and let the server confirm the transition to running.
- Refresh when a swipe settles, a carousel dot changes selection, the lobby returns to the foreground, or a periodic refresh is due while it is visible. Apply fresh server state even when it corrects the displayed time backwards.
- Keep card details available while swiping and load the neighboring map previews before selection settles. Keep selection by game ID when the list changes. If the selected game disappears, select an available card or show the empty state. Rapid swipes and out-of-order responses must never flash or display another game's clock on the current card.
- Briefly highlight the clock after fresh data arrives for a newly selected game. Periodic ticking and background refreshes on the same card do not need that highlight.

### Map, credits, and camera

- Replace the in-game back button with a hamburger menu for **Offline map**, **Map credits**, **Debug**, and **Leave game**. The camera targets remain on the map control. Leaving clears the restore target and follows the existing offline exit behavior.
- Remove the MapLibre logo. Keep the active source’s required credits accessible from the information control on lobby previews and from the in-game hamburger menu. Open the credits when the player selects either control. Preserve credits for the configured source and test that overlays do not cover the control.
- Put the compass and camera control in the bottom-right safe area. Reset bearing to north from the compass. Keep camera controls clear of the game clock, system gestures, and reconnect or location notices.
- The primary tap targets the device's location whenever the camera is away from it. Once centered, a tap can fit the possible hiding area when available. A tap from that view returns to the device location. A camera gesture uses local positioning independently of whether the server can receive location updates.
- A stationary hold reveals the full pill before movement. A quick left drag expands the pill progressively. Arrange the available icon targets as game area, possible hiding area, and my location from left to right. Highlight the target under the finger and commit the target at release, including if that differs from the last highlighted target. Releasing outside the pill leaves the camera unchanged.
- Omit unavailable area targets. Fit the relevant geometry with padding for controls. The full game area comes from the dataset boundary. The possible hiding area comes from the role-filtered Hide and Seek state available to the player. The padded download coverage is shown in the offline map preview.
- Give icon-only controls accessible names and a way to select targets without a drag. Treat the approved mockup as the interaction reference. Tune gesture timing and feedback on a device.

### Offline maps and Debug

- Place download access and status on the lobby map preview. Keep the in-game entry in the hamburger menu. Show progress and a retryable failure state. A saved checkmark requires the dataset files and compatible, ready map coverage. Tap it to inspect coverage and status.
- Open the saved-map manager from the lobby hamburger menu. The menu also contains Settings and Sign out. Settings shows the current server and opens the existing server-switch flow. Remove maps by dataset there. Continue streaming while online or downloading. Preserve shared pack references, revision compatibility rules, and the saved game view when an offline map is removed.
- Move the current details readout into Debug. Include timeline and game phase, the player roster and online status, and the last-sync time when available.
- Make Debug available in both build types for this iteration. Start with toggles for game area and player markers, and include the possible hiding area when rendered as a separate overlay. The toggles affect the current device's rendering. They use only data already visible to the player.

### Automatic location sharing

- Automatically publish fresh device fixes after permission is granted and fresh live state confirms the selected game is running. Reuse the game session's existing delivery and confirmation behavior and the server's recipient rules.
- With background permission, keep sharing while the phone is locked or another app is foregrounded, subject to OS support. With only foreground permission, publish while the app is visible. Handle denial and GPS unavailability in the game UI. Keep the normal sharing status unobtrusive and show the last confirmed update when sharing stalls.
- Suspend uploads on connection loss and while the game is paused. Stop sharing on game end, leave, sign-out, server switch, or loss of access. Resume only after the selected game is live and running again, using a fresh fix. Do not replay positions from a disconnected interval or send a fix after its game changes.
- Keep saved game views read-only for publication. A local location marker or camera move can still use device GPS when the OS grants access.

### Dark mode

- Follow the device appearance and update the app when it changes. Use theme colors for form fields, text, cards, notices, status bars, controls, menus, Debug, and offline map management. Keep focus, interaction, and error states legible in both themes.
- Use a dark basemap when a compatible style is available. Keep map overlays and attribution legible against either style. Retain usable downloaded coverage when offline, including when the available style is light. Preserve the offline map's existing style compatibility and download rules.

## Testing Decisions

- Prefer the highest existing seam that can observe the behavior. Exercise real mobile screens against a controlled server for keyboard actions, lobby selection and refresh, map controls, credits, menus, and foreground or background sharing. Assert visible state, camera outcomes, and positions received by the server.
- Verify the native interactions on Android and iOS with small-screen layouts. Cover software keyboard visibility, hardware or software return keys, system appearance changes, accessibility names, and selection without a drag. For the camera pill, cover short tap, hold without movement, immediate left drag, switching targets before release, and cancellation.
- Exercise the lobby with running, paused, ended, and scheduled games. Check foreground refresh, list reordering, removed selection, rapid swipes, delayed responses, and failed refreshes. Assert what the selected card displays and when it highlights.
- Extend the existing game-session integration seam with its controlled Socket.IO server when checking fresh-state requirements, position sending, confirmation, disconnect, and access loss. Assert emitted updates and what the player sees. Use native builds and device location input to verify locking the screen, switching apps, foreground-only permission, denied permission, and stopping on pause, leave, or sign-out.
- Use the existing saved-game and offline-map planning and coverage tests as regression coverage. On a native build, exercise download and retry, the ready checkmark, inspection of coverage, a shared pack, and removal. Verify the saved game and downloaded map in airplane mode, including after switching device appearance.
- Check attribution with the default and a configured map source. Check Debug in both debug and release builds and verify that toggling overlays does not change another player's view or reveal role-restricted data.

## Out of Scope

- A redesigned player-facing game details page or new gameplay actions.
- New server discovery, automatic HTTP fallback, or changes to how games are listed and joined.
- A new offline provider, increased download limits, or automatic downloads when the appearance changes.
- Guaranteed background updates after the player or operating system terminates the app.
- New location recipients, replay of offline position history, or basemap layer editing from Debug.

## Further Notes

- The [decision map](MAP.md) records approved decisions. The [camera ticket](issues/01-camera-targets.md) links to the approved gesture prototype.
- [Restore the last game view offline](../../docs/adr/0001-restore-the-last-game-view-offline.md) governs saved views, reconnects, and interrupted actions.
- [Manage offline maps by dataset](../../docs/adr/0002-manage-offline-maps-by-dataset.md) governs coverage, sharing, and removal.
