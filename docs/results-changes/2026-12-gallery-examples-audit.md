# Gallery mat foundation and pipe rack redesign

Every PRO gallery example was opened as the gallery opens it, solved, and checked on the steel sheet and the reinforcement sheets (#2943). Two of the examples in the results-snapshot corpus changed.

**Mat foundation.** Under the heaviest column, at the mat's centre, the 200 × 600 mm ribs of its two central lines failed shear and came out compression-controlled in sagging. Their beam lines could not lay out bars for the whole envelope. Those two lines are now 500 × 600 mm. A deeper rib only drew more moment. Every rib, beam line and slab of the mat verifies.

**Pipe rack.** Its transverse and longitudinal beams are now HEB 200, and its truss diagonals HEB 220. Typical connections are declared. The frame's compression is 16 % of its critical load, and that critical load cannot be bounded, so its combinations are solved with P-Delta. All 138 members verify.

Opening either example from the gallery gives the new members and results. A project saved from the earlier example keeps its own sections and analysis settings.

The pipe rack's P-Delta results also exposed #2944. A member's diagram, and so the envelope and the steel sheet's station demands, rebuilds the moment from the start of the member and stops short of the second-order end moment. It was registered as a known wrong result in the corpus until #3215, which adds the moment of the chord to the diagram, the envelope and the stations.
