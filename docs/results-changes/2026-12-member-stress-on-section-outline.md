# Member stresses on the section's own outline and axes

The solver gives each member's N, My and Mz along its axes. The stresses shown on screen are worked out from them afterwards, by the member stress table and its CSV, the workbook's Stresses sheet, the section stress panel and the colour maps. Those readings were wrong in sections that are turned or not symmetric, most often too small: of 72 readings of angles and pairs of angles measured in the app, 44 were low by up to 47 %, 6 were high by up to 12 % and 22 were right. A turned section bent the other way read too high instead of too low. The forces were right.

## What was wrong

**The section's rotation was applied twice (3D and PRO).** The solver's member axes already include the rotation of the section. The table and the panel turned the moments by it again. An IPE 200 turned 90°, bent by 10 kN·m about its weak axis, is at 10 / 28.47 cm³ = 351 MPa and was shown at 51.5 MPa, its strong modulus. Rolling the member itself instead of its section gave 351 MPa.

**The moments were read on the wrong face (3D and PRO).** The solver's My and Mz are those on the member's −x face, and the section analysis takes them on the +x face. In a symmetric section the largest stress does not change. In an angle, a tee or a channel, tension and compression trade places, and with an axial force the largest one changes: a single L 102×102×12.7 with N = 100 kN and My = 10 kN·m is at 436.7 MPa and was shown at 354.6.

**Pairs of profiles were read over the rectangle around them.** The largest distance to the axis was taken as half the overall depth or width. The centroid of two angles back to back is not at mid-depth. For 2L 102×102×12.7 at 10 mm, with the legs' tips on the tension side (MPa):

| | N = 100 kN, My = 10 kN·m | shown | by hand, over the outline |
|---|---|---|---|
| Back to back | largest tension | 131.9 | 178.2 |
| Back to back | largest compression | −90.8 | −44.6 |
| Same way up, side by side, My alone | largest | 111.4 | 181.8 |
| Crossed, My alone | largest | 43.4 | 81.1 |

The table marked these with an asterisk, "read over its bounding rectangle", without saying the real stress could be higher.

**The colour maps read every section at h/2 and b/2.** A single L 102×102×12.7 under My = 10 kN·m was coloured at 223 MPa for 396. In 2D, the map and the stresses of the member panel also ignored the section's rotation, and an IPE turned on its side was read with its strong modulus. The legend said nothing.

## What it is now

Every one of these readings uses the same stress: N, My and Mz about the section's own axes, on the face they act on, over the outline of the section, with the full inertia tensor. A pair of profiles is read over the outline of the two profiles as they are placed.

When a section has no outline, the reading depends on what is known:

- An angle or a zee is not read. Its axes are not principal, so no distance taken from its box is a bound.
- An assembly the catalogue cannot draw, or whose stored area or inertias are off its outline's by more than 5 %, is not read.
- A channel and a tee take their whole dimension across the open side, which is an upper bound.
- Anything else takes half its depth and width, marked with an asterisk, and the text says the real stress may be higher if the section is not symmetric.

The table counts the members that are not read, and so does the legend of the maps, which leaves them uncoloured. A pair opened from a compact share link comes without its composition and keeps the asterisk.

Internal forces, reactions, displacements and stiffness do not change, and neither do the steel, concrete and connection checks, which do not read these stresses. Symmetric sections that are not turned give the same numbers, except in the colour maps, which now add the two bendings of a round or round-cornered section where they really add up, as the table did.

The re-check notice is shown for a project with a frame member whose section is turned by anything but half a turn, is an angle, a channel, a tee or a zee, is made of several profiles, or is drawn.
