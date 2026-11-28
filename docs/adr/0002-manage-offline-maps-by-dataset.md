# Manage offline maps by dataset

Offer an optional map download from the lobby or game when the game area is known. Download the game area plus a surrounding margin at a bounded zoom range so the map remains useful near the game boundary.

Keep public base-map downloads across games, sign-out, and server changes. Present downloads and removal by dataset in the app and track which MapLibre packs provide each dataset's coverage. Preserve packs still referenced by another downloaded dataset and let MapLibre manage individual tile storage. Game-specific overlays and saved views follow the access rules in ADR 0001.

Stream base maps when online, including during a download, and use MapLibre's ambient cache for streamed resources. Show download progress and allow retry. Mark a dataset ready offline when its required dataset files and matching map coverage are available.

When a dataset revision changes, compare its required style, padded bounds, and zoom range with available packs. Reuse compatible coverage and request additional coverage as needed. Update the dataset's pack references after the replacement coverage is ready. Remove a superseded pack only after its last dataset reference is gone. MapLibre determines when unneeded resources can be freed. Removing an offline map leaves the saved game view available.
