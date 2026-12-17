# Stabileo-Bench

Structural problems with closed-form answers (beams, frames, trusses, buckling, vibration),
worked out from the textbook formulas in `tasks.mjs`, so the bench measures an AI assistant
against mechanics, not against Stabileo. Each task runs once with Stabileo's MCP server and, with
`BASELINE=1`, once with no tool at all.

```bash
npm run mcp:build
node mcp/bench/run.mjs                      # every task, with Stabileo
BASELINE=1 node mcp/bench/run.mjs ss-beam-udl euler-column   # some tasks, with and without
```

A task passes when every answer is within 2 % (`TOL`). Results land in `mcp/dist/bench`.
