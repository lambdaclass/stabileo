# A stated flange under a purlin as heavy as the beam

Results-change entry `stated-flange-under-heavy-purlin` (2027-01-01).

The unbraced length of a steel beam's flange runs along the straight line of members it is made of,
past the nodes where only lighter members arrive. At a heavier one the line ended, as a beam ends at
its girder, and the end of a line counts as held. A purlin on a light portal beam can be the heavier
of the two, and it holds the flange it lands on, not the other.

So a flange whose lateral bracing is stated, with no hold at the purlin, was read as held there. Now
what arrives holds such a flange only if it is upright, as a column under the beam, or if the bracing
stated has a point there. A flange with nothing stated is deduced as before.

Portals with solid-web beams, four purlin spacings to a slope, lower flange stated free between the
ends of the slope, as the generator states it. Worst ratio of the beams:

| Portal | Purlins | Lb of the lower flange, before → now | CIRSOC 301, before → now | EN 1993-1-1, before → now |
|---|---|---|---|---|
| 16 m, IPE 300 beams | IPE 300 | 2.02 → 8.06 m | 0.642 → 1.998 | 0.838 → 2.629 |
| 16 m, IPE 300 beams | IPE 160 | 8.06 m, no change | 1.812 | 2.382 |
| 12 m, IPE 240 beams | IPE 240 | 1.52 → 6.08 m | 0.674 → 1.683 | 0.775 → 2.208 |

It reached projects with lateral bracing stated by hand since December 7, 2026, and portals with
solid-web beams from the generator or Stabileo AI since December 26, 2026, when their purlins were as
heavy as their beams or heavier.
