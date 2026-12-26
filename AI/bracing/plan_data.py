"""Enumerate all partial and terminal layouts for offline learning and evaluation."""

import itertools
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from pairs_generate import batch_evaluate, prepare

STATES = [s for size in range(4) for s in itertools.combinations(range(6), size)]
FINAL = [s for s in STATES if len(s) == 3]
PARTIAL = [s for s in STATES if len(s) < 3]
TRAIN = range(320)
TEST = range(1000, 1120)


def read_rows():
    with Path("plans.jsonl").open() as f:
        for line in f:
            yield json.loads(line)


def braces(row, layout):
    return [edge for i in layout for edge in row["stacks"][i]]


def simulate(row, layouts):
    return batch_evaluate(row["model"], [braces(row, s) for s in layouts])


def dataset_row(index):
    row = prepare(index)
    row["responses"] = [row["base"], *simulate(row, STATES[1:])]
    return row


if __name__ == "__main__":
    path = Path("plans.tmp")
    with ThreadPoolExecutor(6) as pool, path.open("w") as f:
        for i, r in enumerate(pool.map(dataset_row, [*TRAIN, *TEST])):
            print(json.dumps(r, allow_nan=False, separators=(",", ":")), file=f)
            if i % 50 == 0:
                print(i, flush=True)
    path.replace("plans.jsonl")
