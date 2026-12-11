### Fixed

#### Route size verifier replays the candidate build it was given

The pinned route verifier records the candidate's chunks from the bundle Vite actually writes, so chunks that hold only a shared stylesheet no longer appear in the recorded graph without a file. Replay and the direct build now decide through one check whether a referenced path is a file, so a string naming a public directory no longer aborts the replay.
