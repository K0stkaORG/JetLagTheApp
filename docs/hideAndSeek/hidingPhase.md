# Hide and Seek - Hiding Phase

- Starts when the game begins and ends after the hiding time limit is reached.
- Can be determined by state.gamePhase being equal to "hiding".

## Types

- [`HideAndSeekClientToServerEvents`](../../packages/shared-types/src/models/hideAndSeek/socket.ts)
- [`HideAndSeekServerToClientEvents`](../../packages/shared-types/src/models/hideAndSeek/socket.ts)

## Picking a hiding zone center

- If none picked during the hiding phase, the game will:
    1. Attempt to pick the closest zone center to the hider team position
    2. If that fails, it will pick a random zone center from the dataset.
        - Hiders will be notified that this has happened via a `general.notification`.

### Successful hiding zone center pick

```mermaid
    sequenceDiagram
    autonumber

    actor APP as App
    participant WS as Socket

    APP->>WS: hideAndSeek.hiders.pickHidingZoneCenter

    WS->>APP: general.state.update
```

### Unsuccessful hiding zone center pick (GPS check fails)

```mermaid
    sequenceDiagram
    autonumber

    actor APP as App
    participant WS as Socket

    APP->>WS: hideAndSeek.hiders.pickHidingZoneCenter

    WS->>APP: hideAndSeek.hiders.pickHidingZoneCenter.GPSCheckFailed

    APP->>WS: hideAndSeek.hiders.pickHidingZoneCenter.overrideGPS

    WS->>APP: general.state.update
```

### Hiding zone center pick fails (other reasons)

```mermaid
    sequenceDiagram
    autonumber

    actor APP as App
    participant WS as Socket

    APP->>WS: hideAndSeek.hiders.pickHidingZoneCenter

    WS->>APP: general.error
```

## Picking a hiding spot

- Only possible during the hiding phase, and only after a hiding zone center has been picked.
- The spot must lie inside the picked hiding zone (within the dataset's `hidingZoneRadiusMeters` of the zone center) and inside the game area polygon.
- The spot is hidden from seekers — only hiders receive `state.hidingSpot`.
- If the zone center changes and the picked spot falls outside the new zone, the spot is cleared and hiders are notified via a `general.notification`.
- If no spot was picked when the hiding phase ends, the spot is derived from the hider team's latest position; if that is unavailable, the center of the chosen hiding zone is used.

### Successful hiding spot pick

```mermaid
    sequenceDiagram
    autonumber

    actor APP as App
    participant WS as Socket

    APP->>WS: hideAndSeek.hiders.pickHidingSpot

    WS->>APP: general.state.update
```

### Unsuccessful hiding spot pick (GPS check fails)

```mermaid
    sequenceDiagram
    autonumber

    actor APP as App
    participant WS as Socket

    APP->>WS: hideAndSeek.hiders.pickHidingSpot

    WS->>APP: hideAndSeek.hiders.pickHidingSpot.GPSCheckFailed

    APP->>WS: hideAndSeek.hiders.pickHidingSpot.overrideGPS

    WS->>APP: general.state.update
```

### Hiding spot pick fails (other reasons)

```mermaid
    sequenceDiagram
    autonumber

    actor APP as App
    participant WS as Socket

    APP->>WS: hideAndSeek.hiders.pickHidingSpot

    WS->>APP: general.error
```
