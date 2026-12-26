"""Add every interior X bay, reverse uplift, and retest the original winners."""

from concurrent.futures import ProcessPoolExecutor
from itertools import product

from challenge import SUPPORTS, save
from duel import DESIGNS, TESTS, status, weights
from duel_data import CASES, LAYOUTS, OUT, briefs, evaluate, read, scenario
from graph_cases import solve


def extra_cases(layout):
    last = len(LAYOUTS[layout]) - 2
    for right_flip, bay, diagonal, bearing, sign in product(
        (False, True), range(last + 1), (1, 2), SUPPORTS, (-1, 1)
    ):
        if not right_flip and (
            (bay == 0 and (diagonal, bearing, sign) in CASES)
            or (bay == last and (diagonal + 2, bearing, sign) in CASES)
        ):
            continue
        yield right_flip, bay, diagonal, bearing, sign


def extra_job(job):
    brief, i, scenario_id = job
    flip, bay, diagonal, bearing, sign = scenario_id
    spec = scenario(brief, i, 2 if flip else 1)
    spec["selected"] = (bay,)
    row = solve((spec, (diagonal, bearing, sign)))
    return {
        "challenge": scenario_id,
        "factor": row["factor"],
        "refined": row["refined"],
        "warnings": row["warnings"],
    }


def extend(brief, initial, run):
    """Reuse the original table. Every lower mass still needs an explicit counterexample."""
    kg = weights(brief)
    checked = []
    original = None
    chosen = None
    unknown = []
    for i in sorted(DESIGNS, key=lambda j: (kg[j], j)):
        verdicts = [status(initial[i, k]) for k in TESTS]
        if "rejected" in verdicts:
            continue
        if original is None and "unresolved" not in verdicts:
            original = i
        records = list(run([(brief, i, a) for a in extra_cases(i)]))
        if [tuple(r["challenge"]) for r in records] != list(extra_cases(i)):
            raise ValueError("Missing extended challenge")
        checked.append({"layout": i, "extra": records})
        verdicts.extend(status((r["factor"], r["refined"])) for r in records)
        if "rejected" in verdicts:
            continue
        if "unresolved" in verdicts:
            unknown.append(i)
            continue
        chosen = i
        break
    return {
        "eligible_for_design": False,
        "original": original,
        "chosen": chosen,
        "added_kg": round(float(kg[chosen] - kg[original]), 3)
        if chosen is not None and original is not None
        else None,
        "unresolved": unknown,
        "checked": checked,
    }


def example_job(job):
    b, i, k = job
    if isinstance(k, int):
        return evaluate((b, i, k))
    return extra_job(job)


def example(pool):
    b = next(briefs("new"))
    out = []
    for i in (5, 6):
        jobs = [(b, i, k) for k in [*TESTS, *extra_cases(i)]]
        rows = list(pool.map(example_job, jobs))
        worst = min(rows, key=lambda r: min(r["factor"], r["refined"]))
        item = {
            "brief": b,
            "layout": i,
            "stations": LAYOUTS[i],
            "mass_kg": float(weights(b)[i]),
            "initial_min": min(
                min(r["factor"], r["refined"]) for r in rows[: len(TESTS)]
            ),
            "worst": worst,
            "cases": len(rows),
            "eligible_for_design": False,
        }
        print(item, flush=True)
        out.append(dict(item, rows=rows))
    save(OUT / "example.json", out)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--example", action="store_true")
    args = parser.parse_args()
    with ProcessPoolExecutor(max_workers=args.workers) as pool:
        if args.example:
            example(pool)
        for cohort in () if args.example else ("new", "shift"):
            for j, (b, values) in enumerate(read(cohort)):
                result = extend(b, values, lambda jobs: pool.map(extra_job, jobs))
                save(OUT / cohort / f"expanded-{j:02}.json", result)
                print(
                    cohort,
                    j,
                    result["original"],
                    result["chosen"],
                    result["added_kg"],
                    flush=True,
                )
