### Added
#### Design codes are compared with an independent reference on every pull request (2026-12-30)

`testing/code-differential` holds a second implementation of the rules of every load family, steel
sheet code and concrete sheet code, written from the standards, and a bank of cases with their
expected values, clauses and sources. `web/src/lib/code-differential` runs the bank through the
product on every pull request. Each difference on record names its case and the value the product
gave: the suite fails on a difference that is not on record, on a recorded one that moves in
either direction and on one that stops reproducing. For each of the 119 code options,
`testing/code-differential/validation/MATRIX.md` says whether it was compared numerically, how
much of the standard's text was read, the checks covered and the differences on record; a
comparison is not a validation of the standard. A new code is merged with this evidence or is
listed as experimental, and coverage of the existing ones cannot go backwards. `Code Evidence`
asks a change to code logic for a case of that code, and an exception to the policy for a declared
reason and an approving review by somebody who is not an author (`docs/CODE_VALIDATION.md`). No
result changes.
