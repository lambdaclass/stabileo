"""Score frozen planning and switch policies on sealed roofs."""

import argparse
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import torch
from edit_plan import BUDGET
from edit_state import Roof
from edit_study import (
    ROOT,
    SEEDS,
    accuracy,
    genomes,
    predict,
    problem,
    read,
    restore,
)
from edit_switch import (
    LONGEST,
    Net,
    Watch,
    best_known,
    decide,
    edited,
    finish,
    fixed,
    gains,
    pick,
    source,
    train,
    tune,
)
from edit_world import KINDS
from open_truss import Genome, rust_audit, solve
from tubes import AREA

PLANNERS = ("frozen", "reduced", "refined")
DRAWS = 10000


def tune_all(roofs):
    """Every choice below comes from the tuning cohort."""
    policy = {}
    for name in PLANNERS:
        # Frozen paths cover the first half of the tuning cohort.
        (rule, n), scores = tune([r for r in roofs if name in r["path"][0]], name)
        policy[name] = {
            "rule": rule,
            "checks": n,
            "scores": {f"{r}@{k}": v for (r, k), v in scores.items()},
        }
    learned = {}
    for name in ("reduced", "refined"):
        model = train(roofs, name)
        learned[name] = model
        policy[name]["learned"] = {
            "cap": model["cap"],
            "margin": None if np.isinf(model["margin"]) else model["margin"],
            "steady": model["steady"],
            "scores": {f"{c}@{m}": v for (c, m), v in model["scores"].items()},
        }
    return policy, learned


def save_switch(learned, path):
    arrays = {}
    for name, model in learned.items():
        groups = {"value": model["value"]}
        groups.update({f"stop{n}": nets for n, nets in model["stop"].items()})
        for group, nets in groups.items():
            for i, net in enumerate(nets):
                for k, v in net.state_dict().items():
                    arrays[f"{name}|{group}|{i}|{k}"] = v.numpy()
    np.savez_compressed(path, **arrays)


def load_switch(path):
    states = {}
    with np.load(path, allow_pickle=False) as f:
        for key in f.files:
            name, group, i, k = key.split("|")
            nets = states.setdefault(name, {}).setdefault(group, {})
            nets.setdefault(int(i), {})[k] = torch.from_numpy(f[key])
    out = {}
    for name, groups in states.items():
        built = {}
        for group, nets in groups.items():
            built[group] = []
            for i in sorted(nets):
                net = Net(len(nets[i]["center"]))
                net.load_state_dict(nets[i])
                built[group].append(net.eval())
        value = built.pop("value")
        out[name] = {"value": value, "stop": {int(g[4:]): n for g, n in built.items()}}
    return out


def choices(roof, policy, switches):
    """Planner, switch time and edited catalogue roof for every arm."""
    out = {}
    for name in PLANNERS:
        p = policy[name]
        n = min(p["checks"], len(roof["path"]))
        out[name] = (name, n, pick(roof, name, p["rule"], n))
    for name in ("reduced", "refined"):
        p = policy[name]["learned"]
        watch = Watch(switches[name]["value"], roof, name)
        out[f"{name}_choice"] = (name, *decide(watch, {}, p["steady"], np.inf))
        margin = np.inf if p["margin"] is None else p["margin"]
        out[f"{name}_timing"] = (
            name,
            *decide(watch, gains(watch, switches[name]["stop"]), p["cap"], margin),
        )
        out[f"{name}_free"] = (
            name,
            *decide(watch, gains(watch, switches[name]["stop"]), LONGEST, 0.0),
        )
    return out


def interval(values, level):
    values = np.asarray(values, float)
    ids = np.random.default_rng(909).integers(len(values), size=(DRAWS, len(values)))
    tail = (1 - level) / 2
    return np.quantile(values[ids].mean(1), [tail, 1 - tail]).tolist()


def lighter(a, b):
    """Percent by which a is lighter than b. Zero if either has no passing roof."""
    both = np.isfinite(a) & np.isfinite(b)
    return np.where(both, 100 * (1 - np.where(both, a, 1) / np.where(both, b, 1)), 0.0)


def compare_arms(a, b, level=0.95):
    d = lighter(a, b)
    return {
        "mean_pct": float(d.mean()),
        "interval": interval(d, level),
        "lighter": int((d > 1e-7).sum()),
        "tied": int((abs(d) <= 1e-7).sum()),
        "heavier": int((d < -1e-7).sum()),
        "only_a_passes": int((np.isfinite(a) & ~np.isfinite(b)).sum()),
        "only_b_passes": int((~np.isfinite(a) & np.isfinite(b)).sum()),
    }


def masses(roofs, policy, switches):
    out = {}
    for roof in roofs:
        for arm, (name, n, i) in choices(roof, policy, switches).items():
            out.setdefault(arm, []).append(finish(roof, name, n, i))
        out.setdefault("catalogue", []).append(
            min((k for k in roof["catalogue"] if k is not None), default=np.inf)
        )
        out.setdefault("known", []).append(best_known(roof, PLANNERS))
        out.setdefault("reduced_hindsight", []).append(
            min(
                finish(roof, "reduced", n, i)
                for n in range(1, len(roof["path"]) + 1)
                for i in range(n)
            )
        )
    return {k: np.array(v) for k, v in out.items()}


def plan_report(roofs, policy, switches):
    kg = masses(roofs, policy, switches)
    soft = np.array([r["index"] % 2 == 1 for r in roofs])
    out = {}
    for regime, mask in (("all", soft | True), ("stable", ~soft), ("buckling", soft)):
        ok = mask & np.isfinite(kg["known"])
        item = {"roofs": int(mask.sum()), "feasible": int(ok.sum()), "arms": {}}
        for arm, v in kg.items():
            found = ok & np.isfinite(v)
            item["arms"][arm] = {
                "passes": int(np.isfinite(v[mask]).sum()),
                "gap_pct": float(100 * (v[found] / kg["known"][found] - 1).mean()),
                "vs_reduced": compare_arms(v[mask], kg["reduced"][mask]),
            }
        out[regime] = item
    out["system"] = compare_arms(kg["refined_choice"], kg["reduced"], 0.975)
    return out


def matched(roofs, name, checks):
    """Mean advantage over reduced from equal starts where both find a pass."""
    means = []
    for r in roofs:
        pairs = [
            (edited(p, name, checks), edited(p, "reduced", checks)) for p in r["path"]
        ]
        gains = [100 * (1 - a / b) for a, b in pairs if max(a, b) < np.inf]
        if gains:
            means.append(np.mean(gains))
    return means


def hindsight(roofs, policy, reference):
    """Separate the value of choosing the roof from choosing the switch time."""
    p = policy["reduced"]
    best = {"roof": [], "time": [], "both": []}
    for r in roofs:
        last = len(r["path"])
        n = min(p["checks"], last)
        times = range(1, last + 1)
        best["roof"].append(min(finish(r, "reduced", n, i) for i in range(n)))
        best["time"].append(min(fixed(r, "reduced", p["rule"], m) for m in times))
        best["both"].append(
            min(finish(r, "reduced", m, i) for m in times for i in range(m))
        )
    return {k: float(lighter(np.array(v), reference).mean()) for k, v in best.items()}


def explain(roofs, policy, switches):
    """Exploratory. Where forecast quality does and does not reach the design."""
    kg = masses(roofs, policy, switches)
    system = lighter(kg["refined_choice"], kg["reduced"])
    worst = np.argsort(system, kind="stable")[:3]
    out = {
        "worst_roofs": [[int(i), float(system[i])] for i in worst],
        "system_without_three_each_side": float(np.sort(system)[3:-3].mean()),
        "hindsight": hindsight(roofs, policy, kg["reduced"]),
        "saved_vs_catalogue": compare_arms(kg["reduced"], kg["catalogue"]),
        "matched_start": {},
        "matched_two_edits": {},
        "checked_forecasts": {},
    }
    for name in ("frozen", "refined"):
        for checks in (2, 4, 7, 11):
            means = matched(roofs, name, checks)
            out["matched_start"][f"{name}@{checks}"] = {
                "roofs": len(means),
                "mean_pct": float(np.mean(means)),
                "interval": interval(means, 0.95),
            }
    for regime, odd in (("stable", 0), ("buckling", 1)):
        means = matched([r for r in roofs if r["index"] % 2 == odd], "refined", 2)
        out["matched_two_edits"][regime] = {
            "roofs": len(means),
            "mean_pct": float(np.mean(means)),
            "interval": interval(means, 0.95),
        }
    for name in PLANNERS:
        said = []
        for r in roofs:
            _, n, i = choices(r, policy, switches)[name]
            trace = r["path"][i][name]["trace"][: BUDGET - n]
            said += [t["passed"] for t in trace if t["forecast"] <= 1]
        out["checked_forecasts"][name] = {
            "forecast_passes": len(said),
            "failed": len(said) - sum(said),
        }
    saved = {"truss": 0.0, "transverse": 0.0}
    for r in roofs:
        design = finalist(r, policy, switches, "reduced")
        if design is None or design[2] is None:
            continue
        web, base, sizes, _ = design
        b = source(r)
        roof = Roof(b, Genome.base(list(genomes(b))[web], base))
        change = (AREA[roof.base] - AREA[np.array(sizes)]) * roof.metres * 7850e-6
        saved["truss"] += float(change[:8].sum())
        saved["transverse"] += float(change[8:].sum())
    out["edit_kg_saved"] = saved
    return out


def decision_errors(guess, data):
    """Wrong pass or fail calls per buckling-regime roof."""
    y = data["y"].max(1) <= 0
    p = guess.max(1) <= 0
    soft = data["roof"] % 2 == 1
    roofs = np.unique(data["roof"][soft])
    return np.array([(p != y)[data["roof"] == r].mean() for r in roofs])


def forecast_report(data, nets):
    guess = {"frozen": data["base"], "reduced": data["reduced"]}
    guess.update({kind: predict(group, data) for kind, group in nets.items()})
    out = {k: accuracy(v, data) for k, v in guess.items()}
    a = decision_errors(guess["refined"], data)
    b = decision_errors(guess["reduced"], data)
    out["decision"] = {
        "refined_pct": float(100 * a.mean()),
        "reduced_pct": float(100 * b.mean()),
        "difference_points": float(100 * (a - b).mean()),
        "interval": interval(100 * (a - b), 0.975),
        "roofs": len(a),
    }
    return out


def finalist(roof, policy, switches, arm="refined_choice"):
    name, n, i = choices(roof, policy, switches)[arm]
    kg = finish(roof, name, n, i)
    if not np.isfinite(kg):
        return None
    for row in roof["path"][:n]:
        if row["passed"] and row["kg"] == kg:
            return row["web"], row["sizes"], None, kg
    row = roof["path"][i]
    for r in row[name]["trace"][: BUDGET - n]:
        if r["passed"] and r["kg"] == kg:
            return row["web"], row["sizes"], r["sizes"], kg
    raise ValueError("Missing finalist")


def audit(job):
    cohort, index, design, exe = job
    b = problem(cohort, index)
    web, base, sizes, kg = design
    roof = Roof(b, Genome.base(list(genomes(b))[web], base))
    model = roof.model(roof.base if sizes is None else sizes)
    if not np.isclose(model[-1], kg) or not solve(model, grip=roof.grip)["passed"]:
        raise ValueError("Finalist does not match its passing record")
    return rust_audit(model, exe, roof.grip)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=("tune", "score"))
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--paths", type=Path)
    parser.add_argument("--data", type=Path)
    parser.add_argument("--models", type=Path)
    parser.add_argument("--rust", type=Path)
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    if args.stage == "tune":
        policy, learned = tune_all(read(args.paths / "paths-value.json.gz"))
        args.root.mkdir(parents=True, exist_ok=True)
        text = json.dumps(policy, indent=2, allow_nan=False)
        (args.root / "policy.json").write_text(text + "\n")
        save_switch(learned, args.root / "switch.npz")
        return
    policy = json.loads((args.root / "policy.json").read_text())
    switches = load_switch(args.root / "switch.npz")
    paths = args.paths or args.root
    models = args.models or args.root
    out = {}
    for cohort in ("test", "shift"):
        roofs = read(paths / f"paths-{cohort}.json.gz")
        out[cohort] = plan_report(roofs, policy, switches)
        out[cohort]["explain"] = explain(roofs, policy, switches)
        if args.data:
            data = dict(np.load(args.data / f"{cohort}.npz"))
            nets = {
                kind: [restore(models / f"{kind}-{s}.npz", kind) for s in SEEDS]
                for kind in KINDS
                if (models / f"{kind}-{SEEDS[0]}.npz").exists()
            }
            out[cohort]["forecast"] = forecast_report(data, nets)
        if args.rust:
            jobs = [
                (cohort, r["index"], design, args.rust.resolve())
                for r in roofs
                if (design := finalist(r, policy, switches))
            ]
            with ProcessPoolExecutor(args.workers) as workers:
                rows = list(workers.map(audit, jobs))
            out[cohort]["rust"] = {
                "count": len(rows),
                "max_error": max(r["max_inverse_error"] for r in rows),
                "warnings": sorted({w for r in rows for w in r["warnings"]}),
            }
    (args.root / "summary.json").write_text(
        json.dumps(out, indent=2, allow_nan=False) + "\n"
    )
    print(json.dumps({c: out[c]["system"] for c in out}))


if __name__ == "__main__":
    main()
