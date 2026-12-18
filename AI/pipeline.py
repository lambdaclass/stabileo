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
        ],
        help="Run all, one benchmark, or replay saved runs.",
    )
    task = parser.parse_args().experiment
    if not __debug__:
        parser.error("Run without Python optimization so benchmark checks are active.")
    planner = RUNS / "planner"
    if task == "plan" and not (planner / "jepa0.pt").exists():
        parser.error("Run the planner benchmark first to train the policy.")
    if task == "shortlist" and not (RUNS / "pairs" / "jepa0.pt").exists():
        parser.error("Run the pairs benchmark first to train the ranker.")
    if task in ("verify", "demo") and not (RUNS / "pairs" / "ranking.json").exists():
        parser.error("Run the pairs benchmark first to generate local outputs.")
    if task == "verify" and not (RUNS / "single" / "metrics.json").exists():
        parser.error("Run the single benchmark first to generate local outputs.")
    if task not in ("verify", "demo"):
        os.environ["SOLVER"] = str(solver())
    single, pairs = RUNS / "single", RUNS / "pairs"
    RUNS.mkdir(exist_ok=True)
    if task in ("all", "sweep"):
        tmp = RUNS / "variants.tmp"
        with tmp.open("w") as output:
            run(RUNS, "bracing/frame_sweep.py", stdout=output)
        tmp.replace(RUNS / "variants.csv")
    if task in ("all", "single"):
        single.mkdir(exist_ok=True)
        run(single, "bracing/generate.py")
        run(single, "bracing/train.py")
    if task in ("all", "single", "verify"):
        run(single, "bracing/verify.py")
    if task in ("all", "pairs"):
        pairs.mkdir(exist_ok=True)
        run(pairs, "bracing/pairs_generate.py")
        run(pairs, "bracing/pairs_train.py")
    if task in ("all", "pairs", "verify"):
        check = ["--check"] if task == "verify" else []
        run(pairs, "bracing/pairs_eval.py", *check)
    if task in ("all", "pairs", "shortlist"):
        run(pairs, "bracing/shortlist.py")
    if task in ("all", "pairs", "verify", "demo"):
        run(pairs, "demo/pairs_demo.py")
        run(pairs, "demo/pairs_check.js")
        print((pairs / "demo.html").as_uri())
    if task == "benchmark":
        run(RUNS, "bracing/bench_batch.py")
    if task in ("planner", "all"):
        planner.mkdir(exist_ok=True)
        run(planner, "bracing/plan_data.py")
        run(planner, "bracing/plan_train.py")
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
    print(f"Results in {RUNS}")


if __name__ == "__main__":
    main()
