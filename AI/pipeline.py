"""Run the offline Stabileo bracing benchmarks from any working directory."""

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
RUNS = HERE / "runs"


def solver():
    if os.environ.get("SOLVER"):
        return Path(os.environ["SOLVER"]).resolve(strict=True)
    # Ask Cargo for the artifact path so custom target directories also work.
    build = subprocess.run(
        [
            "cargo",
            "build",
            "--locked",
            "--release",
            "-p",
            "dedaliano-engine",
            "--example",
            "solve_json",
            "--message-format=json-render-diagnostics",
        ],
        cwd=HERE.parent,
        check=True,
        stdout=subprocess.PIPE,
        text=True,
    )
    for line in build.stdout.splitlines():
        item = json.loads(line)
        if item.get("executable") and item["target"]["name"] == "solve_json":
            return Path(item["executable"])
    raise RuntimeError("Cargo did not report a solve_json executable")


def run(folder, script, *args, stdout=None):
    print(f"\n[{folder.name}] {script}", flush=True)
    command = "node" if script.endswith(".js") else sys.executable
    subprocess.run(
        [command, HERE / script, *args], cwd=folder, check=True, stdout=stdout
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "experiment",
        nargs="?",
        default="all",
        choices=[
            "all",
            "sweep",
            "single",
            "pairs",
            "shortlist",
            "verify",
            "demo",
            "planner",
            "plan",
            "benchmark",
            "hybrid",
            "review",
            "corners",
            "debugger",
            "diagnose",
            "search",
        ],
        help="Run all, one benchmark, or replay saved runs.",
    )
    parser.add_argument(
        "--strategy",
        choices=["selected", "hybrid", "corners", "corners-diverse"],
        help="Choose a policy for search.",
    )
    parser.add_argument("--model", type=Path, help="3D frame JSON for diagnose")
    parser.add_argument(
        "--opening",
        action="append",
        nargs=3,
        metavar=("SIDE", "STORY", "BAY"),
        default=[],
        help="Exclude a known opening during diagnosis. Repeat for multiple openings.",
    )
    args = parser.parse_args()
    task = args.experiment
    debugger = RUNS / "debugger"
    if (args.model or args.opening) and task != "diagnose":
        parser.error("--model and --opening apply to diagnose only.")
    if task == "diagnose" and not (debugger / "jepa.pt").exists():
        parser.error("Run debugger first to pretrain the model.")
    hybrid = RUNS / "hybrid"
    corners = RUNS / "corners"
    corner_search = task == "search" and args.strategy in ("corners", "corners-diverse")
    if args.strategy and task != "search":
        parser.error("--strategy applies to search only.")
    if corner_search and not (corners / "selection.json").exists():
        parser.error("Run corners first to train the corner models.")
    if (
        task == "search"
        and not corner_search
        and not (hybrid / "selection.json").exists()
    ):
        parser.error("Run hybrid first to select a strategy.")
    if not __debug__:
        parser.error("Run without Python optimization so benchmark checks are active.")
    planner = RUNS / "planner"
    if task == "plan" and not (planner / "jepa0.pt").exists():
        parser.error("Run the planner benchmark first to train the policy.")
    if task == "shortlist" and not (RUNS / "pairs" / "jepa0.pt").exists():
        parser.error("Run the pairs benchmark first to train the ranker.")
    single, pairs = RUNS / "single", RUNS / "pairs"
    has_pairs = (pairs / "ranking.json").exists()
    has_single = (single / "metrics.json").exists()
    has_planner = (planner / "paths.json").exists()
    has_hybrid = (hybrid / "metrics.json").exists()
    has_corners = (corners / "metrics.json").exists()
    has_debugger = (debugger / "examples.json").exists()
    if task in ("verify", "demo") and not (
        has_corners
        or has_debugger
        or has_pairs
        or has_planner
        or has_hybrid
        or (task == "verify" and has_single)
    ):
        parser.error("Run a benchmark first to generate local outputs.")
    if task not in ("verify", "demo", "diagnose"):
        os.environ["SOLVER"] = str(solver())
    RUNS.mkdir(exist_ok=True)
    if task == "review":
        hybrid.mkdir(exist_ok=True)
        run(hybrid, "bracing/story_review.py")
    if task in ("all", "sweep"):
        tmp = RUNS / "variants.tmp"
        with tmp.open("w") as output:
            run(RUNS, "bracing/frame_sweep.py", stdout=output)
        tmp.replace(RUNS / "variants.csv")
    if task in ("all", "single"):
        single.mkdir(exist_ok=True)
        run(single, "bracing/generate.py")
        run(single, "bracing/train.py")
    if task in ("all", "single") or (task == "verify" and has_single):
        run(single, "bracing/verify.py")
    if task in ("all", "pairs"):
        pairs.mkdir(exist_ok=True)
        run(pairs, "bracing/pairs_generate.py")
        run(pairs, "bracing/pairs_train.py")
    if task in ("all", "pairs") or (task == "verify" and has_pairs):
        check = ["--check"] if task == "verify" else []
        run(pairs, "bracing/pairs_eval.py", *check)
    if task in ("all", "pairs", "shortlist"):
        run(pairs, "bracing/shortlist.py")
    if task in ("all", "pairs") or (task in ("verify", "demo") and has_pairs):
        run(pairs, "demo/pairs_demo.py")
        run(pairs, "demo/pairs_check.js")
        print((pairs / "demo.html").as_uri())
    if task == "benchmark":
        run(RUNS, "bracing/bench_batch.py")
    needs_planner = task == "hybrid" and not all(
        (planner / file).exists()
        for file in ("plans.jsonl", "jepa0.pt", "jepa1.pt", "jepa2.pt")
    )
    if task in ("planner", "all") or needs_planner:
        planner.mkdir(exist_ok=True)
        run(planner, "bracing/plan_data.py")
        run(planner, "bracing/plan_train.py")
    if task in ("planner", "all"):
        run(planner, "bracing/plan_eval.py")
    if task in ("planner", "plan", "all"):
        run(planner, "bracing/planner.py")
    if task == "verify" and (planner / "metrics.json").exists():
        run(planner, "bracing/plan_eval.py", "--check")
    if (
        task in ("all", "planner", "verify", "demo")
        and (planner / "paths.json").exists()
    ):
        run(planner, "demo/pairs_demo.py", "--planner")
        run(planner, "demo/pairs_check.js")
        print((planner / "demo.html").as_uri())
    if task in ("hybrid", "all"):
        hybrid.mkdir(exist_ok=True)
        run(hybrid, "bracing/hybrid_data.py")
        run(hybrid, "bracing/layout_train.py")
    if task in ("hybrid", "all") or (
        task == "verify" and (hybrid / "metrics.json").exists()
    ):
        for phase in ("select", "test"):
            run(
                hybrid,
                "bracing/hybrid_eval.py",
                phase,
                *(["--check"] if task == "verify" else []),
            )
    if task in ("hybrid", "all", "search") and not corner_search:
        run(hybrid, "bracing/hybrid.py", args.strategy or "selected")
        if task != "search":
            run(hybrid, "bracing/test_hybrid.py")
    if (
        task in ("hybrid", "all", "demo", "verify")
        and (hybrid / "metrics.json").exists()
    ):
        run(hybrid, "bracing/hybrid_demo.py")
        run(hybrid, "demo/hybrid_check.js")
        print((hybrid / "demo.html").as_uri())
    if task in ("corners", "all"):
        if task == "corners" and not has_hybrid:
            run(RUNS, "pipeline.py", "hybrid")
        corners.mkdir(exist_ok=True)
        run(corners, "bracing/corner_model.py")
        run(corners, "bracing/corner_eval.py", "select")
        run(corners, "bracing/corner_data.py")
        run(corners, "bracing/corner_eval.py", "test")
        run(corners, "bracing/test_corners.py")
    if task == "verify" and has_corners:
        for phase in ("select", "test"):
            run(corners, "bracing/corner_eval.py", phase, "--check")
    if task in ("corners", "all") or corner_search:
        extra = ["--diverse"] if args.strategy == "corners-diverse" else []
        run(corners, "bracing/corner_search.py", *extra)
    if task in ("corners", "all") or (task in ("verify", "demo") and has_corners):
        run(corners, "bracing/hybrid_demo.py", "--corners")
        run(corners, "demo/hybrid_check.js")
        print((corners / "demo.html").as_uri())
    train_debugger = task in ("all", "debugger")
    if train_debugger:
        debugger.mkdir(exist_ok=True)
        run(debugger, "bracing/debug_model.py")
    if train_debugger or (task == "verify" and has_debugger):
        check = ["--check"] if task == "verify" else []
        for phase in ("calibrate", "test", "stress"):
            run(debugger, "bracing/debug_eval.py", phase, *check)
        if train_debugger:
            run(debugger, "bracing/debug_review.py", "build")
        run(debugger, "bracing/test_debugger.py")
    if train_debugger or task == "diagnose":
        source = ["--model", args.model.resolve(strict=True)] if args.model else []
        for item in args.opening:
            source.extend(["--opening", *item])
        run(debugger, "bracing/debug_review.py", "review", *source)
    if train_debugger or (task in ("demo", "verify") and has_debugger):
        run(debugger, "bracing/debug_review.py", "demo")
        run(debugger, "demo/debug_check.js")
        print((debugger / "demo.html").as_uri())
    print(f"Results in {RUNS}")


if __name__ == "__main__":
    main()
