# SA-2026-133 — Compression elsewhere could hide a failed beam ductility check

| | |
|---|---|
| Severity | High |
| Status | Draft 2026-12-19 |
| Issue | [#2213](https://github.com/lambdaclass/stabileo/issues/2213) |
| Fix | [#2995](https://github.com/lambdaclass/stabileo/pull/2995) |
| Affected versions | From `eab740d117` through `1bbb05852a`, including 0.2.0 through 0.6.4 |
| Re-check registry | [beam-ductility-by-station](../../web/src/lib/provenance/result-changes/beam-ductility-by-station.json) |

## Affected features

CIRSOC 201 verification and sizing of reinforced concrete beams, including walls checked by the same flexural verifier.

## What was wrong

The verifier used the largest compression anywhere in the member to decide whether to check ductility. It also checked only the case governing flexural strength. For flanged sections the axial limit also omitted the flange area. Each error could hide a failure.

For a 12 m, 300 × 350 mm H25 beam with 500 MPa steel, 25 mm cover, 4Ø25 over each support, 2Ø16 below and two-legged Ø8 stirrups at 100 mm, −50 kN·m with zero axial force gives εt = 0.00307, below the 2025 minimum of 0.00550. Adding a separate 263 kN compression-only combination made the beam pass. The bending case must still fail.

## How to tell if your model is affected

Look for concrete members with axial force varying across sections or combinations, flanged beams with compression, or compression exactly at 0.10 f′c Ag under the 2025 edition. Check both moment directions.

## Fixed in

[PR #2995](https://github.com/lambdaclass/stabileo/pull/2995) is under review. No release contains the fix yet.

## Workaround

Keep all combinations. Independently check strain and applicability with the axial force acting at each bending section in each combination.

## What to do with results you already have

Recheck affected reinforcement in the corrected version and review design reports and drawings before relying on them.

## Credits and references

[Audit finding #2213](https://github.com/lambdaclass/stabileo/issues/2213), CIRSOC 201-2005 §10.3.5, [CIRSOC 201-2025 definition of Ag](../codes/CIRSOC/markdown/cirsoc-201-2025/capitulo-2-simbologia-general-y-definiciones.md) and [§9.3.3.1](../codes/CIRSOC/markdown/cirsoc-201-2025/capitulo-9-vigas.md#c9.3.3.1).
