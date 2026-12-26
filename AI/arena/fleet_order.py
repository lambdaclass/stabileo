"""Build a purchasing frontier. A restraint fee is quoted in kg of steel equivalent."""

import argparse

import numpy as np

from .fleet import Portfolio, manifest
from .fleet_data import ROOT, N, cases
from .mechanics import OUT, save
from .packing_game import COST

FEE = 500
FEES = (FEE, 0, 100, 250, 750, 1000, 1500, 2500)


def receipt(portfolio, indices, fee):
    plans = [portfolio.plans[i] for i in indices]
    sticks, _ = portfolio.counts(indices)
    stock = float(sticks @ COST)
    independent = sum(p["stock"] for p in plans)
    supports = int(portfolio.restored[indices].sum())
    return {
        "installed": sum(p["kg"] for p in plans),
        "stock": stock,
        "sticks": sticks.tolist(),
        "separate": independent,
        "restraints": supports,
        "resized": sum(p["source"] == "resized" for p in plans),
        "score": stock + fee * supports,
        "separate_score": independent + fee * supports,
    }


def select(portfolio, fee):
    p = portfolio
    charges = p.restored * fee
    stock = np.array([r["stock"] for r in p.plans])
    kg = np.array([r["kg"] for r in p.plans])
    allowed = np.array([r["source"] == "layout" for r in p.plans])
    light = p.choose(np.where(allowed, -kg - charges, -np.inf))
    order = p.choose(np.where(allowed, -stock - charges, -np.inf))
    settled = p.choose(-stock - charges)
    chosen, bound = p.solve(fee, settled)
    out = {
        name: receipt(p, x, fee)
        for name, x in (
            ("installed", light),
            ("order", order),
            ("settled", settled),
            ("joint", chosen),
        )
    }
    out.update(
        bound=bound,
        fee=fee,
        changed=int(np.sum(chosen != settled)),
        support_changes=int(np.sum(p.restored[chosen] != p.restored[settled])),
        locally_dearer=int(
            np.sum((stock + charges)[chosen] > (stock + charges)[settled] + 1e-6)
        ),
    )
    if (
        out["joint"]["score"]
        > out["settled"]["stock"] + fee * out["settled"]["restraints"] + 1e-6
    ):
        raise ValueError("Lost feasible baseline")
    return out, chosen


def run(rows):
    portfolio = Portfolio(rows)
    results = []
    for fee in FEES:
        summary, indices = select(portfolio, fee)
        plans = [portfolio.plans[i] for i in indices]
        counts = np.zeros(len(COST), int)
        mixed = 0
        for k, pieces in manifest(plans):
            counts[k] += 1
            mixed += len({p[1] for p in pieces}) > 1
        np.testing.assert_array_equal(counts, summary["joint"]["sticks"])
        summary["mixed"] = mixed
        save(
            ROOT / f"choice-{fee}.json",
            [int(i - start) for i, start in zip(indices, portfolio.start, strict=True)],
        )
        results.append(summary)
        print(
            fee,
            summary["joint"]["stock"],
            summary["joint"]["restraints"],
            summary["bound"],
            flush=True,
        )
    save(OUT / "fleet-orders.json", results)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--count", type=int, default=N)
    args = parser.parse_args()
    run(cases(args.count))
