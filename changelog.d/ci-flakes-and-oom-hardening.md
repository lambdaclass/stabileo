### Fixed

#### Eliminate Vitest event-loop stalls, tools E2E hydration race, and add repo-wide script concurrency guards

Yield between synchronous stages in heavy Vitest suites (`catalogue-analysis-sweep.test.ts`, `catalogue-tabulated-vs-computed.test.ts`, `advanced-sweep-2d.test.ts`, `building-examples-fixture.ts`, `release-0-6-2.test.ts`, `missing-input-2670.test.ts`, `validation-dump.test.ts`, `model-sanity.test.ts`) to prevent `Timeout calling "onTaskUpdate"` flakes, wait for `#prerender` detachment and poll ordered figures in `web/e2e/tools.spec.ts`, and expand `scripts/tests/test_ci_memory_budget.py` to reject newly added build/CI scripts with unbounded CPU scaling or worker pools.
