### Fixed

#### Production parity accepts change declarations that an earlier merge from main absorbed

A `Production-Change` path that no longer differs from main now counts as absorbed when a merge from main brought main's edit of that path, the branch still carried its own change of that path just before that merge, and the merge kept main's content. Newer merges from main after it don't change this. Before, only the merge of the current main counted, so a branch that had merged main more than once failed the parity jobs. The same rule applies to the pull request's own history when the checked candidate is the pull request merge ref, as in CI. A branch change made in a merge resolution counts like any other branch change. A misspelled path, a path the branch never changed, a change the branch reverted before main's edit arrived, and a change dropped while merging a path main never touched still fail.
