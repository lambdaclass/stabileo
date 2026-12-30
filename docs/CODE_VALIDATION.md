# Validation of design codes

A design code in Stabileo is a load family, a set of combinations, a steel or concrete sheet, or
any other check that names a standard. This is what every one of them must bring to be merged, and
how CI holds it. The harness is described in
[testing/code-differential/README.md](../testing/code-differential/README.md).

## What a new or changed code brings

| Evidence | Where it lives | What holds it |
|---|---|---|
| Unit and regression tests of the change | beside the code, as for any change (`CLAUDE.md`, Testing Requirements) | `Web Unit`, the engine jobs |
| Soundness tests: equilibrium, monotony, bounds, no pass on missing data | `codes/__tests__/load-soundness`, `steel-sheets/__tests__/steel-soundness`, `rc-sheets/__tests__/rc-soundness*`, extended to the new code | `Web Unit` and `Web Unit (switches on)` |
| Differential cases against an independent reference | `testing/code-differential/reference` and `bank` | `Web Unit`: `src/lib/code-differential` |
| Boundary cases and invalid data: both sides of each verdict and of each change of formula, data missing, data that cannot pass | the same bank | `Web Unit`: a new code without them is not listed as compared |
| Traceability: standard, edition, annex and clause of every expected value | each expected row, and `testing/code-differential/sources.json` | `Web Unit`: a row with no clause or an unregistered source fails |
| The validation matrix and the baseline, updated | `testing/code-differential/validation`, `baseline.json` | `Web Unit`: an outdated matrix fails; `Code Evidence`: a loosened baseline needs a declared reason |

"As it applies" means: a change that cannot alter a number or a verdict (a rename, a label, a
drawing) brings none of this and says so (see below). Everything else does.

## The reference is independent

An expected value comes from a second implementation of the rule written from the standard, from a
program that implements that edition, or from a published worked example that can be reproduced.
It never comes from product code, product tables, product coefficients or product output, and a
reference that was fitted to the product is worth nothing: when the two disagree, find out which
one is wrong.

Each standard is entered in `sources.json` with what was done with it: clauses read against the
text, text held and not read, or quoted from general knowledge. Do not cite a clause you have not
read as read. Do not commit the text of a standard that is not free to publish: cite it.

## A code with no verifiable reference is experimental

An option whose rules have no independent reference in the bank has the state `experimental` in
`testing/code-differential/registry.json`: experimental, pending validation. That is the state the
validation matrix publishes for it, and the product must not show it as validated
(`codes/maturity.ts`, `steel-sheets/maturity.ts`, `rc-sheets/types.ts`): the suite fails on an
option shown as validated that the bank does not back.

The options that were shown as validated before this rule and have no comparison yet are listed in
`baseline.json` under `grandfatheredClaims`. The list can only shrink.

## Existing codes: a baseline that only moves forward

Coverage is uneven, and the rule does not wait for it to be complete. `baseline.json` records for
each option its state, its comparisons, the checks it covers and the differences on record.
The suite fails when any of them goes backwards, and passes on everything else: a pull request that
does not touch a code is not asked to improve it.

Raising coverage is always allowed: add cases, run `make code-differential.matrix` and
`make code-differential.baseline`.

Lowering it needs a reason on the record. A commit of the pull request carries

```
Code-Baseline: <why coverage is given up>
```

and `Code Evidence` prints it.

## What CI enforces

- **`Web Unit`** (required) runs `src/lib/code-differential` with the production profile on every
  pull request that reaches the web jobs: the fast tier of comparisons, the registry against the
  catalogue the product actually ships, the rules above, the baseline and the matrix.
- **`Code Evidence`** (`make check.code-evidence`) reads the diff. When a pull request changes code
  logic (the paths of `testing/code-differential/tools/paths.json`) and nothing of the evidence, it
  fails, unless a commit says why none is due:

  ```
  Code-Evidence: <why this change needs no new evidence>
  ```

  It also checks that the bank is the one the reference writes, and the baseline as above.
- **`Code differential`** (nightly, `code-differential.yml`) runs the fast tier plus seeded cases
  with a seed that moves daily and is printed. A failure reproduces with
  `make test.code-differential.nightly SEED=<seed>`.

## A difference found

Work it down to the first step that diverges and to the smallest case that shows it. Then it is
one of five things, and only two are recorded (`known.json`): a defect of the product, a refusal
the product declares, a different hypothesis that the case cannot align, a question still open,
or a mistake of the reference or the adapter, which is fixed and not recorded.

A product defect that can make the product verify what does not verify follows
[SAFETY_ADVISORIES.md](SAFETY_ADVISORIES.md).

Never change product logic, a tolerance or an expected value to turn the suite green.

## The public validation page

`testing/code-differential/validation/matrix.json` is written for it: every option with its
standard, edition, country, state, coverage, comparisons, differences on record and sources. It
states what was compared and what was not. It does not say a standard is certified.
