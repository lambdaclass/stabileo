# Stabileo Autoresearch Prover Loop (`lean/tools/autoresearch`)

Compiler-in-the-loop Lean 4 prover harness with an explicit **ON/OFF kill switch**, **token + dollar ledger**, **hard spend circuit breakers**, and pluggable **Anthropic Messages API** (`claude-sonnet-5-5` / `claude-opus-5-5` with live `check_lean` tool loop), **OpenRouter**, and legacy opt-in **Vast.ai** backends.

## Safety & Cost Guardrails

- **Default OFF:** Refuses to make any API call or rent any GPU until explicitly enabled with `on`.
- **Instant OFF + fail-safe GPU teardown:** Running `off` flips `.autoresearch/state.json` to `"enabled": false` (checked before every attempt and during Vast startup) and destroys any recorded active Vast.ai instance. If deletion fails or `VAST_API_KEY` is missing, the instance ID is retained in `state.json` and `off` exits non-zero so cleanup can be retried cleanly.
- **File-locked state & single-run guard:** `state.json` / `consumption.jsonl` updates are serialized with `fcntl.flock`, and `run.lock` prevents concurrent `autoresearch run` processes from racing budgets or orphaning GPUs.
- **Authenticated ephemeral Vast.ai endpoints & full startup billing:** Each Vast.ai vLLM instance boots via Docker native entrypoint (`runtype: "args"` on `vllm/vllm-openai:v0.19.0`) with a random per-instance `VLLM_API_KEY` env var (never embedded in `args_str`), filters for verified `amd64` GPUs with native FP8 (`compute_cap >= 890`), `CUDA >= 12.9`, `allocated_storage` matching the requested disk size, and a high-bandwidth/high-disk-throughput tier (`inet_down >= 1500 Mbps`, `disk_bw >= 1000 MB/s`, falling back if unavailable). Wall-clock GPU time is billed from boot through teardown (including startup timeouts and deletion latency), and `HF_TOKEN` is never forwarded to third-party hosts unless `--forward-hf-token` is explicitly passed.
- **SSE streaming & Goedel-Prover-V3 forced-close continuation:** Streams completions over SSE (`stream: true`, `include_usage: true`) with bounded line reads, explicit terminal/error checks, and 30s progress heartbeats to reduce idle-socket timeouts. On Vast/vLLM and `local-openai` endpoints, cut-off `<think>` blocks trigger one official Qwen3 / Goedel-Prover-V3 `continue_final_message` continuation (respecting live `off` state) before extracting the Lean 4 candidate.
- **Pre-attempt budget circuit breakers:** Enforces `--max-usd-per-run` (shared across `--problem ALL` or comma-separated lists like `OP-07,OP-09,OP-04`), `--max-usd-per-day`, `--max-gpu-minutes-per-day`, and `--max-attempts` before every attempt (note: an in-flight streaming generation finishes or times out before the next check).
- **Hardened zero-trust Lean 4 kernel gate:** Strips nested comments before checking, blocks metaprogramming/IO/syntax/context hijacking (`#eval`, `#print`, `IO.`, `System.`, `macro`, `elab`, `notation`, `namespace`, `section`, `variable`, `local`, `sorry`, `admit`, `axiom`, `constant`, `opaque`, `native_decide`, `unsafe`, `implemented_by`), preserves every helper definition and the exact theorem signature verbatim, scrubs API keys from `lake env lean`'s environment, kills the full process group on timeout, and anchors `#print axioms` strictly to the target theorem (`⊆ [propext, Classical.choice, Quot.sound]`).
- **No secrets in git:** Keys (`ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY`, `VAST_API_KEY`, optional `HF_TOKEN`) are read exclusively from environment variables stored outside the repository (for example a `chmod 600` file under `~/.config/stabileo/`); `.autoresearch/` and `AutoresearchOut/` are gitignored.

## Minimal Raw Anthropic Messages API Prover (Recommended Default)

Empirical Pack v3 benchmarks across 22 real Stabileo certifier & building-code targets showed **`claude-sonnet-5-5`** with live `lake env lean` feedback achieved **12/12 (100%)** at **~32s/proof** and **`~$0.03–$0.06/proof`** (minimal raw API with ephemeral prompt caching, vs. `11/18` at `$0.28/proof` and ~24 min/proof on rented Vast.ai RTX 4090 GPUs running `Goedel-Prover-V3-FP8`).

### 1. Store your Anthropic API key outside the repository (one time)

```bash
mkdir -p ~/.config/stabileo
umask 077
printf 'export ANTHROPIC_API_KEY="sk-ant-..."\n' > ~/.config/stabileo/autoresearch.env
chmod 600 ~/.config/stabileo/autoresearch.env
```

### 2. Run Claude Sonnet 5.5 with live `check_lean` compiler tool loop

```bash
source ~/.config/stabileo/autoresearch.env
(cd lean && python3 -m tools.autoresearch on && \
  python3 -m tools.autoresearch run \
    --preset anthropic-sonnet-5-5 \
    --problems-file structlean/PACK_V3_USEFUL.md \
    --problem CONSTR-01,INCL-01 \
    --rounds 1 --samples 1 \
    --max-usd-per-run 1.00 \
    --max-usd-per-day 5.00)
(cd lean && python3 -m tools.autoresearch off && python3 -m tools.autoresearch status)
```

For grand-challenge proofs that exhaust Sonnet, escalate with `--preset anthropic-opus-5-5`.

## Legacy / Opt-In: Goedel-Prover-V3 on Vast.ai

This runs [`PrincetonPLI/Goedel-Prover-V3-FP8`](https://github.com/princeton-pli/Goedel-Prover-V3) automatically end-to-end: it selects the cheapest verified `amd64` FP8 GPU matching the high-throughput tier (`VRAM >= 46 GB`, `cc >= 890`, `CUDA >= 12.9`, `allocated_storage = 120 GB`, preferring non-CN regions for HuggingFace Hub speed), boots `vllm/vllm-openai:v0.19.0` with the official Gated DeltaNet (`--gdn-prefill-backend triton`) and `--reasoning-parser qwen3` flags, streams proof attempts against your local Lean 4.34.1 + Mathlib kernel, writes any kernel-verified proof to `lean/AutoresearchOut/`, and destroys the Vast.ai GPU in a `finally` block (keeping the instance ID recorded in `state.json` for `off` retry if deletion ever fails).

### 1. Store your Vast.ai key outside the repository (one time)

```bash
mkdir -p ~/.config/stabileo
umask 077
printf 'export VAST_API_KEY="paste-your-vast-key-here"\n' > ~/.config/stabileo/autoresearch.env
chmod 600 ~/.config/stabileo/autoresearch.env
```

Never commit `autoresearch.env` or place API keys inside the `stabileo` checkout.

### 2. Pull the local Mathlib cache & run a $0 preview

```bash
(cd lean && lake exe cache get)
(cd lean && python3 -m tools.autoresearch --state-dir /tmp/stabileo-preview on && \
  python3 -m tools.autoresearch --state-dir /tmp/stabileo-preview run \
    --preset vast-goedel-v3-fp8 --problem OP-07,OP-09,OP-04 --dry-run && \
  python3 -m tools.autoresearch --state-dir /tmp/stabileo-preview off)
```

### 3. Run Goedel-Prover-V3-FP8 automatically on Vast.ai

```bash
source ~/.config/stabileo/autoresearch.env
(cd lean && python3 -m tools.autoresearch on && \
  python3 -m tools.autoresearch run \
    --preset vast-goedel-v3-fp8 \
    --problem OP-07,OP-09,OP-04 \
    --rounds 2 --samples 2 \
    --max-usd-per-run 1.50 \
    --max-usd-per-day 2.00 \
    --max-gpu-minutes-per-day 30)
(cd lean && python3 -m tools.autoresearch off && python3 -m tools.autoresearch status)
```

- Expect ~6–10 minutes cold boot (pulling `vllm/vllm-openai:v0.19.0` + 28.5 GiB FP8 weights + `torch.compile`), then ~20–36 tok/s streaming generation on a single 48 GB GPU (`~$0.60–$0.75/hr`).
- Override GPU bounds if needed with `--max-dph 1.50` or `--min-vram-gb 80` (for H100/RTX PRO 6000).
- To abort immediately from another terminal and tear down the GPU, run `source ~/.config/stabileo/autoresearch.env && (cd lean && python3 -m tools.autoresearch off)`.

### Verified live Vast.ai benchmark (2026-12-07)

- **Hardware auto-selected:** Vast.ai `RTX 6000Ada` (49 GB VRAM, `$0.616/hr`, `vllm/vllm-openai:v0.19.0`).
- **Boot time:** `556s` cold boot to `/v1/models` ready (28.51 GiB FP8 weights loaded in `140s`).
- **Result:** Proved the `OP-07` draft statement (`op07_hsr_moving_load_resonance_and_cancellation`) on attempt `r1.s2` (`6,254` completion tokens, `307.5s`), verified cleanly by Lean 4.34.1 + Mathlib v4.34.1 (`0 sorry`, axioms `[propext, Classical.choice, Quot.sound]`), then verified forced-close continuation + signature guard on `OP-09` and auto-destroyed the GPU cleanly upon hitting the daily GPU minute cap (`$0.28` for the proving session).
- **Scope honesty note:** The 2026-12-07 benchmark ran on the earlier `OP-07` draft statement whose part (1) proved the resonant geometric-series bound `(1 - r^M)/(1 - r) < 1/(1 - r)` while part (2) had a `True` placeholder (since tightened in `OPEN_PROBLEMS.md` to require the actual zero-residual odd-harmonic cancellation integrals for `j ≥ 1`); this run validated the automatic Vast.ai + Goedel-Prover-V3 verification pipeline end-to-end.

## Curated Useful-Theorem Target Pack (`structlean/USEFUL_TARGETS.md`)

For high-yield GPU proving runs aimed directly at commit-worthy Stabileo solver certificates (`CERT-01`…`CERT-08`), decomposed structural mechanics (`BLAST-01`…`BLAST-04`, `HSR-01`…`HSR-02`, `DAM-01`…`DAM-02`), and unclosed building-code audit theorems (`CODE-01`…`CODE-04`), pass `--problems-file structlean/USEFUL_TARGETS.md`:

```bash
# List and compile-verify every target stub locally before spending GPU budget
python3 -m tools.autoresearch problems --problems-file structlean/USEFUL_TARGETS.md --check-stubs

# Run Goedel-Prover-V3-FP8 against the curated useful-theorem target pack
python3 -m tools.autoresearch run \
  --preset vast-goedel-v3-fp8 \
  --problems-file structlean/USEFUL_TARGETS.md \
  --problem ALL --loop-until-budget \
  --workers 4 --rounds 3 --samples 4 \
  --max-usd-per-run 15.00 --max-usd-per-day 15.00 --max-gpu-minutes-per-day 1800
```

## Other Presets (from `lean/`)

```bash
# Inspect available presets and open problems
python3 -m tools.autoresearch presets
python3 -m tools.autoresearch problems

# Run via OpenRouter (per-token billing, zero idle GPU; load OPENROUTER_API_KEY outside repo)
python3 -m tools.autoresearch on
python3 -m tools.autoresearch run \
  --preset openrouter-qwen-coder \
  --problem OP-07 \
  --max-usd-per-run 1.00 \
  --max-usd-per-day 5.00

# Run Goedel-Prover-V2-8B on a cheap 24 GB GPU (~$0.25-$0.45/hr)
python3 -m tools.autoresearch run --preset vast-goedel-v2-8b --problem OP-07

# Run LoopedQwen (https://github.com/jasontitus/loopedqwen) on Vast.ai
python3 -m tools.autoresearch run --preset vast-loopedqwen --problem OP-04

# Turn the loop OFF immediately (and destroy any active Vast GPU)
python3 -m tools.autoresearch off && python3 -m tools.autoresearch status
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
