### Fixed

#### Stabileo AI: the load compared after applying is told by its sense in words, and small or opposite loads are no longer passed over (2026-12-28)

The line shown after applying a draft said an upward load as "-60 kN downward", a load to the left as "-5 kN sideways" and a reversed model as "-60 kN of vertical reaction for 60 kN downward". It now says "60 kN upward", "5 kN toward −X" and "vertically the reactions carry 60 kN upward and the interpreted load is 60 kN downward", in the 16 languages and without a minus sign. Two loads that push opposite ways are told as their resultant and its two parts, and two that cancel are told as such, where nothing was said before. Two totals now agree within 1 % or 0.005 kN, half a unit of the last digit shown, in place of 0.05 kN: a 0.06 kN load carried as 0.02 kN was said to agree, and a load under 0.05 kN got no line. The physics is the same: the same solve and the same totals.
