### Fixed
#### Web Unit messages posted before a test ends arrive before the next test (2026-12-04)

The unit setup now waits after every test until the worker's event loop has delivered every message already posted to it, including Vitest's own RPC replies. Yielding one `setImmediate` let the next test start first when a test ended inside a message callback, which failed the between-tests check on a loaded runner. Each wait has its own marker, so concurrent tests that finish together no longer leave one wait hanging until the hook timeout. (#2439)
