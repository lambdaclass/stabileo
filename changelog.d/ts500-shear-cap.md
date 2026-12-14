### Fixed

#### TS 500 beam shear resistance never exceeds Vmax (2026-11-30)

The resistance a TS 500 beam's stirrups gave was the concrete and steel sum without the 0.22·fcd·bw·d cap. The cutoff rule for stopping bars in a tension zone and the stirrup thinning in a span read that uncapped value, so heavy stirrups could make a stopped bar look legal at excessive shear. The resistance is now capped wherever it is read.
