# Punching of footings with the column near a corner or an edge

Under CIRSOC 201-2025, CIRSOC 201-2005 and ACI 318-19, the punching check of a footing, strip, mat or pile cap now reads every critical section the plan allows round a column, and keeps the worst. Foundations with a column near a corner, or near an edge of a narrow footing, come out with much less capacity than before. Near a single edge the change is smaller. The analysis did not change.

## The sections round a column

§22.6.4.1 places the critical section so that its perimeter is a minimum, no closer than d/2 to the column. The check closed the section round the column wherever there was room for it between the column and the edge. With little room, a section that leaves that side open and runs its two side faces out to the edge is shorter. Its centroid stands off the column, so the shear bends it.

Column load a 3.40 × 3.40 m footing takes before it punches, with a 40 × 40 cm column, d = 43.4 cm, 25 MPa concrete and the soil pressed evenly:

| From the column's face to the edge | Near two edges, before | Now | Near one edge, before | Now |
|---|---|---|---|---|
| 0.22 m | 408 kN | 154 kN | 672 kN | 562 kN |
| 0.30 m | 429 kN | 185 kN | 701 kN | 619 kN |
| 0.40 m | 459 kN | 230 kN | 740 kN | 697 kN |
| 0.50 m | 493 kN | 284 kN | 783 kN | 780 kN |
| 0.70 m | 579 kN | 422 kN | 888 kN | 888 kN |
| 0.90 m | 701 kN | 611 kN | 1025 kN | 1025 kN |

800 footings drawn at random with the column near a corner or an edge, under loads that bring them around their strength, read by the program before and now and by a calculation apart from it, all three under the same loads:

| The section that governs | Footings | Before, over the calculation apart | Told to verify and should not, before | Now, over the calculation apart | Told to verify and should not, now |
|---|---|---|---|---|---|
| Out to two edges, the closed one fits | 172 | 0.41 to 0.99 | 85 | 1.00 | 0 |
| Out to one edge, the closed one fits | 146 | 0.78 to 1.00 | 28 | 1.00 | 0 |
| The closed one | 175 | 1.00 to 1.02 | 0 | the same | 0 |
| The closed one does not fit | 307 | not verified | | 1.00 | 0 |

The shortest section is not always the one that gives first: it holds more soil inside. The check reads the closed one and each that is shorter than it, and the steps of the sheet list them with their perimeter and how much of their strength they take.

## When the section that runs out to two edges is read

It is read where the column is near both edges. In a narrow footing that takes in a column near one edge only, since the long sides are near too. An edge is near when the room from the column to it is under half the room to the edge across, or when running out to that edge alone already makes the section shorter.

**Known limit.** By the letter of §22.6.4.1 the section that runs out to two edges also counts round a column in the middle of an ordinary footing, up to an overhang of about three times d, because it is shorter than the closed one. There it takes 1.15 to 1.36 times the stress of the closed section. Usual practice checks the closed one, and so does the sheet. Read to the letter, 281 of 1,500 centred footings drawn at random would be proposed in another size, and 496 of 3,023 that verify would not. The same holds for a column at an edge in the middle of its line. Of 1,500 such footings drawn at random and proposed by the sheets, held by a strap beam, by a tie or by the soil, 1,468 verify at punching, and 100 of them would not read to the letter. Counting them up to 20 cm thinner too, 191 of 2,314. Where that section would govern it takes 1.01 to 1.41 times the stress of the one read, 1.20 in the median, and never where the soil takes the offset. In plans not sized by the sheets, under even soil, it can reach 2.2 times. Whether to ask for it in both cases is one engineering decision, still open.

The criterion therefore has a step. When a column crosses out of the middle third along both axes at once, the stress read goes up 1.31 times in the median of 700 footings drawn at random, and 1.44 at most. When it was already near one edge and crosses along the other axis, 1.37 in the median and 1.81 at most. The step falls on the safe side: until now that section was read nowhere. Where the column has moved towards two edges and is still within the middle third, the steps of the sheet show the section left out and the use it would give.

## Columns in the middle

A section that runs out to one edge is read there too where it is shorter. Of 1,500 centred footings drawn at random, 2 are proposed in another size; of 3,306 readings of them that verified, 20 no longer do.

## Less than d/2 from the edge

There the closed section does not fit. A column flush with the edge was already checked on three sides. One standing in from it by less than d/2 was left unverified, and its footing did not pass. It is now checked on the sections that run out to the edge.

## Piles

The sections round a column and round a pile near the edge of its cap follow the same rule. Sixteen caps of 2 to 15 piles proposed from scratch, from 1500 to 4500 kN in both codes, come out the same as before.

## Slim columns and piles in deep footings

The share of the moment that goes by shear depends on the extents of the section along the moment and across it (§8.4.4.2.2). In strips, mats and pile caps the sheets took them no shorter than d, which the standard does not say. They are now the section's own. Where a section is shorter than d one way the stress read changes by −9 % to +5 %, in most cases downwards.

## Columns that stand together

In strips, mats and combined footings each column was punched alone, whatever stood beside it. §22.6.4.1 puts the section round the columns as well as round the concentrated loads, and where the sections of two columns overlap the commentary to §13.2.7.2 asks for the least envelope that resists them together. A section now holds every column it reaches, whole: none is cut, since the concrete of a column does not shear through. What punches is the sum of their loads, with its moment, less the soil inside.

Two columns of 30 × 30 cm, 0.70 m apart, near a corner of a 5 × 5 m mat with d = 0.50 m, bring 800 and 300 kN. Until now each was read alone, and they took 0.47 of the strength at most. Together, on the section that runs out to both edges, they take 1.11, and the mat no longer verifies. Columns further apart than d between faces, with no section of one reaching the other, keep their result.

2,500 mats of 5 to 8 m drawn at random, with two columns close together near a corner, read by the program before and now and by a free body of each section worked out apart from it, 11,677 columns in all:

| | Told to verify and do not hold | Stress read below the free body's |
|---|---|---|
| Before | 982 | 8,577 |
| Now | 0 | 66 |

**Known limit.** The 66 are sections closed on their four sides, read up to 14 % low, and none crosses its strength. Round a whole section the check takes the moment of the column and its shear times the distance to the section's middle, and leaves out the moment of the soil under the section. It was so before this change.

## Stirrups

Each section counts only the legs it crosses. One that runs out to an edge does not cross those between the column and that edge, which until now counted. The ceiling of §22.6.6.3 is checked on the largest stress of any section, and the sheet shows that one: it can be another than the section that governs against φVn. The legs the sheet gives for each line are those placed on it.

## Drops

Under a drop, a section that runs out to an edge leaves the drop on the way. Each side has the depth of the drop inside it and that of the base outside.

## Who is asked to check again

The eleven examples of the gallery that stand on foundations were proposed before and now, in both codes, as footings or as the system proposed, with no property line and with one on every side: 916 foundations.

- None that verified stops verifying. Two go from failing to verifying: the combined footing of the strap and combined footings example under ACI 318-19, whose column stands less than d/2 from the edge.
- 52 change the punching they read. None that was under its strength goes over it: the largest rise is from 0.61 to 0.95 of it. Two were over it already, and read 1.9 times as much.
- One comes out 10 cm thicker: the footing of the wall pier in the house between party walls, with a property line on every side.
- 16 have a column off the middle and clear of the edges, and all 16 change. Of 248 with a column at an edge, 24 change: footings narrow along that edge. The other 224 keep their result. 12 of the 584 centred ones with no property line change: their footings are small for their depth.
- Reading columns together changes 6 of the 438 foundations of five of those examples, the same two of the house between party walls in each arrangement and code. The footing that carries a column and the walls of the lift, which already failed at 3.04 times its strength, reads 3.07, and the column beside the walls goes from 0.42 to the same 3.07. In its mats that column goes from 0.03 to 0.32, and from 0.15 to 0.39 with property lines. None changes size and none that verified stops verifying.

The re-check notice is shown to projects with a foundation in the sheets under CIRSOC 201 or ACI 318-19.
