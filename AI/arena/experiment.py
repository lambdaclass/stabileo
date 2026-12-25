"""Reproduce the training cells and evaluate their final checkpoints."""

import argparse
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

from .benchmark import MODES


def launch(job):
    mode, seed = job
    subprocess.run(
        [
            sys.executable,
            "-m",
            "arena.train",
            "--mode",
            mode,
            "--seed",
            str(seed),
            "--name",
            "main",
            "--rounds",
            "24",
            "--games",
            "128",
            "--updates",
            "64",
            "--simulations",
            "48",
        ],
        check=True,
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--workers", type=int, default=2)
    args = p.parse_args()
    with ThreadPoolExecutor(args.workers) as pool:
        list(pool.map(launch, [(m, i) for i in range(1, 4) for m in MODES]))
    subprocess.run(
        [sys.executable, "-m", "arena.benchmark", "--workers", str(args.workers)],
        check=True,
    )
    subprocess.run([sys.executable, "-m", "arena.report"], check=True)
