### Fixed

#### The page no longer goes down now and then on its first calculation (2026-12-26)

On computers with Apple Silicon, the browser tab could crash on the first calculation of a model
solved in several workers, most of all with members that only pull. The workers reached together the
point where the browser compiles its bridge between the engine and the page, and one could run it
while another was still writing it. One worker now has it compiled, in some 20 ms and once per page,
before any work is shared out. Results do not change.
