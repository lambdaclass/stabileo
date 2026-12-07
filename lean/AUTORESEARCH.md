# Contribution guide for Autoresearch

This guide is for people and coding agents working on `lambdaclass/stabileo`. Pick one open
problem, make it machine-checked, and keep the change only if the checks below pass. Include the
proof, the reproduced worked example, or the smallest model that reproduces the issue.

## Setup

You need Lean (through `elan`), Python 3 with `z3-solver` and `mpmath` for the clause checks, and
about a minute to download the Mathlib cache. Run every command from the repository root; the
subshells keep your shell there.

```bash
git clone https://github.com/lambdaclass/stabileo
cd stabileo
(cd lean && lake exe cache get)
(cd lean && lake build && ./scripts/check-axioms.sh)   # must exit 0 before you change anything
```

## What to work on

| Area | Problems | Where the work goes |
|---|---|---|
| Building codes | Codes listed under Open problems → Codes on https://stabileo.com/en/autoresearch/#open-problems (NBR 6118, NCh 433, NTC 2023, NSR-10, CSA S16, IS 456, AIJ, ASCE 7-22) | `research/papers/codecheck/specs/<code>.py`, proofs in `lean/CodeContradictions/` |
| Mechanics | `lean/structlean/OPEN_PROBLEMS.md` (OP-01 … OP-12) | A new module inside the library the problem names, imported by that library's root file |
| Solver checks | Uncertified results (nonlinear shells, P–Δ, time history) and differential checks | `verify/Certify/`, `testing/differential/` |

The Lean statements in `OPEN_PROBLEMS.md` are drafts. Some prove less than the research question
asks. If a statement is wrong or too weak, say so in the pull request and propose a corrected
statement; do not weaken it to make a proof go through.

## Steps

1. **Pick** one problem. One problem per branch.
2. **Edit** the spec or the Lean file. For a mechanics problem, copy the statement from
   `OPEN_PROBLEMS.md` verbatim and replace only `sorry`.
3. **Check.** From the repository root:
   ```bash
   (cd lean && lake build && ./scripts/check-axioms.sh)
   ```
   For a building code, run the clause checks first:
   ```bash
   python3 -I research/papers/codecheck/run.py --no-lean <spec>
   ```
   Running `run.py` on a subset of specs rewrites `research/papers/findings/findings.json` and
   `REPORT.md` with that subset only. Use `--no-lean` for a quick targeted check, run the full
   suite (`python3 -I research/papers/codecheck/run.py`) before you commit, and restore the
   ledgers with `git checkout -- research/papers/findings/` if you only wanted the quick check.
   The exit code of `run.py` does not fail on a worked example that does not reproduce: read its
   output and confirm every example is marked `✔`.
   For `verify/`, run `(cd verify && lake build && ./scripts/check-axioms.sh)`.
4. **Keep** the change only if all of these hold:
   - every command exits with code `0`;
   - there is no `sorry`, `admit` or `native_decide`;
   - the axioms are a subset of `[propext, Classical.choice, Quot.sound]` (no custom `axiom`);
   - for a building code, every official worked example reproduces before any search runs.

   Otherwise revert only the files you changed, for example
   `git checkout -- lean/StructLean/MyProof.lean`, and try again. Do not run `git checkout -- .`:
   it also discards unrelated work in your checkout.
5. **Open a pull request** to `lambdaclass/stabileo`. The `Lean` workflow
   (`.github/workflows/lean.yml`) runs the same `lake build` and `check-axioms.sh` steps;
   `verify/` is checked by `.github/workflows/verify.yml`.

## Rules

- Building-code findings cite the clause and the page of the official text. A disagreement with
  a derived code is checked against the code it derives from before it is reported.
- Never edit `lakefile.toml` options, the toolchain, or `scripts/check-axioms.sh` to make a check
  pass.
- Log each attempt as one line: `problem  check(0/1)  sorry  axioms  kept/reverted  note`.

## Automated proving with Goedel-Prover-V3 on Vast.ai

To run [`PrincetonPLI/Goedel-Prover-V3-FP8`](https://github.com/princeton-pli/Goedel-Prover-V3) automatically against `OP-01`…`OP-12` with local Lean 4.34.1 verification and automatic `finally`-block GPU teardown (plus `off` cleanup retry), store your `VAST_API_KEY` strictly **outside** the repository (e.g. `chmod 600 ~/.config/stabileo/autoresearch.env`) and run:

```bash
# 1. Free $0 dry-run preview (isolated state dir, no API key required)
(cd lean && python3 -m tools.autoresearch --state-dir /tmp/stabileo-preview on && \
  python3 -m tools.autoresearch --state-dir /tmp/stabileo-preview run \
    --preset vast-goedel-v3-fp8 --problem OP-07,OP-09,OP-04 --dry-run && \
  python3 -m tools.autoresearch --state-dir /tmp/stabileo-preview off)

# 2. Automatic Vast.ai GPU launch -> vLLM 0.19.0 + Goedel-Prover-V3-FP8 -> Lean gate -> auto-teardown
source ~/.config/stabileo/autoresearch.env
(cd lean && python3 -m tools.autoresearch on && \
  python3 -m tools.autoresearch run \
    --preset vast-goedel-v3-fp8 --problem OP-07,OP-09,OP-04 \
    --rounds 2 --samples 2 \
    --max-usd-per-run 1.50 --max-usd-per-day 2.00 --max-gpu-minutes-per-day 30)
(cd lean && python3 -m tools.autoresearch off && python3 -m tools.autoresearch status)
```

Full preset list, spend ledger details, and live Vast.ai benchmark notes live in `lean/tools/autoresearch/README.md`.

## Data files

- `research/papers/findings/findings.json`: every clause check (248) with its status and witness
- `research/papers/building-codes/formal/certificates/axioms.json`: counterexamples from the
  69-code survey
- `lean/structlean/benchmark.json`, `lean/structlean/hard_benchmark.json`: the StructLean theorem
  catalog and the advanced proof benchmark
