### Fixed

#### An example whose loads come after a frame keeps an edit or project made meanwhile (2026-12-01)

Opening a generated-loads example finished any background remesh before taking the copy it restores on failure, but it took that copy before fetching the example. A model edited or a project opened in the frame while the example's loads were being generated was then overwritten by the example's loads, or by the restored copy if they were refused. The example is now fetched before the model is touched, and when the model changes in that frame the load stops with a message and leaves the model as the user left it.
