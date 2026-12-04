# Wind cases 2 to 4 with negative internal pressure

CIRSOC 102-2025 Table 1.11-1, Note 3, requires two cases for the internal pressure: a positive (GC_pi) and a negative (GC_pi), each on all internal surfaces. Figure 2.4-8 then defines the roof pressures of cases 2 to 4 from those of cases 1 and 2: 75 % of case 1 for case 2, and for cases 3 and 4 the larger of the two principal directions' roof pressures of cases 1 and 2 (Note 2).

When roof members carry wind pressure and (GC_pi) is not zero, the generator already produced case 1 with each sign of the internal pressure, but cases 2, 3 and 4 only with the positive one. They are now generated for both signs: case 2 takes 0.75 of the roof pressures at that sign, case 3 the larger roof pressure of the two axes at that sign, and case 4 0.75 of that. The wall loads and torsion of each case are the same for both signs. Their names state the internal-pressure sign, as case 1's do.

A plan with roof carriers, four directions and cases 1 to 4 goes from 28 to 48 strength wind cases (8 + 16 + 8 + 16), plus the §2.1.5 minimum cases. The cases that existed keep their loads. Plans without roof carriers, or with (GC_pi) = 0, are unchanged.

Regenerate W and rerun dependent analyses, combinations and checks. Opening or solving an older project continues to use its stored loads until regeneration.
