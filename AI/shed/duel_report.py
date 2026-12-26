"""Measure checks to first acceptable proposal and checks to prove the mass minimum."""

import json
from statistics import median

import numpy as np
import torch
from challenge import save
from duel import DESIGNS, POLICIES, TESTS, search, weights
from duel_data import LAYOUTS, OUT, read
from duel_expand import extend
from duel_search import search_extended
from duel_train import features, load, scores


def exhaustive(b, values):
    kg = weights(b)
    clear = (values > 1).all(axis=(1, 2))
    rejected = (values <= 1).all(axis=2).any(axis=1)
    valid = np.flatnonzero(clear)
    cost = float(kg[valid].min()) if len(valid) else None
    lighter = kg < cost if cost is not None else np.ones_like(clear)
    complete = rejected[lighter].all()
    verdict = ("none" if cost is None else "minimum") if complete else "unresolved"
    return {
        "verdict": verdict,
        "kg": cost,
        "bound": int(lighter.sum()) + (len(TESTS) if cost is not None else 0),
        "intact_only": int(((values[:, :3] > 1).all(axis=(1, 2)) & rejected).sum()),
        "mesh_disagreements": int(
            ((values[:, :, 0] > 1) != (values[:, :, 1] > 1)).sum()
        ),
        "clear": int(clear.sum()),
    }


def compare(groups, teams):
    ref = []
    traces = {name: [] for name in POLICIES}
    for b, values in groups:
        expected = exhaustive(b, values)
        ref.append(expected)
        p, v = scores(teams, features(b))
        for policy in POLICIES:
            result = search(b, policy, lambda i, k, values=values: values[i, k], p, v)
            if (
                result["verdict"] != expected["verdict"]
                or result["kg"] != expected["kg"]
            ):
                raise ValueError("Search differs from exhaustive result")
            traces[policy].append(result)
    report = {
        "briefs": len(ref),
        "catalogue_checks": len(ref) * len(DESIGNS) * len(TESTS),
        "minimum_found": sum(r["verdict"] == "minimum" for r in ref),
        "intact_only": sum(r["intact_only"] for r in ref),
        "bound": sum(r["bound"] for r in ref),
        "mesh_disagreements": sum(r["mesh_disagreements"] for r in ref),
        "methods": {},
    }
    for name, results in traces.items():
        first = [r["first"]["checks"] for r in results if r["first"]]
        report["methods"][name] = {
            "first_total": sum(first),
            "first_median": median(first) if first else None,
            "first_lightest": sum(
                r["first"] is not None and r["first"]["kg"] == r["kg"] for r in results
            ),
            "proof_total": sum(r["checks"] for r in results),
            "proof_median": median(r["checks"] for r in results),
            "proof_max": max(r["checks"] for r in results),
            "at_bound": sum(
                r["checks"] == e["bound"] for r, e in zip(results, ref, strict=True)
            ),
        }
    return report, traces


def example(groups, traces):
    # First held-out brief where the lightest intact choice is countered by damage.
    for j, (b, values) in enumerate(groups):
        masses = weights(b)
        good = np.flatnonzero((values[:, :3] > 1).all(axis=(1, 2)))
        if not len(good):
            continue
        i = int(good[masses[good].argmin()])
        search_result = traces["duel"][j]
        if search_result["verdict"] != "minimum" or search_result["kg"] <= masses[i]:
            continue
        worst = int(values[i].max(axis=1).argmin())
        winner = search_result["winner"]
        return {
            "index": j,
            "brief": b,
            "intact_layout": i,
            "intact_stations": LAYOUTS[i],
            "intact_kg": float(masses[i]),
            "intact_min": float(values[i, :3].min()),
            "worst_case": worst,
            "worst_factor": float(values[i, worst].min()),
            "winner": winner,
            "stations": LAYOUTS[winner],
            "kg": search_result["kg"],
            "worst_after": float(values[winner].min()),
        }
    return None


def expanded(groups, cohort):
    checks = 0
    proof_checks = 0
    full_grid = 0
    changes = []
    for j, (b, values) in enumerate(groups):
        stored = json.loads((OUT / cohort / f"expanded-{j:02}.json").read_text())
        by_id = {t["layout"]: t["extra"] for t in stored["checked"]}
        verified = extend(b, values, lambda jobs, by_id=by_id: by_id[jobs[0][1]])
        if verified != stored or verified["unresolved"] or verified["chosen"] is None:
            raise ValueError("Incomplete expanded comparison")
        checks += sum(len(rows) for rows in by_id.values())
        a, c = verified["original"], verified["chosen"]
        more = {
            (i, tuple(r["challenge"])): r for i, rows in by_id.items() for r in rows
        }

        def query(job, values=values, more=more):
            _, i, k = job
            if isinstance(k, int):
                return {
                    "case": k,
                    "factor": values[i, k, 0],
                    "refined": values[i, k, 1],
                }
            return more[i, k]

        certificate = search_extended(b, query)
        if certificate["winner"] != c or certificate["verdict"] != "minimum":
            raise ValueError("Extended search disagrees with original evidence")
        proof_checks += certificate["checks"]
        full_grid += certificate["full_grid"]
        if a != c:

            def minimum(i, values=values, by_id=by_id):
                return round(
                    min(
                        float(values[i].min()),
                        min(min(r["factor"], r["refined"]) for r in by_id[i]),
                    ),
                    7,
                )

            changes.append(
                {
                    "index": j,
                    "before": a,
                    "after": c,
                    "added_kg": verified["added_kg"],
                    "before_minimum": minimum(a),
                    "after_minimum": minimum(c),
                }
            )
    return {
        "extra_checks": checks,
        "proof_checks": proof_checks,
        "full_grid": full_grid,
        "changes": changes,
    }


if __name__ == "__main__":
    torch.set_num_threads(1)
    teams = load()
    rounds = json.loads((OUT / "rounds.json").read_text())
    report = {
        "eligible_for_design": False,
        "rounds": len(rounds),
        "training_queries": sum(len(t["checks"]) for r in rounds for t in r),
        "training_rejections": sum(
            t["result"] == "rejected" for r in rounds for t in r
        ),
    }
    for cohort in ("new", "shift"):
        data = read(cohort)
        summary, traces = compare(data, teams)
        report[cohort] = summary
        report[cohort]["example"] = example(data, traces)
        report[cohort]["expanded"] = expanded(data, cohort)
        save(OUT / cohort / "traces.json", traces)
    save(OUT / "report.json", report)
    print(json.dumps(report, indent=2))
