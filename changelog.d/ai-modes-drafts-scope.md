### Fixed

#### Stabileo AI: Ask and Modify hold whatever the model answers, and a draft is never saved or left as the model (2026-12-27)

Ask no longer runs an action the model writes as text or a tool call nobody offered, and Modify refuses a new model written as text as it already refused the call. With a draft waiting, `/ask` asks about it without touching it. A draft that waits is not what autosave, the workspace, a saved file or the cloud copy write: they keep the model accepted before it, so reloading the page no longer brings an unaccepted draft back as the project. Discarding a draft that was changed by hand gives back the accepted model instead of the draft, and says the changes went with it. The draft card now says what a change reaches outside the selection it was asked with, counts supports and loads, and offers the change of the selection alone. Kept conversations belong to their account and project: another project's is taken up only after a notice.
