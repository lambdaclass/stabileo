"""Plan zoned edits for one spatial roof within twelve full checks."""

import argparse
import json
from pathlib import Path

import numpy as np
from edit_plan import BUDGET, catalogue, outlook, refine
from edit_report import load_switch
from edit_state import Reduced
from edit_study import ROOT, SEEDS, restore
from edit_switch import Watch, decide, pick
from edit_world import Learned, context
from portfolio_live import check_brief
from tubes import OPEN_CHECKS, TUBES


def planner(name, nets, b, web):
    if name != "refined":
        return Reduced
    return Learned(nets, context(b, web[: len(web) // 2]))


def outside(b):
    """Fields beyond the roofs used for training and policy tuning."""
    soft = b.get("grip", 1.0) < 1
    ranges = {
        "span": (24, 32),
        "depth": (3, 5),
        "lift": (0, 1.25),
        "gravity": (5, 11),
        "uplift": (7, 14),
        "width": (4, 7.5),
        "wind": (0.001, 0.005) if soft else (0.04, 0.18),
        "grip": (0.002, 0.02) if soft else (1, 1),
    }
    return [k for k, (low, high) in ranges.items() if not low <= b.get(k, 1.0) <= high]


PLANNERS = ("physics", "reduced", "refined")


def plan(b, name="physics", root=ROOT):
    """Tuned switch time, then edits until the cap. Physics uses no network."""
    check_brief({k: v for k, v in b.items() if k != "grip"})
    if not b["width"] or not 0 < b.get("grip", 1.0) <= 1:
        raise ValueError("Expected a spatial brief and grip between zero and one")
    if name not in PLANNERS:
        raise ValueError("Unknown planner")
    nets = (
        [restore(root / f"refined-{s}.npz", "refined") for s in SEEDS]
        if name == "refined"
        else None
    )
    field = "refined" if name == "refined" else "reduced"
    policy = json.loads((root / "policy.json").read_text())[field]
    checks = policy["checks"] if name == "physics" else policy["learned"]["steady"]
    path, estimate = catalogue(b, checks)
    rows = [
        {
            "web": web,
            "sizes": list(g.sizes),
            "kg": s.kg,
            "passed": s.passed,
            "peak": s.peak.tolist(),
            field: {"outlook": outlook(roof, s, planner(name, nets, b, g.web))},
        }
        for web, g, roof, s in path
    ]
    view = {"brief": b, "estimate": estimate.tolist(), "path": rows}
    if name == "physics":
        n = len(rows)
        i = pick(view, field, policy["rule"], n)
    else:
        watch = Watch(load_switch(root / "switch.npz")[field]["value"], view, field)
        n, i = decide(watch, {}, checks, np.inf)
    _, g, roof, s = path[i]
    edits = refine(roof, s, BUDGET - n, planner(name, nets, b, g.web))
    trace = [
        {
            "web": g.web,
            "zone_tubes": list(r.sizes),
            "kg": r.kg,
            "passed": r.passed,
            "peak": r.peak.tolist(),
        }
        for g, r in [(p[1], p[3]) for p in path] + [(g, e) for e, _ in edits]
    ]
    best = min(
        (k for k, r in enumerate(trace) if r["passed"]),
        key=lambda k: trace[k]["kg"],
        default=None,
    )
    return {
        "brief": b,
        "planner": name,
        "catalogue_checks": n,
        "edited": i,
        "trace": trace,
        "pick": best,
        "tubes_mm": None if best is None else TUBES[trace[best]["zone_tubes"]].tolist(),
        "extrapolated_fields": outside(b),
        "eligible_for_design": False,
        "unevaluated": OPEN_CHECKS
        + ["nonlinear_stability", "joint_detailing", "section_transitions"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("brief", type=Path)
    parser.add_argument("--planner", choices=PLANNERS, default="physics")
    args = parser.parse_args()
    result = plan(json.loads(args.brief.read_text()), args.planner)
    print(json.dumps(result, allow_nan=False, indent=2))
