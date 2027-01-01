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
| The validation matrix and the baseline, updated | `testing/code-differential/validation`, `baseline.json` | `Web Unit`: an outdated matrix fails; `Code Evidence`: a baseline that gives ground is an exception |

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

The baseline names each recorded difference by its case, quantity and side. A different failure
is a regression even when the count is the same. Lowering coverage, or admitting a difference the
baseline did not name, is an exception (below).

## Exceptions are approved by somebody else

Some changes go against this policy and are sometimes right: code logic that brings no case for
its code, a baseline that gives ground or lists a code as compared with a gap in its evidence, a difference added to `known.json` or one whose recorded
value or bounds change, an expected value, a tolerance or a case of the bank changed or removed, a
source reclassified in `sources.json`, the gate or its policy changed. `Code Evidence` lists the
ones it finds in a pull request and passes only with both of these:

1. a commit of the pull request states the reason,

   ```
   Code-Exception: <why>
   ```

2. an approving review of the head commit by somebody with write access who wrote neither the pull
   request nor any of its commits. A review of an earlier commit does not carry over, and a later
   review from the same person that asks for changes withdraws it.

The author's statement alone never passes, and neither does changing `baseline.json`,
`known.json` or the gate in the same pull request: the gate, its path map and
`tools/policy.json` are read from the base branch, and a change to them is itself an exception.
`policy.json` can narrow who may approve (`approvers`). When the review cannot be read, the job
fails. A review that arrives after the job ran reruns it (`code-evidence-review.yml`). A pull
request from a fork is the exception: GitHub gives its reviews a read-only token, so a maintainer
reruns the failed `Code Evidence` job after approving.

## What CI enforces

- **`Web Unit`** (required) runs `src/lib/code-differential` with the production profile on every
  pull request that reaches the web jobs: the fast tier of comparisons, the registry against the
  catalogue the product actually ships, the rules above, the baseline and the matrix.
- **`Code Evidence`** (required; `make check.code-evidence`) reads the two revisions as data and
  runs nothing of the pull request. `tools/paths.json` ties every path of code logic to an area and
  its codes. A change to one of them owes a case added or changed for one of those codes, or a
  recorded difference of theirs retired. A case of another code, a file written again with the
  same content, or a document do not pay for it. What is missing, and everything in the list
  above, is an exception. In a merge group each pull request is judged on its own range with its
  own reviews. A branch that started before the gate existed holds no bank to be read against:
  where it changes code logic that has cases in the bank of the base, or writes under
  `testing/code-differential`, it fails until the base is merged into it, and where it does
  neither it owes nothing. `make test.code-evidence` tests the
  gate.
- **`Code differential`** (nightly, `code-differential.yml`) runs the fast tier plus seeded cases
  with a seed that moves daily and is printed. A failure reproduces with
  `make test.code-differential.nightly SEED=<seed>`.

## A difference found

Work it down to the first step that diverges and to the smallest case that shows it. Then it is
one of five things: a defect of the product, a refusal the product declares, a different
hypothesis that the case cannot align, a question still open, or a mistake of the reference or
the adapter. The last is fixed and not recorded. The others go to `known.json`, one row per case
with the value the product gave. The suite fails when a recorded row moves, in either direction,
when a case that is not on record differs, and when a recorded row stops reproducing: a fix retires
its rows in the same change and the case goes on running as a positive test. Recording a
difference is an exception, approved as above.

A product defect that can make the product verify what does not verify follows
[SAFETY_ADVISORIES.md](SAFETY_ADVISORIES.md).

Never change product logic, a tolerance or an expected value to turn the suite green.

## The public validation page

`testing/code-differential/validation/matrix.json` is written for it: every option with its
standard, edition, country, state, coverage, comparisons, differences on record and sources. It
keeps two things apart: whether the option was compared numerically with a second implementation,
and how much of the standard's text was read for it. It states what was compared and what was not.
An option with a numeric comparison is not a validated standard, and the page must not say so.
