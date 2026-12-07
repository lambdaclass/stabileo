### Fixed

#### A continuous beam's per-combination check counts the span bars at each station (2026-12-01)

In the reinforced concrete sheets, a beam inside a continuous line checked each combination at its stations with only the bars that run the whole line when the station fell between the start, middle and end sections. The span bars that pass that station were left out, so the same beam failed the combination check while its flexure check passed, and the line laid more continuous steel or offered a larger section than needed. Each station now reads the bars that act there, each counted by the share of its strength developed at that point, the same bars the line's envelope check reads.
