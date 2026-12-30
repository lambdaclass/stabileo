# Steel by EN 1993-1-1, IS 800, Código Estructural and NTC 2018 on a linear analysis

The engine warns when compression may amplify the moments of a linear analysis by more than 10 % (#1551). CIRSOC 301, AISC 360 and the ten codes read by their checker hold every steel member on that warning. The four codes read by the EN 1993-1-1 checker did not, so a column free to sway could pass on K = 1 with its compression past its own critical load.

HEA 200 cantilever of 4 m, fy = 345 MPa, 560 kN of design compression, linear analysis. Its Euler load about the weak axis, with K = 2, is 412 kN.

| Code | Before | Now |
|---|---|---|
| EN 1993-1-1 | verifies, 0.600 | pending, second-order effects |
| IS 800 | verifies, 0.660 | pending, second-order effects |
| Código Estructural, Annex 22 | verifies, 0.630 | pending, second-order effects |
| NTC 2018 | verifies, 0.630 | pending, second-order effects |

The steel is pending when the engine bounds the critical load of a member, its compression is past the limit and an end may sway (EN 1993-1-1 5.2.1(3), IS 800 4.4.2). Every steel member of the model waits then, as CIRSOC 301 and AISC 360 already had it: the members framing into a swaying column carry the moments it adds. The interaction factors of 6.3.3 carry the amplification within a member that supports hold at both ends, so a strut like that keeps its reading.

The member is not held where the engine warns that it could not bound the critical load, which is most frames in three dimensions whose columns are not built in. CIRSOC 301 and AISC 360 do hold those.

The panel of other codes holds AISC 360 on the same warning, and a cold-formed member read by AISI S100 lists it among what was not checked.

What failed still fails. No force, displacement or ratio changes. A P-Delta analysis confirms the pending members.
