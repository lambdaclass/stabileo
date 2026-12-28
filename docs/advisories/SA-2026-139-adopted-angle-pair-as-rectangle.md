# SA-2026-139: a pair of angles adopted in the steel verification was analysed as a solid rectangle

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-28 |
| Issue | [#3144](https://github.com/lambdaclass/stabileo/issues/3144) |
| Fix | PR [#3139](https://github.com/lambdaclass/stabileo/pull/3139) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | stabileo.com from 2026-12-07 ([#2764](https://github.com/lambdaclass/stabileo/pull/2764)) until the fix. No numbered version: 0.6.4 is earlier |
| Re-check registry | [`double-section-edit-keeps-properties`](../../web/src/lib/provenance/result-changes/double-section-edit-keeps-properties.json) |

## Affected features

PRO, steel verification: adopting a proposal that changes a pair of angles for another pair, when
every member with that section is in the group. Pairs are proposed only once the connectors between
the two angles are declared. Every 3D analysis run afterwards used the wrong section. Not affected:
pairs chosen in PRO, Sections; pairs placed by the generators; single profiles; Basic.

## What was wrong

The section kept the name and the make-up of the pair, with the area and inertias of a solid
rectangle as large as the pair. Over the 88 pairs of the metric family at a gap of 10 mm, the area
was 2.7 to 9.7 times too large and the inertias 2.7 to 19.5 times.

- Displacements and the stresses drawn on the members were too small.
- The self-weight of those members was too large.
- In a hyperstatic structure the changed member took too much force and its neighbours too little.
  With three ties meeting at a joint and the middle one changed, the other two showed 50 to 84 %
  less force than they carry.

The ratio of the pair itself was right for the force it was given: that check reads the catalogue.

A 3 m strut of 2 L 76×76×9.5 at 10 mm under 700 kN, checked to CIRSOC 301, is proposed
2 L 127×127×11.1, of 54.5 cm² (AISC Manual, L5×5×7/16). The section stored 335 cm², and the strut
shortened 0.31 mm where N·L/(E·A) gives 1.93 mm.

## How to tell if your model is affected

In PRO, Sections, look at a section named «2x L … ][». Its area must be twice that of one angle. If
it was the width times the height of the pair, the model is affected. The app says so when such a
project is opened.

## Fixed in

PR [#3139](https://github.com/lambdaclass/stabileo/pull/3139), and the next release after 0.6.4. A section of several profiles keeps its own area and
inertias whatever writes it, and a project saved in this state gets them back when it is opened.

## Workaround

Solve again in the fixed version. In an earlier one, add the same pair in PRO, Sections, assign it to
those members and solve: solving alone does not correct the section.

## What to do with results you already have

Open the project and solve again. Check displacements, member forces and the design of the members
around the changed one, and redo the reports that used the earlier results. A project shared by link
while affected opens with no notice, because the link does not carry what a section is made of: check
its area by hand.

## Credits and references

Found in an internal review on 2026-12-28. Areas and inertias: AISC Manual and DIN 1026-1, placed
about the common axis. Results change:
[results-change record](../results-changes/2026-12-double-section-edit-keeps-properties.md).
Regression: `web/src/lib/store/__tests__/adopted-angle-pair.test.ts` (#3144),
`web/src/lib/store/__tests__/section-edit-own-properties.test.ts`,
`web/e2e/double-section-edit.spec.ts`.
