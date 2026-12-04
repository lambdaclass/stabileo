### Changed

#### Research-touching PRs can itemise the Italian copy of new strings (2026-12-04)

Once a base ships Italian, the route-size meter accepted at most 128 bytes of new Italian copy per route on a pull request that also touches research paths, and no allowance could raise that, so a research-touching change that added more than 128 bytes of Italian copy to a route could never pass. An entry in `web/scripts/research-route-allowances.json` with `"locale": "it"` and `"after": "it-shipped"` now allows its bytes of Italian copy on its route, on top of the 128-byte tolerance; those bytes cannot be spent on code outside the Italian copy. The #2595 rollout entries, which carry no `after`, still count for nothing once Italian ships, and a post-ship entry is rejected while the base does not yet ship Italian. `make test.web.route-budget` runs the meter's tests and is part of `make test.ci-scripts`.
