# Steel members between two catalogue profiles

A steel member of variable section is checked at each station with the section it has there. Between two catalogue profiles the section at a station is an outline between the two, and that outline carried no shape and no thicknesses, so the check could not read it. Those stations were left out without a word, and the member kept the verdict of its two ends.

IPE 300 to IPE 400, 6 m, S275, no lateral bracing along the span, bending only:

| Moment at midspan | Before | Now |
|---|---|---|
| 30 kN·m | verifies, 0 | verifies, 0.33 |
| 60 kN·m | verifies, 0 | verifies, 0.67 |
| 200 kN·m | verifies, 0 | fails, 2.22 |

The outline runs vertex by vertex from one profile to the other, and its thicknesses do too. Each station now carries them and is checked. A member from a profile to a copy of the same profile gives the result of the uniform member.

Where a station still cannot be read as a steel profile, the member is not verified, and it says at which station.

It affects the steel check of members whose two ends are different catalogue profiles of one family, in every code of the CIRSOC 301 checker: AISC 360 and the codes that follow it, NBR 8800, E.090 and NTC-Acero. Welded sections of variable depth, described by their plates, already carried their thicknesses and do not change. The steel sheets leave members of variable section out, and say so.
