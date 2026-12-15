### Fixed

#### A pile cap adopted without a column's service load fails (2026-11-30)

A pile cap adopted for a column, or a combined cap whose carried column, had no service action read that load as zero and could pass its pile load checks. Such a cap now fails with a line naming the column without a service action. Every footing kind goes through the same check.
