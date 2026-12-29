# SA-2026-138: Steel tubes were checked with CIRSOC 301 where CIRSOC 302 governs

| | |
|---|---|
| Severity | High |
| Status | Published 2026-12-29 |
| Issue | — |
| Fix | PR [#3117](https://github.com/lambdaclass/stabileo/pull/3117) |
| Fixed release | the next release after 0.6.4 |
| Affected versions | From at least 0.2.0 through 0.6.4; not bisected further |
| Re-check registry | [`steel-tubes-cirsoc-302`](../../web/src/lib/provenance/result-changes/steel-tubes-cirsoc-302.json) |

## Affected features

The steel check, the steel sheets and the sizing of rectangular tubes and seamed round tubes when
the project's steel code is CIRSOC 301, and the welded truss joints between tubes. Not affected:
seamless round tubes away from truss joints, every other section, and projects under another
steel code.

## What was wrong

CIRSOC 301-2018 covers seamless round tubes only and leaves rectangular tubes and seamed round ones
to CIRSOC 302-2005. Every tube was checked with CIRSOC 301. A seamed rectangular tube took φ = 0.90
in tension yielding, flexure and shear where CIRSOC 302 gives 0.85, φ = 0.85 in compression where it
gives 0.80, and φ = 0.75 in rupture where it gives 0.70. The strengths were about 6 % too high, up
to 7 % in rupture.

A seamed tube of 200x100x4 mm, Fy = 310 MPa and 3 m long has φPn = 409.5 kN and φMn = 40.09 kN·m
under CIRSOC 302. The values were worked by hand and agree with the engine.

## How to tell if your model is affected

The project is checked by CIRSOC 301 and has rectangular tubes or seamed round tubes. A member
whose ratio was above about 0.93 may no longer pass. Shear, slender walls and members with torsion
above 20 % of its strength can change more.

## Fixed in

PR [#3117](https://github.com/lambdaclass/stabileo/pull/3117) and the next release after 0.6.4.

## Workaround

Keep the ratios of these members under 0.93, and review by hand the ones with slender walls,
torsion or shear near their limit.

## What to do with results you already have

Open the project and run the steel check again. State in the section whether the tube has a seam;
when it is not stated, the member is read both ways. Redo the reports that used the earlier check.

## Credits and references

Found while adding CIRSOC 302-2005 to the app. Results change:
[results-change record](../results-changes/steel-tubes-cirsoc-302.md).
