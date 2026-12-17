### Fixed

#### Shard research E2E smoke runs and widen the E2E Site timeout

- Shards `research`-scoped PR E2E smoke runs across 6 shards (`RESEARCH_E2E_SHARDS = 6`) in `select-ci.py` and `run-area-e2e.py` so the 55+ research specs no longer time out in `E2E (1/1)`.
- Raises the `E2E Site` job timeout from 20 to 35 minutes for headroom under heavy runner load.
