"""Exploratory replay after closing branches dominated by a verified design."""

import argparse
import gzip
import json

import numpy as np
import torch
from design_experiment import PolicyValue, forecasts, inputs
from design_score import REF, SEEDS
from design_tree import search


def replay():
    data = json.loads(gzip.decompress((REF / "search.json.gz").read_bytes()))
    rows = [inputs(b) for b in data["briefs"]]
    x = torch.tensor(np.stack([r[3] for r in rows]), dtype=torch.float32)
    methods = {"feedback": (None, None), "uniform": (None, None), "mass": (None, None)}
    for seed in SEEDS:
        model = PolicyValue()
        with np.load(REF / f"planner-{seed}.npz", allow_pickle=False) as params:
            model.load_state_dict({k: torch.from_numpy(v) for k, v in params.items()})
        prior, value = forecasts(model.eval(), x)
        for name in ("tree", "policy", "portfolio"):
            methods[f"{name}-{seed}"] = (prior, value)
    result = {}
    for split, start in (("0000", 0), ("1111", 64)):
        result[split] = {}
        for name, (prior, value) in methods.items():
            counts = {
                "minimum": 0,
                "pass": 0,
                "checks": 0,
                "proven": 0,
                "dominated_before": 0,
            }
            for i in range(start, start + 64):
                _, mass, beam, _, _ = rows[i]
                risk = np.asarray(data["risk"][i])
                np.testing.assert_allclose(mass, data["mass"][i])
                args = (
                    mass,
                    beam,
                    risk.__getitem__,
                    12,
                    name.split("-")[0],
                    None if prior is None else prior[i],
                    None if value is None else value[i],
                )
                original = search(*args)[0]
                if original != data["traces"][name][i]:
                    raise ValueError(f"Original path mismatch {name} {i}")
                bound = np.inf
                for k in original:
                    counts["dominated_before"] += int(mass[k] >= bound)
                    if risk[k] <= 1:
                        bound = min(bound, mass[k])
                path = search(*args, prune=True)[0]
                best = np.inf
                for k in path:
                    if mass[k] >= best:
                        raise ValueError("Dominated query")
                    if risk[k] <= 1:
                        best = mass[k]
                counts["checks"] += len(path)
                if np.isfinite(best):
                    counts["pass"] += 1
                    counts["minimum"] += int(
                        np.isclose(best, mass[risk <= 1].min(), rtol=1e-9, atol=0)
                    )
                    counts["proven"] += int(
                        all(int(k) in path for k in np.flatnonzero(mass < best))
                    )
            result[split][name] = counts
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--save", action="store_true")
    args = parser.parse_args()
    path = REF / "pruning.json"
    result = replay()
    if args.save:
        path.write_text(json.dumps(result, indent=2) + "\n")
    elif result != json.loads(path.read_text()):
        raise ValueError("Pruning counts changed")
    print(path)
