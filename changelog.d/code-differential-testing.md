### Added
#### Design codes are compared with an independent reference on every pull request (2026-12-30)

`testing/code-differential` holds a second implementation of the rules of every load family, steel
sheet code and concrete sheet code, written from the standards, and a bank of cases with their
expected values, clauses and sources. `web/src/lib/code-differential` runs the bank through the
product on every pull request and fails on a difference that is not on record. The validation
state of each of the 119 code options (compared, or experimental and pending validation), the
checks covered and the differences on record are in
`testing/code-differential/validation/MATRIX.md`. A new code is merged with this evidence or is
listed as experimental; coverage of the existing ones cannot go backwards
(`docs/CODE_VALIDATION.md`). No result changes.
