# Stabileo Autoresearch Prover Loop (`lean/tools/autoresearch`)

Compiler-in-the-loop Lean 4 prover harness with an explicit **ON/OFF kill switch**, **token + GPU dollar ledger**, **hard spend circuit breakers**, and pluggable **OpenRouter** + **Vast.ai** (`Goedel-Prover-V3-FP8`, `Goedel-Prover-V2-8B`, `LoopedQwen`) backends.

## Safety & Cost Guardrails

- **Default OFF:** Refuses to make any API call or rent any GPU until explicitly enabled with `on`.
- **Instant OFF + GPU teardown:** Running `off` flips `.autoresearch/state.json` to `"enabled": false` (checked before every attempt and during Vast startup) and destroys any recorded active Vast.ai instance.
- **Hard budget caps:** Enforces `--max-usd-per-run`, `--max-usd-per-day`, `--max-gpu-minutes-per-day`, and `--max-attempts` before every call.
- **Zero-trust Lean 4 kernel gate:** Rejects any candidate that edits the target theorem signature, uses `sorry` / `admit` / `native_decide` / `axiom` / `unsafe` / `implemented_by`, or depends on axioms outside `[propext, Classical.choice, Quot.sound]`.
- **No secrets in git:** Keys (`OPENROUTER_API_KEY`, `VAST_API_KEY`, optional `HF_TOKEN`) are read exclusively from environment variables; `.autoresearch/` and `AutoresearchOut/` are gitignored.

## Quick Start (from `lean/`)

```bash
# 1. Inspect available presets and open problems
python3 -I -m tools.autoresearch presets
python3 -I -m tools.autoresearch problems

# 2. Turn the loop ON (and check consumption at any time)
python3 -I -m tools.autoresearch on
python3 -I -m tools.autoresearch status

# 3. Dry-run first ($0 spent)
python3 -I -m tools.autoresearch run --preset vast-goedel-v3-fp8 --problem OP-07 --dry-run

# 4a. Run via OpenRouter (per-token billing, zero idle GPU)
export OPENROUTER_API_KEY="sk-or-..."
python3 -I -m tools.autoresearch run \
  --preset openrouter-qwen-coder \
  --problem OP-07 \
  --max-usd-per-run 1.00 \
  --max-usd-per-day 5.00

# 4b. Run Goedel-Prover-V3-FP8 (27B Lean 4 agent) on an ephemeral Vast.ai GPU
#     (automatically destroyed in a `finally` block on completion, error, or budget stop)
export VAST_API_KEY="..."
python3 -I -m tools.autoresearch run \
  --preset vast-goedel-v3-fp8 \
  --problem OP-07 \
  --max-usd-per-run 2.00 \
  --max-usd-per-day 5.00 \
  --max-gpu-minutes-per-day 90

# 4c. Run Goedel-Prover-V2-8B on a cheap 24 GB GPU (~$0.25-$0.45/hr)
python3 -I -m tools.autoresearch run --preset vast-goedel-v2-8b --problem OP-07

# 4d. Run LoopedQwen (https://github.com/jasontitus/loopedqwen) on Vast.ai
python3 -I -m tools.autoresearch run --preset vast-loopedqwen --problem OP-04

# 5. Turn the loop OFF immediately (and destroy any active Vast GPU)
python3 -I -m tools.autoresearch off
```

## Consumption Ledger

Every attempt and GPU billing slice is appended to `lean/.autoresearch/consumption.jsonl`. Run `python3 -I -m tools.autoresearch status --json` to integrate daily/all-time spend and solved counts into scripts or dashboards.
