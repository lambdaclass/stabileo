"""Can frozen equal-section models shortlist useful mixed-section layouts?"""

import argparse
import json
import sys
from math import comb
from pathlib import Path

import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "world"))
from evaluate import paired, springs
from influence import ROOT, world
from model import METHODS, SEEDS, Forecast, checkpoint, combine, load
from plan import peak
from search import TERMINAL, scenario


def blind(index, tall, models):
    row, _, weights = scenario(index, tall)
    scores = {"springs": springs(row, np.stack(weights))}
    for name, networks in models.items():
        basis = Forecast(networks, row).basis(TERMINAL)
        scores[name] = peak(combine(basis, weights)).max(1)
    if not all(np.isfinite(s).all() for s in scores.values()):
        raise ValueError("Nonfinite rank score")
    return scores


def evaluate(record, predictions, k):
    ids = record["ids"]
    base = record["solutions"][str(ids["original"])]
    mass = np.array(record["best_by_layout"])
    best = record["solutions"][str(ids["peak"])]["kg"]
    np.testing.assert_allclose(mass.min(), best, atol=1e-6)
    valid = mass <= best + 1e-6
    # A known starting layout is available for every method, at its original size.
    # Each of k shortlisted layouts is charged 625 size assignments, even if
    # one assignment repeats the reference.
    costs = {}
    for name, score in {
        **predictions,
        "uniform_physics": record["uniform_drift"],
    }.items():
        costs[name] = mass[np.argsort(score, kind="stable")[:k]].min()
    if k == 1:
        costs["resize_reference"] = mass[TERMINAL.index(tuple(base["edit"]))]
    expected_random = 1 - comb(int((~valid).sum()), k) / comb(len(mass), k)
    return {
        "random": expected_random,
        "can_save": best + 1e-6 < base["kg"],
        "exact": {n: int(v <= best + 1e-6) for n, v in costs.items()},
        "missed_pct": {
            n: float(100 * (v - best) / base["kg"]) for n, v in costs.items()
        },
    }


def summarize(rows):
    results = {
        "frames": len(rows),
        "random_expected_hits": sum(r["random"] for r in rows),
    }
    hits = {}
    for key in rows[0]["exact"]:
        hits[key] = np.array([r["exact"][key] for r in rows])
        results[key] = {
            "exact": int(hits[key].sum()),
            "missed_pct": np.mean([r["missed_pct"][key] for r in rows]),
        }
    results["jepa_minus_direct_pp"] = paired(hits["jepa"] - hits["direct"])
    return results


def run():
    models = {m: [load(m, s) for s in SEEDS] for m in METHODS}
    records = json.loads((ROOT / "frames.json").read_text())
    results = {
        "weights": [world.digest(checkpoint(m, s)) for m in METHODS for s in SEEDS]
    }
    pairs = [(r, blind(r["index"], r["tall"], models)) for r in records if "ids" in r]
    for k in (1, 3, 6):
        rows = [evaluate(r, scores, k) for r, scores in pairs]
        results[str(k)] = {
            "overall": summarize(rows),
            "possible": summarize([r for r in rows if r["can_save"]]),
        }
        print(k, results[str(k)]["possible"], flush=True)
    return results


if __name__ == "__main__":
    torch.set_num_threads(1)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--check", action="store_true")
    result = run()
    path = ROOT / "shortlist.json"
    if p.parse_args().check:
        if json.loads(path.read_text()) != result:
            raise ValueError("Shortlist replay mismatch")
    else:
        path.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
