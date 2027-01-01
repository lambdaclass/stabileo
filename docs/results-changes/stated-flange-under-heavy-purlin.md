# A stated flange under a purlin as heavy as the beam

Results-change entry `stated-flange-under-heavy-purlin` (2027-01-01).

The unbraced length of a steel beam's flange runs along the straight line of members it is made of,
past the nodes where only lighter members arrive. At a heavier one the line ended, as a beam ends at
its girder, and the end of a line counts as held. A purlin on a light portal beam can be the heavier
of the two, and it holds the flange it lands on, not the other.

So a flange whose lateral bracing is stated, with no hold at the purlin, was read as held there, and the
beam was listed as a piece per purlin spacing. Now it is read free past the purlin where both sides say
so: nothing stated holds that flange on either, or each also states a length in its own plane (`Lx`)
longer than itself, which is how the generator and Stabileo AI state a roof beam. An upright member
heavier than the beam, as a column under it, still holds it. A purlin whose stated points are those
between its frames is still held where it rests on each, and a flange with nothing stated is deduced as
before.

Portals with solid-web beams, four purlin spacings to a slope, lower flange stated free between the
ends of the slope, as the generator states it. Worst ratio of the beams:

| Portal | Purlins | Lb of the lower flange, before → now | CIRSOC 301, before → now | EN 1993-1-1, before → now |
|---|---|---|---|---|
| 16 m, IPE 300 beams | IPE 300 | 2.02 → 8.06 m | 0.642 → 1.998 | 0.838 → 2.629 |
| 16 m, IPE 300 beams | IPE 160 | 8.06 m, no change | 1.812 | 2.382 |
| 12 m, IPE 240 beams | IPE 240 | 1.52 → 6.08 m | 0.674 → 1.683 | 0.775 → 2.208 |

It reached portals with solid-web beams from the generator or Stabileo AI since December 26, 2026, when
their purlins were as heavy as their beams or heavier. Bracing chosen in the steel sheet's editor was
not affected: it states a hold at both ends of each piece. Bracing written otherwise, in a project file
or by Stabileo AI, was open to it since December 7, 2026.
