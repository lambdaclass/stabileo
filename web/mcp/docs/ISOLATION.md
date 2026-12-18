# Cancelling long operations and protecting memory (proposal)

## Where we are (0.3.0-beta.2)

The engine is synchronous WebAssembly in the server's own thread. While it computes, the process reads nothing from standard input: a cancellation from the assistant waits until the computation ends. Measured: an 845-member shed solves in 1 s and its 12 modes take 1.3 s, but a pathological model (a chain of 1000 members with a load on each) takes 137 s, and an assistant can ask for `until_mass` modal on a large model. The parametric sweep already stops between runs. A session keeps at most 512 MB of models and history (`STABILEO_MCP_SESSION_MB`), dropping the oldest undo history first.

## Proposal: a supervisor process

```
assistant ── stdio ──▶ supervisor (thin, never computes)
                          │  forwards each call, keeps every model of the session as a .ded the worker writes after each change
                          ▼
                       worker (today's server)  ── killed and restarted on cancel, timeout or memory limit
```

1. The supervisor speaks MCP to the assistant and forwards calls to a worker process over stdio.
2. After every call that changes a model, the worker writes it (the session's models, already snapshots) to a private folder; the supervisor keeps their list.
3. On `notifications/cancelled`, on a time limit per tool, or when the worker's resident memory passes a limit, the supervisor answers the pending call with a clear error, kills the worker and starts a new one, which imports the models back. The assistant keeps every model it had; only the interrupted call is lost.
4. Progress: the supervisor sends `notifications/progress` for the phases it knows (each run of a sweep, each analysis of a report); finer progress needs the engine (below).
5. Memory: the worker runs with `--max-old-space-size`; WebAssembly memory is outside that limit, so the supervisor also watches the worker's resident memory and restarts it above a threshold. The supervisor's own memory stays small.

### Measured with the proof of concept (`mcp/poc/supervisor-poc.mjs`)

| Step | Time |
|---|---|
| Server start, engine loaded | 340 ms |
| Long solve cancelled: worker killed, call answered | at once |
| Fresh worker started | 338 ms |
| Kept model imported back and solved again | 840 ms in all after the kill |

### Cost and risks

About 300 lines (supervisor, state hand-over, tests). Risks: a model changed by a call that was cancelled half way is restored as it was before the call (correct, and must be said in the answer); two processes double the memory at rest (about 270 MB more); Windows needs `taskkill` semantics for the kill. Worker threads in one process were considered and set aside: terminating a thread in the middle of a WebAssembly call works, but the stores are module-level state shared by the app's code, and a thread restart would have to rebuild them the same way a process restart does, without the memory isolation.

## What needs the engine (independent requirements, not in this round)

- A cooperative interruption check inside long factorizations and eigen iterations, so a computation can stop without killing the process.
- Progress callbacks from the multi-case solve and the eigen solvers.
- A memory ceiling for the WebAssembly instance, with a refusal instead of an abort when it is reached.
- The dense LU in the PCG preconditioner on long chains (137 s for 1000 members with 1000 loads): a sparse or banded factorization would remove the case that most needs cancelling.
