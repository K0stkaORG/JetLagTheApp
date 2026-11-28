# 06: Manage offline maps and share coverage across datasets

**Parent:** [Mobile app foundation](../SPEC.md)

**What to build:** A player can manage offline maps by dataset, reuse compatible public coverage, and remove downloads without losing coverage another dataset still needs.

**Blocked by:** [05: Download and use one dataset’s offline map](05-download-dataset-offline-map.md)

**Status:** ready-for-agent

- [x] Provide a dataset-based download list with availability and removal. Retain public base-map coverage across games, sign-out, and server changes. Apply the saved game view access rules to game-specific data.
- [x] Match packs by style and source, padded bounds, and zoom coverage. Reuse matching coverage across datasets and revisions. Fetch changed dataset files separately and request additional map coverage only as needed.
- [x] Update references after replacement coverage is ready. Removing one dataset's download leaves packs still referenced by others. Remove a pack when its final reference is gone and let MapLibre reclaim resources.
- [x] Map removal is independent of saved game view storage. Verify shared coverage, reuse on dataset revision, deletion of the last reference, and map removal without changing saved game view data where restore is available.

**Closed: 2026-11-28**

Verified in the Android debug app with a controlled tile source. Two datasets and a replacement revision shared one native pack. Removing the first dataset retained the pack, removing the final dataset released it, and the saved game view stayed byte-for-byte identical.
