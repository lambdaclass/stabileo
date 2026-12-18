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

- **Queue.** The supervisor keeps the tool calls in its own queue and hands the worker one at a time; other messages (tools/list, resources) go through at once. A queued call that is cancelled is taken out of the queue: it never reaches the worker, gets no answer, and nothing restarts.
- **State.** After every call that finished and before its answer goes out, the worker writes each changed model (snapshot, undo history, revision, self-weight, axes, accepted simplifications) to a new file, keeps the previous `session.json` as `session.prev.json`, and writes `session.json` naming every model's file, the request id of that call and the files it created or replaced. Renaming `session.json` into place is the only step that makes a call's changes kept; files neither list names are deleted after it. A worker killed at any instant leaves the state of the last finished call (`src/lib/mcp/persist.ts`). Results are not kept: a new worker solves again when asked.
- **When the state cannot be saved** (a full disk, a folder without permission), the call is undone in memory as well: the session is put back as it was kept, files the call created are removed, and the answer says so ("… was not kept: the session could not be saved …"). What the assistant is told, what the worker holds and what is on disk always agree.
- **Generations.** On a cancellation of the running call, a time limit, a memory limit or a crash, the supervisor kills the worker, waits until it has ended (up to 10 s), and only then starts the next one on the same state. Anything an earlier generation still writes is ignored. A worker takes calls, and its time limit starts, only once it has answered its initialize.
- **Cancellation of the running call.** No answer, as the protocol asks. If the worker had kept the call before it was killed (`session.json` names it), the supervisor puts `session.prev.json` back and removes the files the call created; files it replaced keep their new content, and the supervisor's log says which.
- **Time limit** (`STABILEO_MCP_CALL_TIMEOUT_S`, 600 s), **memory** (`STABILEO_MCP_WORKER_MAX_MB`, 4096, read every half second from `/proc`, `ps` or `tasklist`; the worker also runs with `--max-old-space-size`, `STABILEO_MCP_WORKER_HEAP_MB`) and **crash**: the interrupted call is answered "stopped: <why>. Nothing it computed is given, and nothing it changed was kept", or, when `session.json` names it, that it finished and was kept and only its answer was lost. More than `STABILEO_MCP_CRASHES_PER_MINUTE` (5) crashes in a minute make the next start wait 1, 2, 4… up to 30 s; calls wait.
- **Recovery report.** A restarted worker answers its first call with `session_recovered`: the models it restored and what needs attention. Nothing is dropped silently: a model whose file is damaged is set aside as `damaged-<file>` and named; a `session.json` that is missing or damaged is rebuilt from the model files, naming any model found in more than one version; an unfinished write is removed and said.
- **Temporary files.** Before making a temporary file in the user's folder, the worker writes it down in the state folder, and strikes it off when the file is gone. After a killed worker, the supervisor removes only the temporaries that worker wrote down, still there, inside the folder: never a file whose origin it cannot prove, nor one of another session.
- **Ending.** When the assistant closes the connection, or the supervisor gets SIGINT, SIGTERM or SIGHUP, it kills the worker, waits for it, and removes the state folder. If the supervisor itself is killed, its worker ends with it, and the next supervisor removes state folders whose owner is gone.
- `--doctor`, `--version` and the other flags go to `server.js` unchanged. `server.js` still runs alone, without the supervisor.

## Tests

`mcp/supervisor.test.mjs` (Node built-ins only; the CI matrix runs it on Linux, Windows and macOS with Node 20, 22 and 24 against the installed package):

| Test | What it checks |
|---|---|
| Cancellation of the running call | No answer; a new worker; every model back with its revisions; undo after the restart; the model solves again |
| Queued modifications cancelled behind a running calculation | `create_model`, `edit_model`, `delete_model` and `export_bundle` queued behind a 5 s parametric study and cancelled: the study finishes normally, none of them runs or answers, models, revisions and history unchanged, no file written, no restart |
| Answers crossing a cancellation, a time limit and a crash | 24 calls with the interruption at staggered moments: whatever won, the models match what the assistant was told (no answer: no model; answered: the model; "finished and kept": the model; "stopped": none) |
| Time limit | Answered as stopped, with no number in the text; the next solve is valid |
| Memory limit | Answered with the size measured and the limit |
| Crash | Idle and during a call; the running call is told; models stay |
| Interrupted writes | Twelve kills during `export_bundle`: each file whole or absent; the dead worker's written-down temporary removed; a temporary nothing proves it made, one of another process and a recorded path outside the folder all left alone |
| Two sessions at once | Same folder; a cancellation in one leaves the other's call to finish; each keeps its own models; one file name taken once |
| Nothing left behind | Supervisor killed: its worker ends; a dead supervisor's state folder removed by the next |
| Repeated crashes | Growing pause logged; calls made meanwhile answered |
| Damaged saved state | A damaged model file, a lost `session.json`, an unfinished write and a damaged `session.json`: every other model back, each problem named once in `session_recovered` |

Measured on macOS (Apple silicon, Node 24): the eleven pass in 54 s. From the kill to the next answer (new worker, engine loaded, models adopted) took 394 to 461 ms in five restarts.

`src/lib/mcp/__tests__/persist.test.ts` (vitest): a full disk and a state folder without permission during an edit, a creation and an export (memory, disk and answer agree, the exported file removed, the next call works); restores from an intact state, a damaged model, a lost, damaged or half-renamed `session.json`, and two versions of one model.

## Costs and limits

- Two processes: the supervisor adds about 50 MB at rest (measured 51 MB, beside a worker of 270 MB).
- Each finished call writes `session.json`, and each change writes the changed model (a 1000-member model is about 200 KB).
- A cancelled call that had changed a model loses that change (the model is as before the call); the answer says so.
- The memory check runs every half second: a worker that grows by several GB in less than that can still reach the operating system's limit before it is stopped.
- Not in the 0.3.0-beta.3 package: it is on its own branch and pull request, stacked on the beta's.

## What needs the engine (independent requirements)

- A cooperative interruption check inside long factorizations and eigen iterations, so a computation can stop without killing the process and the results already in memory stay.
- Progress callbacks from the multi-case solve and the eigen solvers, for `notifications/progress`.
- A memory ceiling for the WebAssembly instance, with a refusal instead of an abort when it is reached.
- The dense LU in the PCG preconditioner on long chains (137 s for 1000 members with 1000 loads): a sparse or banded factorization would remove the case that most needs cancelling.
