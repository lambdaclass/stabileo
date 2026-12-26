"""Which column gains the most compression after moving one full-height X brace?"""

import argparse
import json
import random
from collections import Counter

import numpy as np
import torch
from data import COUNT, ROOT, SOLVER, building, case_weights, digest, solver_input
from evaluate import spring_field
from generate import check_response, invoke
from model import METHODS, SEEDS, Forecast, combine, load
from plan import label, selection

GROUPS = {"familiar": (360000, 192), "tall": (370000, 96)}


def vertical(model, n, xy):
    """Solve vertical equilibrium in the axial members for prescribed horizontal motion.

    Inputs are absolute nodal translations in metres with fixed bases listed first.
    The reduced system omits vertical shear carried by the floor beams.
    """
    nodes = model["nodes"]
    xyz = np.array(
        [[nodes[i][k] for k in ("x", "y", "z")] for i in range(1, len(nodes) + 1)]
    )
    members = [e for e in model["elements"].values() if e["sectionId"] in (1, 4, 3)]
    i, j = np.array([[e["nodeI"] - 1, e["nodeJ"] - 1] for e in members]).T
    d = xyz[j] - xyz[i]
    length = np.linalg.norm(d, axis=1)
    unit = d / length[:, None]
    ea = np.array(
        [
            model["materials"][e["materialId"]]["e"]
            * 1000
            * model["sections"][e["sectionId"]]["a"]
            for e in members
        ]
    )
    incidence = np.zeros((len(members), len(nodes)))
    incidence[np.arange(len(i)), i] = -unit[:, 2]
    incidence[np.arange(len(j)), j] = unit[:, 2]
    force = np.zeros(len(nodes))
    for applied in model["loads"]:
        point = applied["data"]
        force[point["nodeId"] - 1] += point["fz"]
    # Member tension = (EA/L) * (horizontal extension + B @ vertical movement).
    extension = ((xy[j] - xy[i]) * unit[:, :2]).sum(1)
    stiffness = ea / length
    free = incidence[:, n:]
    uz = np.linalg.solve(
        free.T @ (stiffness[:, None] * free),
        force[n:] - free.T @ (stiffness * extension),
    )
    tension = stiffness * (extension + free @ uz)
    residual = incidence.T @ tension - force
    if (
        not np.isfinite(residual).all()
        or np.max(abs(residual[n:])) > 1e-7
        or abs(residual[:n].sum() + force.sum()) > 1e-7
    ):
        raise ValueError("Unbalanced vertical force")
    compression = {
        e["id"]: -v for e, v in zip(members, tension) if e["sectionId"] in (1, 4)
    }
    return compression, residual[:n]


def reference(model, n):
    raw = invoke("--3d", model)
    displacement, warnings = check_response(model, raw)
    compression = {
        e["elementId"]: -e["nStart"]
        for e in raw["elementForces"]
        if model["elements"][e["elementId"]]["sectionId"] in (1, 4)
    }
    support = {r["nodeId"]: r["fz"] for r in raw["reactions"]}
    return (
        (compression, np.array([support[i + 1] for i in range(n)])),
        np.array(displacement)[:, :2],
        Counter(d["phase"] for d in warnings),
    )


def estimate(row, edits, w, models):
    nx, ny, nz = row["layout"]
    n = (nx + 1) * (ny + 1)
    layouts = [solver_input(row, e, w) for e in edits]
    # The spring ranker drops factors common to all layouts. Restore SI length
    # using the total lateral demand at and above each story and E in kN/m².
    shear = np.cumsum(np.arange(nz, 0, -1))[::-1] * 20 / (nz * n)
    modulus = row["model"]["materials"][1]["e"] * 1000
    field = spring_field(row, w[None], edits)[:, 0]
    steps = {"springs": field[:, :, None, :] * (shear / modulus)[None, None, :, None]}
    for method, ensemble in models.items():
        steps[method] = combine(Forecast(ensemble, row).basis(edits), w)[:, 0, :n, :nz]
    estimates = {}
    for key, v in steps.items():
        absolute = np.pad(v.cumsum(2), ((0, 0), (0, 0), (1, 0), (0, 0)))
        xy = absolute.transpose(0, 2, 1, 3).reshape(len(edits), -1, 2)
        estimates[key] = [vertical(m, n, u) for m, u in zip(layouts, xy)]
    return layouts, estimates


def changes(pair, ids):
    (before, r0), (after, r1) = pair
    return np.array([after[k] - before[k] for k in ids]), r1 - r0


def compare(row, edits, w, models):
    if (
        len(edits) != 2
        or any(len(e) != 4 for e in edits)
        or len(set(edits[0]) & set(edits[1])) != 3
    ):
        raise ValueError("Move one stack between two four-stack layouts")
    layouts, estimates = estimate(row, edits, w, models)
    n = len(row["model"]["supports"])
    warnings = Counter()
    truth = []
    estimates["rust_xy_diagnostic"] = []
    for model in layouts:
        result, xy, alerts = reference(model, n)
        truth.append(result)
        estimates["rust_xy_diagnostic"].append(vertical(model, n, xy))
        warnings.update(alerts)
    ids = sorted(truth[0][0])
    delta, reactions = changes(truth, ids)
    best = int(delta.argmax())

    def location(i):
        element = row["model"]["elements"][ids[i]]
        node = element["nodeI"]
        return {
            "element": ids[i],
            "base_node": 1 + (node - 1) % n,
            "story": 1 + (node - 1) // n,
        }

    report = {
        "frame": row["id"],
        "grid": row["layout"],
        "edits": list(map(label, edits)),
        "weights": w.tolist(),
        "warnings": dict(warnings),
        "rust": {**location(best), "gain_kN": delta[best]},
        "methods": {},
    }
    for method, pair in estimates.items():
        pred, support = changes(pair, ids)
        order = np.argsort(-pred, kind="stable")
        error = abs(delta - pred)
        worst = int(error.argmax())
        report["methods"][method] = {
            "largest_error": {
                **location(worst),
                "predicted_kN": pred[worst],
                "rust_kN": delta[worst],
            },
            "picks": [
                {**location(i), "predicted_kN": pred[i], "rust_kN": delta[i]}
                for i in order[:3]
            ],
            "rank": int(np.where(order == best)[0][0]) + 1,
            "column_mae_kN": error.mean(),
            "max_error_kN": error.max(),
            "reaction_mae_kN": abs(support - reactions).mean(),
            "miss_kN": delta[best] - delta[order[0]],
        }
    return report


def scenario(index, group):
    rng = random.Random(f"redistribute/{index}")
    row = building(index, (3, 3), 4) if group == "tall" else building(index)
    a, b, c, d, e = rng.sample(range(COUNT), 5)
    edits = [tuple(sorted((a, b, c, i))) for i in (d, e)]
    w = case_weights(
        rng.uniform(0, 360),
        rng.uniform(15, 35),
        rng.uniform(-1.5, 1.5),
        rng.uniform(-1.5, 1.5),
    )
    return row, edits, w


def summarize(rows):
    warnings = Counter()
    for r in rows:
        warnings.update(r["warnings"])
    metrics = {}
    for method in rows[0]["methods"]:
        results = [r["methods"][method] for r in rows]
        metrics[method] = {
            "top1": sum(v["rank"] == 1 for v in results),
            "top3": sum(v["rank"] <= 3 for v in results),
            "worst_column_error_kN": max(v["max_error_kN"] for v in results),
            "worst_miss_kN": max(v["miss_kN"] for v in results),
            **{
                k: np.mean([v[k] for v in results])
                for k in ("column_mae_kN", "reaction_mae_kN", "miss_kN")
            },
        }
    return {
        "frames": len(rows),
        "warnings": dict(warnings),
        "median_gain_kN": np.median([r["rust"]["gain_kN"] for r in rows]),
        "methods": metrics,
    }


def benchmark(models, check):
    metrics = {"solver": digest(SOLVER)}
    for group, (start, size) in GROUPS.items():
        rows = [
            compare(*scenario(i, group), models) for i in range(start, start + size)
        ]
        metrics[group] = summarize(rows)
        save(ROOT / f"forces-{group}.json", rows, check)
    save(ROOT / "forces-metrics.json", metrics, check)
    print(json.dumps(metrics, indent=2))


def save(path, data, check):
    if check:
        if json.loads(path.read_text()) != data:
            raise ValueError(f"Force replay differs in {path}")
    else:
        path.write_text(json.dumps(data, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    torch.set_num_threads(1)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--frame", type=int, default=350001)
    p.add_argument("--before", type=selection, default="ABCD")
    p.add_argument("--after", type=selection, default="ABCE")
    p.add_argument("--angle", type=float, default=30)
    p.add_argument("--wind", type=float, default=25)
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--benchmark", action="store_true")
    mode.add_argument("--check", action="store_true")
    mode.add_argument(
        "--replay",
        type=int,
        help="Replay a benchmark frame including its load and edits",
    )
    args = p.parse_args()
    models = {key: [load(key, s) for s in SEEDS] for key in METHODS}
    if args.benchmark or args.check:
        benchmark(models, args.check)
    elif args.replay is not None:
        group = next(
            (k for k, (start, n) in GROUPS.items() if start <= args.replay < start + n),
            None,
        )
        if group is None:
            p.error("Unknown benchmark frame")
        print(
            json.dumps(
                compare(*scenario(args.replay, group), models),
                indent=2,
                allow_nan=False,
            )
        )
    else:
        report = compare(
            building(args.frame),
            [args.before, args.after],
            case_weights(args.angle, args.wind),
            models,
        )
        print(json.dumps(report, indent=2, allow_nan=False))
