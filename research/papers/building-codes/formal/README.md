# Formal checks of the building-codes documentation

The documentation makes three kinds of claims, and each goes to the tool that can settle it.

| Claim | Tool | What "checked" means |
|---|---|---|
| Structure: the lineage graph has no cycle, every adapter belongs to an implemented code, which codes have two mothers | Lean 4, [`lean/BuildingCodes/LineageProofs.lean`](../../../../lean/BuildingCodes/LineageProofs.lean) | The kernel checked a proof. The graph is generated from `stabileo-sources/lineage.ts` by `gen_lineage.py`, which also proposes the ranks; Lean only accepts them if they rise along every edge |
| Method: when a value counts as checked | Lean 4, [`lean/BuildingCodes/Method.lean`](../../../../lean/BuildingCodes/Method.lean) | The independence rule of `docs/METHOD.md` is a type. One theorem shows that one code alone, in any number of editions or copies, never reaches "checked"; two cases from the audit are decided (Ecuador checked, Costa Rica not) |
| Numbers: the worked cases and the comparisons | Z3 and interval arithmetic, [`claims.py`](claims.py); the integer ones also in Lean, [`lean/BuildingCodes/Numbers.lean`](../../../../lean/BuildingCodes/Numbers.lean) | Z3 found no input satisfying the code's formula and missing the printed value; real powers are enclosed by intervals |
| Engineering axioms: monotone in demand and in material, continuous at breakpoints, unit conversions rounded towards safety | Z3, [`axioms.py`](axioms.py), witnesses in [`certificates/axioms.json`](certificates/axioms.json); Lean with Mathlib, [`lean/BuildingCodes/Axioms.lean`](../../../../lean/BuildingCodes/Axioms.lean) | every witness re-checked in exact arithmetic; the general statements and the repairs proved for every input |
| Cross-code comparisons and implied reliability | [`crosscode.py`](crosscode.py) (FORM, cross-checked by numerical integration); Lean, [`lean/BuildingCodes/Reliability.lean`](../../../../lean/BuildingCodes/Reliability.lean) | the ranking of formats by required resistance holds for every statistical model they share |
| Defects along the lineage | Lean, [`lean/BuildingCodes/Inheritance.lean`](../../../../lean/BuildingCodes/Inheritance.lean) | the kernel decides which derived codes carry each change of the mother |
| Unit conversions | Lean, [`lean/BuildingCodes/Units.lean`](../../../../lean/BuildingCodes/Units.lean) | dimensions in the types expose the unit-bearing constants; a converted constant must discharge a proof |

Paths starting with `lean/` are in the repository's top-level [`lean/`](../../../../lean/README.md) package, where
the proofs are the `BuildingCodes` library. The paper that reads these results is
[`../research/PAPER.md`](../research/PAPER.md).

`LineageProofs`, `Method`, `Numbers` and `Inheritance` use the core library only and rest on `propext` and
`Quot.sound` at most. `Axioms`, `Reliability` and `Units` use Mathlib (the version the rest of this repository pins) and rest on
the standard three, `propext`, `Quot.sound` and `Classical.choice`. `lean/scripts/check-axioms.sh` checks this for every
constant of every module; no theorem uses `sorry`.

## What the checks found (30 November 2026)

| Where | Claim | Verdict | Fixed to |
|---|---|---|---|
| `roles/seismic.md`, `COMPARISON.md`, `planned/hispanic-america.md` | NSR-10, E.030 and NCh 433 drift limits "three to four times stricter than ASCE 7" | Refuted by the docs' own table: NCh 433 (0.0020) and cracked NSR-10 (0.0018) are 1.8 and 2.0 times | "about two to three times stricter (1.8 to 3.0)"; against IS 1893, 2 to 3.3 |
| `roles/seismic.md` | concrete frame periods "33 % longer in TBDY than in ASCE" | Refuted: the ratio 2.15·h^(−0.15) depends on height, 1.33 only near 24 m. The 33 % holds against EN 1998 (Ct 0.1 against 0.075, both on H^0.75), as `loads/turkey.md` says | +33 % against EN at any height; against ASCE about +50 % at 10 m, +30 % at 30 m, +20 % at 50 m |
| `RELATIONS.md` | ASCE period of a 30 m concrete frame 1.00 s | 0.0466·30^0.9 = 0.995 s, which rounds to 0.99 | 0.99 s |

The other 30 numeric claims hold: C1, C2, C3, C5, C6, C7, C8, the "both sides together" ratios, and the concrete
and period rows of `RELATIONS.md`.

## Running

```sh
python3 -m venv .venv && .venv/bin/pip install z3-solver mpmath
PATH=".venv/bin:$PATH" ./check.sh
```

`check.sh` regenerates the lineage data and fails if it no longer matches `lineage.ts`, builds `BuildingCodes` in the
top-level `lean/` (toolchain from `lean/lean-toolchain`; run `lake exe cache get` once in `lean/` for Mathlib), runs
`lean/scripts/check-axioms.sh` over every library, and runs `claims.py`, `axioms.py` (failing if the witnesses
change) and `crosscode.py`.
