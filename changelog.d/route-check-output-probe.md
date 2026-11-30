### Fixed
#### Route size check

The route size check finds emitted workers and assets through the same file system it reads the build from, so a tool's solver worker and its imports are counted on every measured route.
