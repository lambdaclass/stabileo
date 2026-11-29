### Fixed

#### Verify snap measurements against the strip motion

The Vella research study balances the free nodal moments after applying a finite seed. Early snaps use the fold time reached by the prescribed clamp motion, including when playback ends earlier. Publication and playback check the reported jump and angle peaks against each run’s recorded strip motion. The Fig. 2c transition comparison and one-clamp controls now use the one-moving-clamp protocol. (#2320)
