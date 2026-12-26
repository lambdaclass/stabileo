### Fixed
#### Design no longer stops on some tapered members with a distributed load (2026-12-25)

For some lengths, about one in eight, the load of a tapered member's last piece ended one rounding
past the member, and reading its diagrams for design stopped with an engine error. Loads now end on it.
