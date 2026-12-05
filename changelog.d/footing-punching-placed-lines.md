### Fixed

#### Footing punching reads the stirrups that are placed, and a drop only where it reaches (2026-11-30)

On the reinforcement sheets, the punching section past a footing's stirrups was placed after the last requested line even when that line fell outside the footing and had no legs; the section then lay outside the footing and was not checked at all. It is now read d/2 past the outermost line that has legs. An adopted drop narrower than half its depth no longer gives the section at the column the drop's depth, since that section lies outside the drop: the base's depth is used there.
