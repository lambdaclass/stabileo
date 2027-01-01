### Fixed

#### Unit test shards are dealt by duration, so none runs into its time limit

Vitest gives each of the eight `Web Unit` shards the same number of files. One of them had four of the slowest files and 84 minutes of tests for two workers, and another had 12. The first finished within a minute or two of its 45-minute limit on most merge queue runs, and when a runner was slower it was cut and the pull request left the queue with no test failed. The 32 files that take two minutes or more are now dealt by duration, which leaves each shard with 40 to 54 minutes of tests. The limit has not changed, and every file still runs in exactly one shard.
