### Fixed

#### Wall verticals meet a storey above with its own spacing (2026-11-30)

When the storey above a wall had a different vertical spacing, every bar from below was cranked one diameter and lapped up, so some stood inside bars of the storey above that they did not lap. Now each bar of the storey above laps the nearest bar from below, which is cranked to lie beside it, and the other bars from below stop straight under the floor. The schedule and the 3D view take this placement from one function. The lower wall carries a check of the joint: it fails when a bar above has no bar to lap, when a crank exceeds 7,5 cm, or when two bars in the lap are closer than the code's minimum clear spacing (CIRSOC 201-2025 / ACI 318-19 §25.2.1, EN 1992-1-1 8.2(2)).
