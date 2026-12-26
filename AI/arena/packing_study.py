"""Run the full two-edit data, training, held-out planning and replay sequence."""

import argparse
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor


def module(name, *args):
    subprocess.run([sys.executable, "-m", f"arena.packing_{name}", *args], check=True)


def train(job):
    mode, seed = job
    module("train", "--seed", str(seed), "--mode", mode)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    module("data", "--workers", str(args.workers))
    with ThreadPoolExecutor(args.workers) as pool:
        list(
            pool.map(
                train,
                [(m, k) for k in range(1, 4) for m in ("puct", "direct", "random")],
            )
        )
    module("evaluate")
    module("witness")
    module("witness", "--margin")
    subprocess.run(
        [sys.executable, "-m", "arena.certificate", "--workers", str(args.workers)],
        check=True,
    )
