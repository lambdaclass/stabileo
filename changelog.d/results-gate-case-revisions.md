### Fixed

#### Match snapshot proofs to their original case and input (2026-11-28)

The examples-only gate opens the fixture and workspace recorded by each revision when checking solver equivalence and registry applicability.

Each cross-engine solve must emit the actual captured values. Both revisions’ comparators check those values before the gate applies field-specific registry exceptions.
