"""Independent cohorts for policy selection and the final six-solve comparison."""

import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from plan_data import STATES, TEST, TRAIN, dataset_row

VALIDATION = range(2000, 2128)
HOLDOUT = range(3000, 3400)
COHORTS = {"validation": VALIDATION, "holdout": HOLDOUT}


def generate(cohorts=COHORTS):
    for name, ids in cohorts.items():
        tmp = Path(f"{name}.tmp")
        with ThreadPoolExecutor(6) as pool, tmp.open("w") as out:
            for r in pool.map(dataset_row, ids):
                print(json.dumps(r, allow_nan=False, separators=(",", ":")), file=out)
        tmp.replace(f"{name}.jsonl")
        print(name, len(ids) * len(STATES), "solves", flush=True)


def cases(name, *, ids=None, root=Path(".")):
    if ids is None:
        ids = COHORTS[name]
    assert set(ids).isdisjoint(TRAIN) and set(ids).isdisjoint(TEST)
    with (root / f"{name}.jsonl").open() as f:
        for i, line in zip(ids, f, strict=True):
            r = json.loads(line)
            assert r["id"] == i and max(r["layout"][:2]) == 3
            answers = dict(zip(STATES, r.pop("responses"), strict=True))
            assert r["base"] == answers[()]
            yield r, answers


if __name__ == "__main__":
    generate()
