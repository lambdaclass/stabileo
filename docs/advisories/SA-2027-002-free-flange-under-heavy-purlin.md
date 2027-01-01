# SA-2027-002: A flange stated free was read as held by a crossing member as heavy as the beam

| | |
|---|---|
| Severity | High |
| Status | Published 2027-01-01 |
| Issue | — |
| Fix | PR [#3239](https://github.com/lambdaclass/stabileo/pull/3239) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | only stabileo.com: solid-web portals of the generator and of Stabileo AI from 2026-12-26 ([#3073](https://github.com/lambdaclass/stabileo/pull/3073)), and bracing written in a project file or by Stabileo AI from 2026-12-07 ([#2725](https://github.com/lambdaclass/stabileo/pull/2725)), until 2027-01-01 09:53 UTC |
| Re-check registry | web/src/lib/provenance/result-changes/`stated-flange-under-heavy-purlin`.json |

## Affected features

Lateral-torsional buckling of steel beams of solid web with a flange stated free where a level member with the same area as the beam or more frames into them between their ends, under every steel code: the steel sheets, the steel check of the members and the choice of profiles. The usual case is a roof beam whose lower flange is stated free under purlins as heavy as it is. A floor beam crossed by a secondary beam as heavy is another.

Members lighter than the beam, as purlins usually are, do not bring the fault. Bracing chosen in the steel sheet's editor, lattice roofs and the purlins themselves are not affected.

## What was wrong

The unbraced length of a flange runs along the beam and ends at a member as heavy as the beam or heavier, as a beam ends at its girder. That end counts as held. A member of that weight that only crosses the beam ended it too, although the flange was stated free there. A heavy purlin is the clearest case: it holds the upper flange it rests on, not the lower one. The lower flange, in compression where the beam hogs, was checked between purlins when it is free along the whole slope.

Worst ratio of the roof beams, in portals of four frames every 6 m with four purlin spacings to a slope, 0.1 kN/m² of dead load and 0.3 kN/m² of live load:

| Portal | Unbraced length, before → now | CIRSOC 301, before → now | EN 1993-1-1, before → now |
|---|---|---|---|
| 16 m, IPE 300 beams and purlins | 2.02 → 8.06 m | 0.642 → 1.998 | 0.838 → 2.629 |
| 12 m, IPE 240 beams and purlins | 1.52 → 6.08 m | 0.674 → 1.683 | 0.775 → 2.208 |
| 16 m, IPE 300 beams, IPE 160 purlins | 8.06 m, no change | 1.812 | 2.382 |

As the generator makes those portals, the sheet said "to be confirmed", because their braces take tension only and the analysis is first-order. With ordinary braces and P-Delta it said that the beams verify: 0.637 in the first portal under CIRSOC 301, where it is 1.986.

## How to tell if your model is affected

It has beams of IPE, HEA, HEB or a similar profile with a flange stated free, purlins or other level members of the same profile or a heavier one frame into them, and the steel sheet gave that flange an unbraced length equal to the distance between those members. The program tells the projects that have such a crossing when they are opened.

## Fixed in

PR [#3239](https://github.com/lambdaclass/stabileo/pull/3239) and the next release after 0.6.4. A flange stated free on both sides of a member that crosses it runs past that member, whatever it weighs.

## Workaround

Reload stabileo.com: the fix is live.

## What to do with results you already have

Open the project, solve it and check it again. Where a beam fails, brace its lower flange, for example with fly braces to the purlins, and state where; or use a heavier beam.

## Credits and references

Found in an internal review. Regression: `web/src/lib/ai/capabilities/__tests__/parametric.test.ts` and `web/src/lib/provenance/__tests__/braced-crossings.test.ts`.
