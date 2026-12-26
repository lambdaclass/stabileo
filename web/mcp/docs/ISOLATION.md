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
                       state folder (in the system's temporary folder, one per session, removed by its own supervisor when the session ends normally)
```

- **Queue.** The supervisor keeps the tool calls in its own queue and hands the worker one at a time; other messages (tools/list, resources) go through at once. A queued call that is cancelled is taken out of the queue: it never reaches the worker and nothing restarts. A call that fails does not hold the queue. A call handed to a worker is never handed to another one.
- **Confirmation.** After every call that finished and before its answer goes out, the worker writes each changed model (snapshot, undo history, revision, self-weight, axes, accepted simplifications) to a new file, keeps the previous `session.json` as `session.prev.json`, writes `session.json` naming every model's file, the request id of that call and the files it created or replaced, then a backup copy of it. Renaming `session.json` into place is the only step that confirms a call (`src/lib/mcp/persist.ts`). A worker stopped at any instant leaves the state of the last confirmed call. Results are not kept: a new worker solves again when asked.
- **One worker per session.** The supervisor writes in the state folder the generation allowed to confirm, and each worker confirms only while it is that generation. When a worker is stopped, the supervisor first takes that right away from it, then waits until the process has ended (`STABILEO_MCP_EXIT_WAIT_MS`, 10 s), and only then starts the next one. If it does not end in that time, the session is blocked: no call runs, every call and request is answered "the session needs recovery", and the supervisor keeps waiting; when the process ends, the next generation starts and the session goes on. Two workers never work on one session.
- **When the state cannot be saved** (a full disk, a folder without permission, a worker that no longer owns the session), the call is undone in memory and the answer says so: "… was not kept". Files the call created are removed only while each still is the very file it wrote (same device and inode); files it replaced keep their new content, and the answer names them.
- **Effects of an interrupted call: told, never undone.** Each outcome is told by request id, in the answer of the interrupted call (time limit, memory, crash) or, for a cancelled call, which gets no answer as the protocol asks, in `supervisor_notices` of the next answer:

  | Outcome | Meaning |
  |---|---|
  | `cancelled_without_effects` | Cancelled in the queue, or before it was confirmed, and it wrote no file |
  | `cancelled_incomplete` | Cancelled before it was confirmed: its changes to the models were not kept, but files it had already written stay (listed) |
  | `confirmed_before_cancellation` | It had finished and was confirmed when the cancellation arrived: its changes are kept (files listed) |
  | stopped before it was confirmed | Time limit, memory or crash: models as before it; files it had already written listed (a replaced file keeps the new content), or "It wrote no file" |
  | finished and confirmed, answer lost | The worker stopped after the confirmation and before the answer: changes kept, files listed |
  | `recovery_needed` | The worker did not end: what the call did cannot be told yet; the session is blocked until it ends |

  Files are listed as created or replaced (the previous content of a replaced file is not restored). A file counts as written by the call only when, at its path, the file has the identity the worker wrote down before publishing it: device, inode and creation time to the nanosecond (an inode number alone is reused as soon as a file is deleted, which Linux does at once). A file someone else put there meanwhile is never counted as the call's, nor touched. On a file system that keeps no creation time, nothing can be proved and nothing is removed: a file the call was publishing is then listed as one that may hold what it wrote (`files_uncertain`), never left out.
- **Recovery report.** A restarted worker answers its first call with `session_recovered`: the models restored as confirmed, the models saved for recovery, and what needs attention. A lost or damaged `session.json` is replaced by its backup copy. A model file no confirmation names (a change prepared and never confirmed, or a model deleted) is never put back, and is named. When neither copy can be read, nothing is put back as confirmed: each model found is saved as a `.ded` in a `recovered-<date>` folder of the user's folder, to open with `import_model`, and the answer says that one of them may be a deleted model or an unconfirmed change. A confirmed model whose file is damaged is set aside as `damaged-<file>`, and an older revision of it, if one is there, is saved the same way.
- **Temporary files.** Before making a temporary file in the user's folder the worker writes it down in the state folder, then adds its identity once it exists. After a worker is stopped, the supervisor removes a temporary only while it is still that very file, inside the folder: never a file at the same path that something else put there, nor one of another session.
- **Ending.** When the assistant closes the connection, its output closes, or the supervisor gets SIGINT, SIGTERM or SIGHUP, it stops the worker and waits for it. Only once the worker has ended, it removes its own temporaries and then its state folder, and only while the folder at that path is still the one it made: the same device and inode it noted at the start, a real folder of the user (no link), with the `owner` record it wrote (format, its process id, that device and inode). Otherwise the folder is left as it is and the log says why. Links inside it are removed, never followed. A supervisor never looks at any other folder: there is no clean-up at the start, so a session that starts or ends never removes another session's folder, open or left behind. If the supervisor itself is killed or crashes, its worker ends with it and its folder stays (see [PRIVACY.md](PRIVACY.md)). A session lives as long as its supervisor: recovery covers a worker that stops, never a closed client or a killed supervisor, and no session adopts the folder of another.
- `--doctor`, `--version` and the other flags go to `server.js` unchanged. `server.js` still runs alone, without the supervisor (0.3.0-beta.3).

## Tests

`mcp/supervisor.test.mjs` (Node built-ins only; the CI matrix runs it on Linux, Windows and macOS with Node 20, 22 and 24 against the installed package):

| Test | What it checks |
|---|---|
| Cancellation of the running call | No answer; a new worker; every model back with its revisions; undo after the restart; the model solves again |
| Queued modifications cancelled behind a running calculation | `create_model`, `edit_model`, `delete_model` and `export_bundle` queued behind a 5 s parametric study and cancelled: the study finishes normally, none of them runs or answers, models, revisions and history unchanged, no file written, no restart |
| Answers crossing a cancellation, a time limit and a crash | 24 calls with the interruption at staggered moments (for the cancellation and the crash, spread from at once to half again what the same call takes untouched on that machine, so both sides win on a slow runner too): whatever won, the models match what the assistant was told (no answer: no model; answered: the model; "finished and kept": the model; "stopped": none) |
| Time limit | Answered as stopped, with no number in the text; the next solve is valid |
| Memory limit | Answered with the size measured and the limit |
| Crash | Idle and during a call; the running call is told; models stay |
| Interrupted writes | Twelve kills during `export_bundle`: each file whole or absent; the dead worker's written-down temporary removed; a temporary nothing proves it made, one of another process and a recorded path outside the folder all left alone |
| Two sessions at once | Same folder; a cancellation in one leaves the other's call to finish; each keeps its own models; one file name taken once |
| The tests' own temporary folder | Every supervisor the tests start keeps its state folder inside the run's temporary folder |
| Supervisor killed | Its worker ends; its state folder stays as it was, with the confirmed session |
| Starting and ending remove nothing else | With a killed session's folder, one in the 0.3.0-beta.4 format, a copy of a state folder, folders of the same name shape (an `owner` of text, of a dead process, none) and a link to a user folder present: two sessions start and end; every one of those keeps its exact contents; the session that ends removes only its own folder, its exported file stays, and the other session goes on |
| Ending when the folder cannot be proved its own | Another folder put at its path, an `owner` record incomplete, missing or naming another folder: the folder is left with all its contents, and the log says why |
| Ending removes its own folder only | A link inside the state folder is removed, its target kept; a record naming an exported file, and one naming a temporary-like file of another identity, remove neither |
| Stopped with SIGTERM | Ends like a closed session: worker first, then its own folder; the files folder stays |
| Repeated crashes | Growing pause logged; calls made meanwhile answered |
| Damaged saved state | A damaged model file, a lost `session.json`, an unfinished write and a damaged `session.json`: the confirmed models back from the backup copy, each problem named once in `session_recovered` |
| A worker that ends late | The session is blocked until it has ended (calls and requests are told it needs recovery); only then the next generation starts |
| A worker that never ends | Every call is told the session needs recovery; no second worker starts; the session's end stops it |
| Effects told, never undone | A cancelled call confirmed before the cancellation (notice, its file kept); a stopped call that had written a file (named in its answer); a stopped and a cancelled call that had replaced a file (named as replaced, its new content kept); a file written where no creation time can be proved (named as uncertain, never "It wrote no file"); a file replaced by someone else meanwhile (not counted, not touched); a queued call cancelled (notice) |
| Temporaries by identity | A temporary still the worker's is removed; one replaced at the same path by another program is left, and the log says so |
| Calls waiting behind a stopped one | After a time limit and after a crash, three queued edits each run once (the result counts them), a failing call does not hold the queue |
| Every step against every interruption | A call queued, started, writing (its file published), confirmed, with half its answer written, or answered, against a cancellation, the time limit, the memory limit, a worker crash, the client closing and the supervisor killed (31 cells; 2 not applicable): one outcome per call (an answer or a notice, none once the client is gone), the files told are the files on disk with no temporary left, a cancelled queued call never runs, a waiting call runs once on the next worker, half an answer never reaches the client, no worker outlives its session; decoy folders with the state prefix (owner of another process, unreadable, absent, another session's leftovers, a link) and a second open session untouched. The steps are events the test worker prints, not times |
| Files after a call stopped while writing | A file replaced keeps the new content and is named as replaced; one whose creation time cannot be proved is named in `files_uncertain`; one the user changed meanwhile is not counted; the folder before and after differs by that file only |

Every supervisor the tests start gets a temporary folder of the test run (`TMPDIR`, `TMP`, `TEMP`), and every folder the tests make is inside it; the run removes that folder alone when it ends. Measured on macOS (Apple silicon): the twenty-three pass in about 85 s with Node 24 and with Node 20. The crossing test prints its seed and the command to repeat a run (`STABILEO_SUP_SEED`). On Windows the two tests of a worker that ignores being stopped are skipped: there, any signal ends a process, so such a worker cannot be emulated. From the kill to the next answer (new worker, engine loaded, models adopted) took 394 to 461 ms in five restarts.

`src/lib/mcp/__tests__/persist.test.ts` (vitest): a full disk and a state folder without permission during an edit, a creation and an export (memory, disk and answer agree, the exported file removed, the next call works); restores after several calls; a lost or damaged `session.json` (backup copy used, a model deleted at the last call stays deleted); both copies lost (nothing put back, every model saved as a `.ded` that opens); a change prepared and never confirmed (not applied, named); a damaged confirmed model (set aside, older revision saved); a worker of an older generation (cannot confirm).

## Costs and limits

- Two processes: the supervisor adds about 50 MB at rest (measured 51 MB, beside a worker of 270 MB).
- Each finished call writes `session.json`, and each change writes the changed model (a 1000-member model is about 200 KB).
- A cancelled call that had changed a model loses that change (the model is as before the call); the answer says so.
- The memory check runs every half second: a worker that grows by several GB in less than that can still reach the operating system's limit before it is stopped.
- In the 0.3.0-beta.4 package and later; 0.3.0-beta.3 (pull request #2959 alone) runs without it.

## What needs the engine (independent requirements)

- A cooperative interruption check inside long factorizations and eigen iterations, so a computation can stop without killing the process and the results already in memory stay.
- Progress callbacks from the multi-case solve and the eigen solvers, for `notifications/progress`.
- A memory ceiling for the WebAssembly instance, with a refusal instead of an abort when it is reached.
- The dense LU in the PCG preconditioner on long chains (137 s for 1000 members with 1000 loads): a sparse or banded factorization would remove the case that most needs cancelling.
