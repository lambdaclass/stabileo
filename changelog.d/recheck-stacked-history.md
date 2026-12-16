### Fixed

#### A stacked pull request no longer fails the notice landing test

The recheck test told two histories of the change registry apart by the commit that landed one of its entries, and accepted two hashes. A pull request whose base is another branch sees a third commit there, though its registry carries the same versions. The test now reads which history it is on from the registry's versions, which it already pins, and Vitest no longer asks git for that commit when it starts.
