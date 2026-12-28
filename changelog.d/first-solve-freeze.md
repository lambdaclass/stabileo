### Fixed

#### The page no longer goes down now and then on its first calculation (2026-12-26)

On computers with Apple Silicon, the browser tab could crash on the first calculation of a model
solved in several workers, most of all with members that only pull. The crash fits the workers
reaching together the point where the browser compiles its bridge between the engine and the page.
One worker now has it compiled, in some 20 ms and once per page, before any work is shared out: no
crash in 200 repeats of a case that crashed in 3 of 30. Results do not change.
