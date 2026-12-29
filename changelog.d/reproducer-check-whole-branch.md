### Fixed
#### The wrong-result reproducer check reads every commit of a long branch (2026-11-30)

`make check.issue-reproducers` found a pull request's expected-failure reproducers only in
its last 100 commits, so a long branch failed with "no expected-failure reproducer at the
base" once the reproducer commit was older than that. The check now reads every commit in
the branch that adds or removes a reproducer tag.
