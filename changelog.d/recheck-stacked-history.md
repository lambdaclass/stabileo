### Fixed

#### A stacked pull request no longer fails the notice landing test

The recheck test pins the versions the change registry takes from main's first-parent history. A pull request whose base is another branch reads that history from its base, so the pinned case now runs only where the landing commit is one main knows; the two synthetic histories run everywhere.
