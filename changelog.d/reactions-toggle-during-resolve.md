### Fixed
#### Showing or hiding reactions while a live re-solve is pending is kept (2026-11-30)

A reaction visibility change made after an edit, before the live re-solve finished, was
undone when the new results arrived. The choice now carries over to the new results.
