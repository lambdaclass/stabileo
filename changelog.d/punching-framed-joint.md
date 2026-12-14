### Fixed

#### A slab-column joint skips punching only where level beams frame it at right angles (2026-11-30)

A joint was left without a punching check wherever members reached it along both plan axes, each member binned to x or y by its larger component, so a truss member, an inclined brace or two beams far from perpendicular spared it. Only level frame beams along two perpendicular directions now spare a joint; every other joint is checked for punching.
