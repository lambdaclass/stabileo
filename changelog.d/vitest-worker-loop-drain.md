### Fixed
#### Web Unit messages posted before a test ends arrive before the next test (2026-12-04)

The unit setup now waits after every test until the worker's event loop has delivered every message already posted to it, including Vitest's own RPC replies. Yielding one `setImmediate` let the next test start first when a test ended inside a message callback, which failed the between-tests check on a loaded runner. (#2439)
