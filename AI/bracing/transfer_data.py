"""Generate independent 3D frame families for the cross-action transfer study."""

import argparse
import gzip
import hashlib
import itertools
import json
import random
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from generate import SOLVER
from pairs_generate import batch_evaluate, prepare

ROOT = Path(__file__).resolve().parents[1] / "runs" / "transfer"
SMALL = ((1, 2), (2, 1), (2, 2))
LARGE = ((2, 3), (3, 2))
# Disjoint from each other and from the original bracing benchmarks.
SPLITS = {
    "pretrain": (100000, 6144),
    "train": (110000, 1024),
    "validation": (120000, 256),
    "same": (130000, 512),
    "large": (140000, 1024),
    "tall": (150000, 512),
    "extra": (160000, 3456),
    "repeat": (170000, 1024),
    "combined": (180000, 512),
}
# An alternative set of labels for the exact same training parents.
DATASETS = {**SPLITS, "four_train": SPLITS["pretrain"]}
FOUR_SMALL = list(itertools.combinations(range(6), 4))
TESTS = ("same", "large", "tall")
PAIRS = list(itertools.combinations(range(6), 2))
TRIPLES = list(itertools.combinations(range(6), 3))


def spec(group, offset):
    start, count = DATASETS[group]
    if offset < 0 or offset >= count:
        raise ValueError("Index outside the split")
    index = start + offset
    rng = random.Random(f"transfer-v1/{index}")
    plan = (
        (3, 3)
        if group == "combined"
        else rng.choice(LARGE if group in ("large", "repeat") else SMALL)
    )
    actions = PAIRS
    if group == "pretrain":
        actions = [(i,) for i in rng.sample(range(6), 4)] + rng.sample(TRIPLES, 4)
    elif group == "four_train":
        actions = rng.sample(FOUR_SMALL, 8)
    return index, plan, 4 if group in ("tall", "combined") else None, actions


def case(group, offset):
    index, plan, stories, actions = spec(group, offset)
    row = prepare(index, plan=plan, stories=stories)
    row["split"] = group
    row["actions"] = actions
    stacks = row["stacks"]
    row["results"] = batch_evaluate(
        row["model"],
        ([edge for j in action for edge in stacks[j]] for action in actions),
    )
    return row


def path(group):
    return ROOT / f"{group}.jsonl.gz"


def rows(group):
    count = 0
    with gzip.open(path(group), "rt") as f:
        for line in f:
            row = json.loads(line)
            index, plan, stories, actions = spec(group, count)
            if (
                row["id"] != index
                or row["split"] != group
                or tuple(row["layout"][:2]) != plan
                or row["layout"][2] not in ((stories,) if stories else (2, 3))
                or list(map(tuple, row["actions"])) != actions
                or len(row["results"]) != len(actions)
            ):
                raise ValueError(f"Unexpected {group} row {count}")
            count += 1
            yield row
    if count != DATASETS[group][1]:
        raise ValueError(f"Incomplete {group} dataset")


def digest(file):
    with file.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def generate(group, workers):
    ROOT.mkdir(exist_ok=True, parents=True)
    dest = path(group)
    n = DATASETS[group][1]
    started = time.monotonic()
    warnings = Counter()
    solves = 0
    tmp = dest.with_suffix(".tmp")
    with (
        ThreadPoolExecutor(workers) as pool,
        tmp.open("wb") as file,
        gzip.GzipFile(
            filename="", fileobj=file, mode="wb", mtime=0, compresslevel=2
        ) as archive,
    ):
        # Bound queued jobs and completed responses even on Python before 3.14.
        for i in range(0, n, 128):
            for r in pool.map(lambda k: case(group, k), range(i, min(n, i + 128))):
                for response in [r["base"], *r["results"]]:
                    warnings.update(response["warnings"])
                    solves += 1
                archive.write(
                    (
                        json.dumps(r, separators=(",", ":"), allow_nan=False) + "\n"
                    ).encode()
                )
            print(
                group,
                min(i + 128, n),
                "frames",
                solves,
                "solves",
                round(time.monotonic() - started, 1),
                "s",
                flush=True,
            )
    tmp.replace(dest)
    info = {
        "group": group,
        "frames": n,
        "solves": solves,
        "warnings": dict(warnings),
        "solver_sha256": digest(SOLVER),
        "data_sha256": digest(dest),
    }
    dest.with_suffix(".json").write_text(json.dumps(info, indent=2) + "\n")
    print(info, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("groups", nargs="+", choices=tuple(DATASETS))
    parser.add_argument("--workers", type=int, choices=range(1, 13), default=2)
    args = parser.parse_args()
    for group in args.groups:
        generate(group, args.workers)
