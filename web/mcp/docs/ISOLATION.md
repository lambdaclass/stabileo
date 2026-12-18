# Cancelling long operations and protecting memory: the supervisor

The engine is synchronous WebAssembly in the server's own thread. While it computes, the server reads nothing from standard input, so a cancellation from the assistant could only be honoured after the computation ended. A pathological model (a chain of 1000 members with a load on each) takes 137 s to solve, and an assistant can ask for a modal analysis until 90 % of the mass on a large model. The supervisor makes cancellation, time limits and memory limits work without any change to the engine.

## How it works

```
assistant ── stdio ──▶ supervisor.mjs (Node built-ins only; never computes)
                          │  passes every message on, and every answer back
                          ▼
                       server.js, the worker ── killed and started again on cancel, time limit, memory limit or crash
                          │  after every call that finished, before its answer: the session's models to a private folder
                          ▼
                       state folder (in the system's temporary folder, one per session, removed when the session ends)
```

- **State.** After every call that finished and before its answer goes out, the worker writes each changed model (snapshot, undo history, revision, self-weight settings) to a new file, then `session.json` naming every model's file and the request id of that call. Renaming `session.json` into place is the only step that makes a call's changes kept; files it no longer names are deleted after it. A worker killed at any instant leaves the state of the last finished call (`src/lib/mcp/persist.ts`). Results are not kept: a new worker solves again when asked.
- **Cancellation.** A `notifications/cancelled` for the call the worker is running kills the worker; a new one starts on the same state, and the calls that had not started are sent to it again. The cancelled call gets no answer, as the protocol asks. A cancelled call that had not started is not sent to the new worker.
- **Time limit.** A call running longer than `STABILEO_MCP_CALL_TIMEOUT_S` (600 s by default) is stopped the same way and answered as stopped.
- **Memory.** The worker runs with `--max-old-space-size` (`STABILEO_MCP_WORKER_HEAP_MB`, 2048). WebAssembly memory is outside that limit, so while a call runs the supervisor reads the worker's resident size every half second (`/proc` on Linux, `ps` on macOS, `tasklist` on Windows) and stops it above `STABILEO_MCP_WORKER_MAX_MB` (4096).
- **Crash.** A worker that stops on its own is started again; the call it was running is answered as stopped. More than `STABILEO_MCP_CRASHES_PER_MINUTE` (5) crashes in a minute make the next start wait 1 s, then 2, 4… up to 30 s; calls made meanwhile wait and are answered.
- **What the interrupted call is told.** "Stopped: <why>. Nothing it computed is given, and nothing it changed was kept: the session's models are as they were before it, with their undo history." If the worker died after keeping the call's changes but before its answer went out (the request id in `session.json` says so), the answer says instead that the call finished and its changes were kept, and that its answer was lost. No number of an interrupted call is ever given.
- **Files.** A worker killed while writing a user file leaves its temporary file (`.<name>.<pid>.<hex>.tmp`, never the file's own name: files are published by a hard link only after every byte is checked). The supervisor removes the temporary files of that worker's pid in the folder, and only those: another session writing in the same folder keeps its own.
- **Ending.** When the assistant closes the connection, or the supervisor gets SIGINT, SIGTERM or SIGHUP, it kills the worker and removes the state folder. If the supervisor itself is killed, its worker ends with it (its input closes), and the next supervisor removes state folders whose owner is gone.
- `--doctor`, `--version` and the other flags go to `server.js` unchanged. `server.js` still runs alone, without the supervisor.

## Tests (`mcp/supervisor.test.mjs`, Node built-ins only)

| Test | What it checks |
|---|---|
| Cancellation | No answer to the cancelled call; a new worker; every model back with its revisions; three undos after the restart go back to the original loads; the model solves again |
| Cancelled before it started | Not sent to the new worker; its model is never made |
| Time limit | Answered as stopped, with no number in the text; the next solve is valid |
| Memory limit | Answered with the size measured and the limit |
| Crash | Idle and during a call; the running call is told; models stay |
| Interrupted writes | Twelve kills at varying moments of `export_bundle`: each file is whole (parses) or absent; no temporary file left; temporaries of the dead worker removed in subfolders, another live process's kept |
| Two sessions at once | Same folder; a cancellation in one leaves the other's call to finish; each keeps its own models; one file name taken once |
| Nothing left behind | Supervisor killed: its worker ends; a dead supervisor's state folder removed by the next |
| Repeated crashes | Growing pause (1 s, 2 s) logged; the calls made meanwhile answered |

Measured on macOS (Apple silicon, Node 24): all nine pass in 32 s. From the kill to the next answer (new worker, engine loaded, models adopted) took 394 to 461 ms in five restarts; the state written after each call is the changed models only.

## Costs and limits

- Two processes: the supervisor adds about 50 MB at rest (measured 51 MB, beside a worker of 270 MB).
- Each finished call writes `session.json`, and each change writes the changed model (a 1000-member model is about 200 KB).
- A cancelled call that had changed a model loses that change (the model is as before the call); the answer says so.
- The memory check runs every half second: a worker that grows by several GB in less than that can still reach the operating system's limit before it is stopped.
- Not in the 0.3.0-beta.3 package: this is the next step, on its own branch.

## What needs the engine (independent requirements)

- A cooperative interruption check inside long factorizations and eigen iterations, so a computation can stop without killing the process and the results already in memory stay.
- Progress callbacks from the multi-case solve and the eigen solvers, for `notifications/progress`.
- A memory ceiling for the WebAssembly instance, with a refusal instead of an abort when it is reached.
- The dense LU in the PCG preconditioner on long chains (137 s for 1000 members with 1000 loads): a sparse or banded factorization would remove the case that most needs cancelling.
