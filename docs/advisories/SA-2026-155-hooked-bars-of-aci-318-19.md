# SA-2026-155: hooked bars under ACI 318-19 with the development length of the 2014 edition

| | |
|---|---|
| Severity | Critical |
| Status | Published 2026-12-30 |
| Issue | — |
| Fix | PR [#3209](https://github.com/lambdaclass/stabileo/pull/3209) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | stabileo.com only, from 2026-11-08 until this fix; no numbered release has these sheets |
| Re-check registry | web/src/lib/provenance/result-changes/`hooked-bars-of-aci-318-19`.json |

## Affected features

The reinforcement sheets of PRO under ACI 318-19, wherever a bar ends in a standard hook: beams at their end columns, slabs at their edge beams, footings, combined footings and pile caps.

Under CIRSOC 201-25, only hooks of bars thicker than 25 mm, in the same sheets and in the concrete design of members.

## What was wrong

ACI 318-19 changed the development length of standard hooks (25.4.3). It grows with the diameter to the power 1.5, and Table 25.4.3.2 has a factor for the spacing of the bars and another for the concrete beside them. The sheets kept the expression of ACI 318-14, which grows with the diameter and has none of the two. CIRSOC 201-2025 adopts that older expression, with a factor for the size of the bar of its own (1.15 to 32 mm, 1.3 above), which was missing too.

Lengths for f'c = 25 MPa and fy = 420 MPa, in centimetres:

| Bar | Given | ACI 318-19, bars 6 diameters apart | ACI 318-19, closer bars | CIRSOC 201-25 |
|---|---|---|---|---|
| Ø12 | 24.2 | 15.0 | 20.4 | 24.2 |
| Ø16 | 32.3 | 19.6 | 31.4 | 32.3 |
| Ø20 | 40.3 | 27.4 | 43.8 | 40.3 |
| Ø25 | 50.4 | 38.3 | 61.2 | 50.4 |
| Ø32 | 64.5 | 55.4 | 88.7 | 74.2 |

The ACI columns are for hooks inside a column with 65 mm of concrete or more beside them. With less, they take 1.25 more. So the length was too long for thin or well spaced bars, and too short for thick bars close together, or for thinner ones near the side of a column.

In one example building, 30 of the 120 beam ends at outer columns had hooks that did not fit under ACI 318-19, by up to 32 %, and the sheets passed them. In three others there were none.

## How to tell if your model is affected

The project has concrete members and its reinforcement sheets use ACI 318-19, or use CIRSOC 201-25 with bars thicker than 25 mm that end in hooks.

## Fixed in

PR [#3209](https://github.com/lambdaclass/stabileo/pull/3209) and the next release after 0.6.4.

## Workaround

None is needed once the page is reloaded.

## What to do with results you already have

Design the sheets again. Look first at beams that end on outer columns less than 40 cm deep, and at footings with bars of 20 mm or more. A beam that no longer verifies its end anchorage needs thinner bars or a deeper column.

## Credits and references

Found in an internal review of the sheets against the text of each code.
