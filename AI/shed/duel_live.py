"""Replay either side of the comparison from fresh Rust calls without a result table."""

import argparse
from concurrent.futures import ProcessPoolExecutor
from time import perf_counter

from challenge import save
from duel import POLICIES, search
from duel_data import LAYOUTS, OUT, briefs, evaluate


def replay(job):
    cohort, j, policy = job
    b = list(briefs(cohort))[j]

    def query(i, k):
        row = evaluate((b, i, k))
        return row["factor"], row["refined"]

    start = perf_counter()
    designer = challenger = None
    if policy in ("challenger", "designer", "duel"):
        import torch
        from duel_train import features, load, scores

        torch.set_num_threads(1)
        designer, challenger = scores(load(), features(b))
    result = search(b, policy, query, designer, challenger)
    result.update(
        eligible_for_design=False,
        cohort=cohort,
        index=j,
        brief=b,
        policy=policy,
        stations=LAYOUTS[result["winner"]] if result["winner"] is not None else None,
        seconds=perf_counter() - start,
    )
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--policy", choices=POLICIES, default="end_first")
    parser.add_argument("--cohort", choices=("new", "shift"), default="new")
    parser.add_argument("--index", type=int, choices=range(12), default=3)
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--workers", type=int, default=3)
    args = parser.parse_args()
    if args.all:
        jobs = [(c, j, args.policy) for c in ("new", "shift") for j in range(12)]
        with ProcessPoolExecutor(max_workers=args.workers) as pool:
            results = list(pool.map(replay, jobs))
        save(OUT / f"live-{args.policy}.json", results)
        print(
            args.policy,
            len(results),
            "briefs",
            sum(r["checks"] for r in results),
            "checks",
        )
    else:
        result = replay((args.cohort, args.index, args.policy))
        save(OUT / f"live-{args.policy}-{args.cohort}-{args.index}.json", result)
        print({k: v for k, v in result.items() if k != "log"})
