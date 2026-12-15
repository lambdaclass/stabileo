### Fixed

#### Proposed footings are not reported as sized while their bars fail anchorage (2026-11-29)

A single footing capped in one direction, or a footing strip or mat whose allowed growth for anchorage ran out, was reported as sized although the bars in that direction still could not be anchored. The sizing is now reported as not reached whenever the proposed bars fail anchorage. The footing's verdict is unchanged: it already failed on its anchorage check.
