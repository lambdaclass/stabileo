### Fixed
#### Web Unit shard 8 worker RPC timeouts

Design and export tests give Vitest time to process worker replies between design stages and between members of the frame search, whose run clock leaves out the time spent paused. The resize tests yield between rounds. The unit setup reports long event-loop stalls with the file name. (#2439)

A staged design run that resumes after another design run or a model change came in during one of its pauses now refuses with a translated message instead of reporting from the other run's outcomes. Frame detailing and the family report run in one stage. (#2439)
