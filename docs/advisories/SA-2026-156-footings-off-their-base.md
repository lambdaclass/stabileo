# SA-2026-156: Footings verified for a combination whose resultant leaves their base

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-30 |
| Issue | — |
| Fix | PR [#3220](https://github.com/lambdaclass/stabileo/pull/3220) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | the foundations of the reinforcement sheets, only on stabileo.com, from 2026-12-05 until the fix |
| Re-check registry | web/src/lib/provenance/result-changes/`footings-off-their-base`.json |

## Affected features

In PRO, the foundations of the reinforcement sheets under CIRSOC 201-2025 and ACI 318-19: isolated, eccentric, tied, strapped and combined footings, foundation strips and mats. Pile caps are not affected. The other codes only size the plan of a footing by its soil pressure.

## What was wrong

A column with a large moment and a small load, as one that takes wind or earthquake, can place the resultant of a factored combination outside its footing. Then no soil pressure balances the loads. The sheets read that case as a pressure of zero: the footing got no bending moment and no shear from that combination, and the combination passed.

The same could happen with the resultant still on the footing but within about 1 % of an edge: the strip left in contact was too narrow for the sheets to see.

The sheets do say that wind and earthquake are left out of the soil pressure in service, so nothing else on the sheet reported it.

A 40 × 40 cm column with 600 kN in service, an allowable pressure of 200 kPa, and 450 kN with an earthquake moment in 0.9D + E:

| Moment, kN·m | Before | Now |
|---|---|---|
| 300 | 1.80 × 1.80 m, verifies | the same |
| 600 | 1.80 × 1.80 m, verifies | 2.50 × 2.50 m |
| 900 | 1.80 × 1.80 m, verifies | 3.50 × 3.50 m |
| 1500 | 1.90 × 1.90 m, verifies | 5.00 × 5.00 m |

In a small gallery building with an earthquake of 1000 kN at its foot, 8 of its 9 footings had at least one combination like this. The sheets gave those combinations a use of about 0.25.

## How to tell if your model is affected

It has columns with moment at their base from wind or earthquake, and foundations proposed or adopted in the reinforcement sheets. In the table of combinations of the footing, the affected ones show ∞ under qu,max. The program tells the projects that seem to have them when they are opened.

## Fixed in

PR [#3220](https://github.com/lambdaclass/stabileo/pull/3220) and the next release after 0.6.4. The sheet now says where the resultant falls, counting the weight of the footing and of the fill over it, and fails where it leaves the base. The proposal grows the plan until every combination stands. Where the weight holds the footing down, the side that lifts gets top bars, and a footing without them fails.

## Workaround

For each combination compare e = M/(N + 0.9·G) with half the side of the footing, G being the weight of the footing and of the fill over it. Where e is larger, the footing does not stand.

## What to do with results you already have

Open the project, solve it again and look at the foundations. A footing you adopted keeps its size and its bars. It fails where it does not stand, and where a side lifts with no top bars: take the proposed footing, or carry the moment with a strap, a tie beam or a foundation shared with other columns.

## Credits and references

Found in an internal review of the foundations. Regression: `web/src/lib/rc-sheets/__tests__/footing-standing.switch-on.test.ts`.
