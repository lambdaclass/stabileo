"""Plan zoned edits for one spatial roof within twelve full checks."""

import argparse
import json
from pathlib import Path

import numpy as np
from edit_plan import BUDGET, catalogue, outlook, refine
from edit_report import load_switch
from edit_state import Reduced
from edit_study import ROOT, SEEDS, restore
from edit_switch import Watch, decide
from edit_world import Learned, context
from portfolio_live import check_brief
from tubes import OPEN_CHECKS, TUBES


def planner(name, nets, b, web):
    if name == "reduced":
        return Reduced
    return Learned(nets, context(b, web[: len(web) // 2]))


def plan(b, name="refined", root=ROOT):
    """Learned roof choice at the tuned switch time, then edits until the cap."""
    outside = check_brief({k: v for k, v in b.items() if k != "grip"})
    if not b["width"] or not 0 < b.get("grip", 1.0) <= 1:
        raise ValueError("Expected a spatial brief and grip between zero and one")
    if name not in ("reduced", "refined"):
        raise ValueError("Unknown planner")
    nets = (
        [restore(root / f"refined-{s}.npz", "refined") for s in SEEDS]
        if name == "refined"
        else None
    )
    policy = json.loads((root / "policy.json").read_text())[name]["learned"]
    path, estimate = catalogue(b, policy["steady"])
    rows = [
        {
            "web": web,
            "sizes": list(g.sizes),
            "kg": s.kg,
            "passed": s.passed,
            "peak": s.peak.tolist(),
            name: {"outlook": outlook(roof, s, planner(name, nets, b, g.web))},
        }
        for web, g, roof, s in path
    ]
    view = {"brief": b, "estimate": estimate.tolist(), "path": rows}
    watch = Watch(load_switch(root / "switch.npz")[name]["value"], view, name)
    n, i = decide(watch, {}, policy["steady"], np.inf)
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
        "extrapolated_fields": outside,
        "eligible_for_design": False,
        "unevaluated": OPEN_CHECKS
        + ["nonlinear_stability", "joint_detailing", "section_transitions"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("brief", type=Path)
    parser.add_argument("--planner", choices=("reduced", "refined"), default="reduced")
    args = parser.parse_args()
    result = plan(json.loads(args.brief.read_text()), args.planner)
    print(json.dumps(result, allow_nan=False, indent=2))
