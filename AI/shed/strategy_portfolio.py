"""Budgeted solver policies and pre-query algorithm selection for planar and spatial roofs."""

from dataclasses import asdict
from functools import lru_cache

import numpy as np
import torch
from catalogue import HERE
from design_experiment import PolicyValue, forecasts, inputs
from design_tree import SIZES, search
from evolve import evolve, fitness
from learning_benchmark import Ranker, batch
from open_truss import Genome, assemble, solve

REF = HERE.parent / "reference/m7"
METHODS = ("physics", "tree", "jepa", "evolution")
BUDGET = 12


@lru_cache
def restore(name):
    if name == "tree":
        net = PolicyValue()
        path = REF.parent / "design-tree/planner-11.npz"
    else:
        net = Ranker(18)
        path = REF / "jepa-11.npz"
    with np.load(path, allow_pickle=False) as state:
        net.load_state_dict({k: torch.from_numpy(v) for k, v in state.items()})
    return net.eval()


def prepare(b):
    graphs = {}
    keys, mass, beam, x, options = inputs(b, graphs=graphs)
    designs = [Genome.base(web, SIZES[i]) for web, _, _, i in options]
    if b["width"]:
        # The same transverse frame accompanies all catalogue proposals.
        cross = assemble(b, designs[0])[-1] - 2 * mass[0]
        mass = 2 * mass + cross
    return keys, mass, beam, x, designs, graphs


@torch.no_grad()
def forecast_graph(keys, graphs):
    ordered = {k: graphs[k] for k in keys}
    _, x, adj, _, _ = batch([{"source": "planar", "id": "roof", "candidates": ordered}])
    return restore("jepa")(x, adj)[0].amax(1).exp().numpy()


def run_policy(b, prepared, method, seed):
    keys, mass, beam, x, designs, graphs = prepared
    fixed = {g.web for g in designs}
    trace = []

    def query(g):
        row = solve(assemble(b, g))
        row.update(design=g, novel=g.web not in fixed)
        trace.append(row)
        return row

    def inspect(i):
        row = query(designs[i])
        if not np.isclose(row["kg"], mass[i], rtol=1e-9, atol=0):
            raise ValueError("Inconsistent mass")
        return row["risk"] if row["passed"] else max(row["risk"], 1 + 1e-12)

    if method == "tree":
        p, v = forecasts(restore("tree"), torch.tensor(x, dtype=torch.float32))
        search(mass, beam, inspect, BUDGET, "tree", p, v, prune=True)
    elif method in ("physics", "jepa"):
        risk = forecast_graph(keys, graphs) if method == "jepa" else beam
        search(mass, risk, inspect, BUDGET, "feedback", prune=True)
    elif method in ("evolution", "frozen"):
        search(mass, beam, inspect, 3, "feedback")
        evolve(list(trace), query, BUDGET, seed, selection=method == "evolution")
    else:
        raise ValueError(method)
    if len(trace) > BUDGET or len({r["design"].key() for r in trace}) != len(trace):
        raise ValueError("Invalid trace")
    best = min(range(len(trace)), key=lambda i: fitness(trace[i]))
    for row in trace:
        row["design"] = asdict(row["design"])
    return {"pick": best if trace[best]["passed"] else None, "trace": trace}


def features(b, prepared):
    _, mass, beam, _, _, _ = prepared
    return np.array(
        [
            b["panels"] / 10,
            b["span"] / 30,
            b["depth"] / 4,
            b["lift"],
            b["gravity"] / 10,
            b["uplift"] / 12,
            b["web_direction"] == "U",
            b["roller"] < b["panels"],
            b["load_pattern"] == "patch",
            b["width"] / 6,
            b["wind"],
            mass.min() / 5000,
            beam.min(),
            np.mean(beam < 1),
            np.median(beam),
        ]
    )


def selected(result):
    return None if result["pick"] is None else result["trace"][result["pick"]]


def quality(results):
    # A failed strategy earns zero. Normalize using only the four competing arms.
    masses = np.array(
        [r["kg"] if (r := selected(results[m])) else np.inf for m in METHODS]
    )
    return (
        masses.min() / masses if np.isfinite(masses).any() else np.zeros(len(METHODS))
    )


def kernel(x, y):
    return np.exp(-np.mean((x[:, None, :] - y[None, :, :]) ** 2, axis=2) / 2)


def fit_selector(rows):
    x = np.array([r["features"] for r in rows])
    y = np.stack([quality(r["results"]) for r in rows])
    center = x.mean(0)
    scale = x.std(0).clip(min=0.01)
    z = (x - center) / scale
    bias = y.mean(0)
    weights = np.linalg.solve(kernel(z, z) + 0.25 * np.eye(len(x)), y - bias)
    return {
        "center": center,
        "scale": scale,
        "train": z,
        "weights": weights,
        "bias": bias,
    }


def choose(model, values):
    z = (np.asarray(values) - model["center"]) / model["scale"]
    prediction = (
        model["bias"] + kernel(z[None, :], model["train"])[0] @ model["weights"]
    )
    return METHODS[int(prediction.argmax())], prediction.tolist()
