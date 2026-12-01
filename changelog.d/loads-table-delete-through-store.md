### Fixed

#### The loads table deletes a load the way the rest of the app does (2026-12-01)

The delete button of a row in the loads table removed the load from the list in place. It now removes it through the same path as every other delete, so a load that belongs to a floor-load definition stays (it is edited through its definition) and the delete is one undo step.
