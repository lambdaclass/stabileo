"""CLI for turning the Stabileo Autoresearch prover loop ON/OFF, tracking spend, and running jobs."""

from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
import sys

from .config import PRESETS, BudgetPolicy, RunConfig
from .ledger import StateLockError, StateStore
from .providers import ProviderError, VastGPUManager
from .runner import run_problems_loop
from .verifier import parse_open_problems, resolve_problems_path, verify_problem_stub
from .worker import WorkerError, run_worker_loop


def default_lean_root() -> Path:
    return Path(__file__).resolve().parents[2]


def cmd_on(store: StateStore, args: argparse.Namespace) -> int:
    state = store.set_enabled(True, reason=args.reason or "manual_on")
    print(f"Autoresearch loop: ON (updated_at={state['updated_at']}, reason={state['reason']})")
    return 0


def cmd_off(store: StateStore, args: argparse.Namespace) -> int:
    state = store.set_enabled(False, reason=args.reason or "manual_off")
    print(f"Autoresearch loop: OFF (updated_at={state['updated_at']}, reason={state['reason']})")
    inst_id = state.get("active_vast_instance_id")
    if inst_id is not None:
        vast_key = os.environ.get("VAST_API_KEY", "").strip()
        if vast_key:
            try:
                VastGPUManager(vast_key, store).destroy_instance(int(inst_id))
                print(f"Destroyed active Vast.ai GPU instance {inst_id}")
            except ProviderError as exc:
                print(
                    f"ERROR: failed to destroy Vast.ai instance {inst_id} (still recorded active): {exc}",
                    file=sys.stderr,
                )
                return 1
        else:
            print(
                f"ERROR: Vast.ai instance {inst_id} is still recorded active; "
                "set VAST_API_KEY and re-run `off` to destroy it.",
                file=sys.stderr,
            )
            return 1
    return 0


def cmd_status(store: StateStore, args: argparse.Namespace) -> int:
    stats = store.summary()
    if args.json:
        print(json.dumps(stats, indent=2, sort_keys=True))
        return 0
    mode = "ON" if stats["enabled"] else "OFF"
    print(f"Autoresearch loop : {mode} ({stats['state_reason']})")
    print(f"Active Vast GPU   : {stats['active_vast_instance_id'] or 'none'}")
    print(f"Spend today ({stats['day']}): ${stats['usd_today']:.4f}  (GPU: {stats['gpu_minutes_today']:.1f} min)")
    print(f"Spend all-time    : ${stats['usd_total']:.4f}  (GPU: {stats['gpu_minutes_total']:.1f} min)")
    print(
        f"Tokens all-time   : {stats['prompt_tokens_total']:,} in / "
        f"{stats['completion_tokens_total']:,} out"
    )
    print(f"Attempts / proved : {stats['attempts_total']} / {len(stats['proved_problems'])}")
    if stats["proved_problems"]:
        print(f"Proved problems   : {', '.join(stats['proved_problems'])}")
    if stats["usd_by_provider"]:
        by_p = ", ".join(f"{k}=${v:.4f}" for k, v in stats["usd_by_provider"].items())
        print(f"By provider       : {by_p}")
    return 0


def cmd_presets(_store: StateStore, _args: argparse.Namespace) -> int:
    for p in PRESETS.values():
        cost = (
            f"<= ${p.vast_max_dph_usd:.2f}/hr (VRAM >= {p.vast_min_vram_mb // 1000} GB)"
            if p.provider == "vast"
            else f"${p.input_usd_per_mtok:.2f}/${p.output_usd_per_mtok:.2f} per 1M tok ({p.max_tool_turns} tool turns)"
            if p.provider == "anthropic"
            else f"${p.input_usd_per_mtok:.2f}/${p.output_usd_per_mtok:.2f} per 1M tok"
            if p.provider == "openrouter"
            else "local endpoint ($0)"
        )
        print(f"  {p.name:22s} [{p.provider:13s}] {p.model:38s} {cost}")
        print(f"      {p.description}")
    return 0


def cmd_problems(lean_root: Path, args: argparse.Namespace) -> int:
    problems_path = resolve_problems_path(lean_root, getattr(args, "problems_file", None))
    if not problems_path.is_file():
        print(f"Problems file not found: {problems_path}", file=sys.stderr)
        return 2
    problems = parse_open_problems(problems_path)
    if not problems:
        print(f"No Lean targets parsed from: {problems_path}", file=sys.stderr)
        return 2
    check_stubs = bool(getattr(args, "check_stubs", False))
    timeout_s = int(getattr(args, "lean_timeout", 120))
    if timeout_s < 1:
        print("Invalid --lean-timeout: must be >= 1", file=sys.stderr)
        return 2
    failed = 0
    for prob in problems:
        if check_stubs:
            res = verify_problem_stub(lean_root, prob, timeout_s=timeout_s)
            tag = "OK" if res.ok else f"FAIL ({res.status})"
            print(f"  {prob.problem_id:8s} [{tag:18s}] {prob.theorem_name} — {prob.title}", flush=True)
            if not res.ok:
                failed += 1
                print(f"    {res.diagnostics}", file=sys.stderr, flush=True)
        else:
            print(f"  {prob.problem_id:8s} [{prob.difficulty:22s}] {prob.theorem_name} — {prob.title}")
    return 1 if failed else 0


def cmd_run(lean_root: Path, store: StateStore, args: argparse.Namespace) -> int:
    preset = PRESETS[args.preset]
    for flag, val in (
        ("--max-usd-per-run", args.max_usd_per_run),
        ("--max-usd-per-day", args.max_usd_per_day),
        ("--max-gpu-minutes-per-day", args.max_gpu_minutes_per_day),
        ("--max-gpu-minutes-per-run", args.max_gpu_minutes_per_run),
    ):
        if not math.isfinite(val) or val < 0.0:
            print(f"Invalid {flag}: must be a finite non-negative number", file=sys.stderr)
            return 2
    if args.max_dph is not None and (not math.isfinite(args.max_dph) or args.max_dph <= 0.0):
        print("Invalid --max-dph: must be a finite positive number", file=sys.stderr)
        return 2
    if args.min_vram_gb is not None and args.min_vram_gb <= 0:
        print("Invalid --min-vram-gb: must be a positive integer", file=sys.stderr)
        return 2
    for flag, val in (
        ("--rounds", args.rounds),
        ("--samples", args.samples),
        ("--workers", args.workers),
        ("--max-attempts", args.max_attempts),
        ("--lean-timeout", args.lean_timeout),
    ):
        if val < 1:
            print(f"Invalid {flag}: must be >= 1", file=sys.stderr)
            return 2

    problems_path = resolve_problems_path(lean_root, getattr(args, "problems_file", None))
    if not problems_path.is_file():
        print(f"Problems file not found: {problems_path}", file=sys.stderr)
        return 2
    problems = parse_open_problems(problems_path)
    by_id = {p.problem_id.upper(): p for p in problems}
    raw_problem = args.problem.strip().upper()
    if raw_problem == "ALL":
        target_ids = [p.problem_id for p in problems]
    else:
        raw_parts = raw_problem.split(",")
        if not raw_problem or any(not tok.strip() for tok in raw_parts):
            print("Invalid --problem list: use OP-07, CERT-01,BLAST-03, or ALL (no empty items)", file=sys.stderr)
            return 2
        target_ids = list(dict.fromkeys(tok.strip() for tok in raw_parts))
    missing = [pid for pid in target_ids if pid not in by_id]
    if missing:
        print(f"Unknown problem id(s): {', '.join(missing)}", file=sys.stderr)
        return 2

    cfg = RunConfig(
        preset=preset,
        budget=BudgetPolicy(
            max_usd_per_run=args.max_usd_per_run,
            max_usd_per_day=args.max_usd_per_day,
            max_gpu_minutes_per_day=args.max_gpu_minutes_per_day,
            max_gpu_minutes_per_run=args.max_gpu_minutes_per_run,
            max_attempts_per_problem=args.max_attempts,
        ),
        model_override=args.model or "",
        base_url_override=args.base_url or "",
        rounds=args.rounds,
        samples_per_round=args.samples,
        workers=args.workers,
        loop_until_budget=args.loop_until_budget,
        output_dir=args.output_dir.resolve() if args.output_dir else None,
        lean_timeout_s=args.lean_timeout,
        vast_max_dph_override=args.max_dph,
        vast_min_vram_override_mb=(args.min_vram_gb * 1000 if args.min_vram_gb else None),
        forward_hf_token=args.forward_hf_token,
        dry_run=args.dry_run,
    )

    target_problems = [by_id[pid] for pid in target_ids]
    try:
        outcomes = run_problems_loop(lean_root=lean_root, store=store, problems=target_problems, cfg=cfg)
    except (ProviderError, StateLockError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    for outcome in outcomes:
        print(
            f"[{outcome.problem_id}] run={outcome.run_id} proved={outcome.proved} "
            f"attempts={outcome.attempts} reason={outcome.stop_reason}"
        )
        if outcome.output_file:
            print(f"  verified proof written to: {outcome.output_file}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="autoresearch",
        description="Stabileo Autoresearch prover loop (Anthropic Sonnet/Opus tool loop, OpenRouter, and legacy Vast.ai).",
    )
    parser.add_argument("--lean-root", type=Path, default=default_lean_root(), help="Path to lean/ workspace")
    parser.add_argument("--state-dir", type=Path, default=None, help="Override .autoresearch state directory")
    sub = parser.add_subparsers(dest="command", required=True)

    p_on = sub.add_parser("on", help="Turn the Autoresearch loop ON")
    p_on.add_argument("--reason", default="", help="Optional note recorded in state.json")

    p_off = sub.add_parser("off", help="Turn the Autoresearch loop OFF and tear down any active Vast.ai GPU")
    p_off.add_argument("--reason", default="", help="Optional note recorded in state.json")

    p_status = sub.add_parser("status", help="Show ON/OFF state, spend, GPU minutes, and solved problems")
    p_status.add_argument("--json", action="store_true", help="Emit machine-readable JSON")

    sub.add_parser("presets", help="List built-in Anthropic, OpenRouter, and legacy Vast.ai presets")
    p_problems = sub.add_parser(
        "problems",
        help="List Lean 4 targets parsed from structlean/OPEN_PROBLEMS.md (or --problems-file)",
    )
    p_problems.add_argument(
        "--problems-file",
        type=Path,
        default=None,
        help="Target Markdown file (default: structlean/OPEN_PROBLEMS.md; e.g. structlean/USEFUL_TARGETS.md)",
    )
    p_problems.add_argument(
        "--check-stubs",
        action="store_true",
        help="Compile-check every parsed target stub with `lake env lean` (allowing `sorry`)",
    )
    p_problems.add_argument("--lean-timeout", type=int, default=120, help="Per-stub timeout when using --check-stubs")

    p_run = sub.add_parser("run", help="Run compiler-in-the-loop Lean 4 proving with hard budget caps")
    p_run.add_argument("--preset", choices=sorted(PRESETS), default="anthropic-sonnet-5-5")
    p_run.add_argument(
        "--problems-file",
        type=Path,
        default=None,
        help="Target Markdown file (default: structlean/OPEN_PROBLEMS.md; e.g. structlean/USEFUL_TARGETS.md)",
    )
    p_run.add_argument(
        "--problem",
        default="OP-07",
        help="Target ID (e.g. OP-07, CERT-01, comma list like CERT-01,BLAST-03, or ALL)",
    )
    p_run.add_argument("--model", default="", help="Override model ID")
    p_run.add_argument("--base-url", default="", help="Override OpenAI-compatible base URL")
    p_run.add_argument("--max-dph", type=float, default=None, help="Override max Vast.ai $/hr ceiling")
    p_run.add_argument("--min-vram-gb", type=int, default=None, help="Override minimum Vast.ai GPU VRAM in GB")
    p_run.add_argument("--rounds", type=int, default=3, help="Compiler-feedback repair rounds")
    p_run.add_argument("--samples", type=int, default=2, help="Proof candidates per round")
    p_run.add_argument(
        "--workers",
        type=int,
        default=1,
        help="Concurrent proof workers per round (e.g. 4 for vLLM batching)",
    )
    p_run.add_argument("--max-usd-per-run", type=float, default=2.00)
    p_run.add_argument("--max-usd-per-day", type=float, default=5.00)
    p_run.add_argument("--max-gpu-minutes-per-day", type=float, default=120.0)
    p_run.add_argument(
        "--max-gpu-minutes-per-run",
        type=float,
        default=0.0,
        help="Optional cross-midnight per-run GPU minute cap (0=disabled)",
    )
    p_run.add_argument("--max-attempts", type=int, default=16)
    p_run.add_argument("--lean-timeout", type=int, default=120)
    p_run.add_argument(
        "--output-dir",
        type=Path,
        default=None,
        help="Directory to write verified Lean proofs (default lean/AutoresearchOut)",
    )
    p_run.add_argument(
        "--loop-until-budget",
        action="store_true",
        help="Keep cycling unproved problems on the same warm GPU until solved or budget reached",
    )
    p_run.add_argument(
        "--forward-hf-token",
        action="store_true",
        help="Explicitly opt in to forwarding HF_TOKEN to third-party Vast.ai GPU containers",
    )
    p_run.add_argument("--dry-run", action="store_true", help="Validate state, budget, and preset without spending")

    p_worker = sub.add_parser(
        "worker",
        help="Poll the Stabileo backend for Admin-queued runs (reads AUTORESEARCH_WORKER_TOKEN from env)",
    )
    p_worker.add_argument("--api-url", default="https://api.stabileo.com", help="Stabileo backend base URL")
    p_worker.add_argument("--worker-id", default="", help="Optional worker label shown in Admin")
    p_worker.add_argument(
        "--providers",
        default="",
        help="Optional comma-separated provider filter (e.g. openrouter or vast,openai_compat)",
    )
    p_worker.add_argument("--gpu-label", default="", help="Optional GPU description shown in Admin worker fleet")
    p_worker.add_argument("--max-workers", type=int, default=1, help="Parallel attempt slots advertised to Admin")
    p_worker.add_argument("--poll-interval", type=float, default=10.0, help="Seconds between queue polls")
    p_worker.add_argument("--once", action="store_true", help="Claim at most one run and exit")
    return parser


def cmd_worker(lean_root: Path, store: StateStore, args: argparse.Namespace) -> int:
    token = os.environ.get("AUTORESEARCH_WORKER_TOKEN", "").strip()
    if not token:
        print("ERROR: set AUTORESEARCH_WORKER_TOKEN (minted in Admin -> Autoresearch).", file=sys.stderr)
        return 1
    providers = [p.strip() for p in args.providers.split(",") if p.strip()] if args.providers else None
    try:
        return run_worker_loop(
            lean_root=lean_root,
            store=store,
            api_url=args.api_url,
            token=token,
            worker_id=args.worker_id,
            poll_interval_s=args.poll_interval,
            once=args.once,
            providers=providers,
            gpu=args.gpu_label,
            max_workers=max(1, min(16, args.max_workers)),
        )
    except WorkerError as exc:
        print(f"worker error: {exc}", file=sys.stderr)
        return 1


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    lean_root: Path = args.lean_root.resolve()
    state_dir = args.state_dir.resolve() if args.state_dir else (lean_root / ".autoresearch")
    store = StateStore(state_dir)

    if args.command == "on":
        return cmd_on(store, args)
    if args.command == "off":
        return cmd_off(store, args)
    if args.command == "status":
        return cmd_status(store, args)
    if args.command == "presets":
        return cmd_presets(store, args)
    if args.command == "problems":
        return cmd_problems(lean_root, args)
    if args.command == "run":
        return cmd_run(lean_root, store, args)
    if args.command == "worker":
        return cmd_worker(lean_root, store, args)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
