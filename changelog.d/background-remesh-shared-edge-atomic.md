### Fixed
#### An edit during a background remesh no longer leaves plates that share an edge with mismatched meshes

When an edit, an undo or a file restore lands while plates are being remeshed in the background, the plates that share mesh nodes with ones already remeshed are finished first, in the same undo step. Plates on a shared edge therefore always keep the same nodes along it. Plates that share nothing with the remeshed ones still stop and are reported as interrupted.
