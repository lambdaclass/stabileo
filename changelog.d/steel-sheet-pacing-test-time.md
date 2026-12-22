### Fixed

#### The steel sheet's pacing tests no longer time out on a slow CI runner

The last case of `pacing.test.ts` solves the gallery shed and verifies it three times, which takes about 40 s on a fast CI runner against a limit of 45 s. On a runner some 15% slower it went over and failed `Web Unit (6/8)` on pull requests that do not touch the sheet. The limit for that file's cases is now 120 s; nothing they assert changed.
