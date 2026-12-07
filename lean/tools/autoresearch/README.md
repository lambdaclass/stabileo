# Stabileo Autoresearch Prover Loop (`lean/tools/autoresearch`)

Compiler-in-the-loop Lean 4 prover harness with an explicit **ON/OFF kill switch**, **token + GPU dollar ledger**, **hard spend circuit breakers**, and pluggable **OpenRouter** + **Vast.ai** (`Goedel-Prover-V3-FP8`, `Goedel-Prover-V2-8B`, `LoopedQwen`) backends.

## Safety & Cost Guardrails

- **Default OFF:** Refuses to make any API call or rent any GPU until explicitly enabled with `on`.
- **Instant OFF + fail-safe GPU teardown:** Running `off` flips `.autoresearch/state.json` to `"enabled": false` (checked before every attempt and during Vast startup) and destroys any recorded active Vast.ai instance. If deletion fails or `VAST_API_KEY` is missing, the instance ID is retained in `state.json` and `off` exits non-zero so cleanup can be retried cleanly.
- **File-locked state & single-run guard:** `state.json` / `consumption.jsonl` updates are serialized with `fcntl.flock`, and `run.lock` prevents concurrent `autoresearch run` processes from racing budgets or orphaning GPUs.
- **Authenticated ephemeral Vast.ai endpoints & full startup billing:** Each Vast.ai vLLM instance boots with a random per-instance `VLLM_API_KEY` (`--api-key`), bills wall-clock GPU cost from boot through teardown (even on startup timeouts), and never forwards `HF_TOKEN` to third-party hosts unless `--forward-hf-token` is explicitly passed.
- **Hard budget caps:** Enforces `--max-usd-per-run` (shared across `--problem ALL`), `--max-usd-per-day`, `--max-gpu-minutes-per-day`, and `--max-attempts` before every call.
- **Hardened zero-trust Lean 4 kernel gate:** Strips nested comments before checking, blocks metaprogramming/IO/syntax/context hijacking (`#eval`, `#print`, `IO.`, `System.`, `macro`, `elab`, `notation`, `namespace`, `section`, `variable`, `local`, `sorry`, `admit`, `axiom`, `constant`, `opaque`, `native_decide`, `unsafe`, `implemented_by`), preserves every helper definition and the exact theorem signature verbatim, scrubs API keys from `lake env lean`'s environment, kills the full process group on timeout, and anchors `#print axioms` strictly to the target theorem (`⊆ [propext, Classical.choice, Quot.sound]`).
- **No secrets in git:** Keys (`OPENROUTER_API_KEY`, `VAST_API_KEY`, optional `HF_TOKEN`) are read exclusively from environment variables; `.autoresearch/` and `AutoresearchOut/` are gitignored.

## Quick Start (from `lean/`)

```bash
# 1. Inspect available presets and open problems
python3 -m tools.autoresearch presets
python3 -m tools.autoresearch problems

# 2. Turn the loop ON (and check consumption at any time)
python3 -m tools.autoresearch on
python3 -m tools.autoresearch status

# 3. Dry-run first ($0 spent)
python3 -m tools.autoresearch run --preset vast-goedel-v3-fp8 --problem OP-07 --dry-run

# 4a. Run via OpenRouter (per-token billing, zero idle GPU)
export OPENROUTER_API_KEY="sk-or-..."
python3 -m tools.autoresearch run \
  --preset openrouter-qwen-coder \
  --problem OP-07 \
  --max-usd-per-run 1.00 \
  --max-usd-per-day 5.00

# 4b. Run Goedel-Prover-V3-FP8 (27B Lean 4 agent) on an ephemeral Vast.ai GPU
#     (authenticated vLLM, automatically destroyed in a `finally` block)
export VAST_API_KEY="..."
python3 -m tools.autoresearch run \
  --preset vast-goedel-v3-fp8 \
  --problem OP-07 \
  --max-usd-per-run 2.00 \
  --max-usd-per-day 5.00 \
  --max-gpu-minutes-per-day 90

# 4c. Run Goedel-Prover-V2-8B on a cheap 24 GB GPU (~$0.25-$0.45/hr)
python3 -m tools.autoresearch run --preset vast-goedel-v2-8b --problem OP-07

# 4d. Run LoopedQwen (https://github.com/jasontitus/loopedqwen) on Vast.ai
python3 -m tools.autoresearch run --preset vast-loopedqwen --problem OP-04

# 5. Turn the loop OFF immediately (and destroy any active Vast GPU)
python3 -m tools.autoresearch off
```

## Consumption Ledger

Every attempt and GPU billing slice is appended to `lean/.autoresearch/consumption.jsonl`. Run `python3 -m tools.autoresearch status --json` to integrate daily/all-time spend and solved counts into scripts or dashboards.

## Admin Queue Worker Mode

Admins can configure encrypted provider keys (`OPENROUTER_API_KEY`, `VAST_API_KEY`, optional `HF_TOKEN`), budget caps, and the master kill switch directly in `admin.stabileo.com/autoresearch`, generate a one-time worker token, and run a Lean-equipped worker anywhere:

```bash
export AUTORESEARCH_WORKER_TOKEN="stbl_ar_..."
python3 -m tools.autoresearch worker --api-url https://api.stabileo.com --poll-interval 10
```

Each claimed run receives only the single provider key required for that run in process memory (never written to disk and stripped from `lake env lean` subprocesses), sends periodic heartbeats, and halts immediately if an admin cancels the run or flips the kill switch OFF.
