### Fixed
#### Web Unit shard 2 failing on Hungarian calculator headings (2026-12-04)

A unit test that resets its modules while a locale load is still running no longer lets
that load set up the next test's modules. The load used to finish in the fresh registry
under the default feature switches, so a later test that turned research off still saw
Hungarian among the public locales and failed looking up its calculator headings. After
any test that reset its modules, the setup now waits for pending imports and resets again
before the next test starts.
