# Local issue tracker

Use local Markdown files for all specs and tickets in this repository. Keep issue tracker operations local.

- Save each feature spec as `.scratch/<feature-slug>/SPEC.md`.
- Save each ticket as `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered in dependency order.
- Record triage status in a `Status` field using [the triage vocabulary](triage-labels.md).
- Link each ticket to its parent spec. List prerequisite tickets under `Blocked by` with relative Markdown links. A ticket is ready to start when all its prerequisites are closed.
- Record follow-up notes and closure in the same ticket file. Mark completed tickets with `Closed: YYYY-MM-DD` and a short outcome.
- For wayfinding, keep the map in `.scratch/<feature-slug>/MAP.md` with Notes, Decisions-so-far, and Fog sections. Link decision tickets from the map and record each resolved decision there.
