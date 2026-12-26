"""Perturb imposed loads, preserving section choices, self-weight and each single loss."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor

import numpy as np

from .fleet_audit import chosen
from .fleet_data import ROOT
from .mechanics import OUT, save
from .openings import fixture

FACTORS = (1.0, 1.001, 1.01, 1.025, 1.05, 1.10)


def stress(job):
    kind, spec = job
    g = fixture(spec["support"], spec["seed"], kind)
    p = g.layout(spec["index"])
    sizes = np.asarray(spec["sizes"])
    original = p.external
    peaks = []
    for factor in FACTORS:
        p.external = original * factor
        s = p.evaluate(sizes)
        peaks.append(s.worst)
    check = json.loads((ROOT / "audit" / f"{g.seed}.json").read_text())
    if check["plan"] != spec:
        raise ValueError("Plan mismatch")
    np.testing.assert_allclose(peaks[0], check["peak"], atol=1e-9, rtol=0)
    return {"seed": g.seed, "peaks": peaks}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    with ProcessPoolExecutor(args.workers) as pool:
        rows = list(pool.map(stress, chosen()))
    save(ROOT / "margin.json", rows)
    peaks = np.array([r["peaks"] for r in rows])
    out = {
        "count": len(rows),
        "factors": FACTORS,
        "passed": (peaks <= 1).sum(0).tolist(),
        "near_99pct": int((peaks[:, 0] >= 0.99).sum()),
        "worst_seed": rows[peaks[:, 0].argmax()]["seed"],
        "max_ratio": peaks.max(0).tolist(),
    }
    save(OUT / "fleet-margin.json", out)
    print(out)
