"""Fit edit policies and benchmark fixed-budget AlphaStructure search on unseen roofs."""

import argparse
import gzip
import json
import random
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import torch
from alpha_structure import (
    BUDGET,
    METHODS,
    OUT,
    SEEDS,
    TOL,
    PolicyValue,
    genome,
    pool,
    prepare,
    proved,
    restore,
    run_policy,
    search_edits,
    selected,
)
from design_tree import search
from open_truss import assemble, rust_audit, solve
from torch.nn import functional as F
from transfer_data import brief

COHORTS = {
    "train2": (810000, 256),
    "train3": (820000, 256),
    "test2": (830000, 192),
    "test3": (840000, 192),
}
ARMS = {
    m: [f"{m}-{s}" for s in SEEDS] if m in ("tree", "prior") else [m] for m in METHODS
}


def problem(split, i):
    start, n = COHORTS[split]
    if not 0 <= i < n:
        raise ValueError("Unknown roof")
    b = brief(start + i, f"{i // 2 % 16:04b}")
    rng = random.Random(f"alpha-v2/{start + i}")
    if split == "train3":
        return dict(b, width=rng.uniform(4, 6), wind=rng.uniform(0.04, 0.10))
    if split == "test3":
        return dict(b, width=rng.uniform(6.2, 7.5), wind=rng.uniform(0.11, 0.18))
    return dict(b, width=0.0, wind=0.0)


def fit(samples, seed):
    """Listwise policy supervision and independent binary feasibility loss."""
    torch.manual_seed(seed)
    x = torch.tensor([x for xs, _, _ in samples for x in xs], dtype=torch.float32)
    net = PolicyValue(x.size(1))
    net.center.copy_(x.mean(0))
    net.scale.copy_(x.std(0).clamp(min=0.01))
    target = torch.tensor(
        [ok for _, oks, _ in samples for ok in oks], dtype=torch.float32
    )
    # Each positive roof contributes one distribution, proportional to actual savings.
    ids = []
    weights = []
    offset = 0
    width = max(len(xs) for xs, _, _ in samples)
    for xs, oks, gain in samples:
        if any(oks):
            ids.append(list(range(offset, offset + len(xs))) + [-1] * (width - len(xs)))
            w = np.array(gain) * oks
            weights.append(np.pad(w / w.sum(), (0, width - len(xs))))
        offset += len(xs)
    if not ids:
        raise ValueError("No passing training edits")
    indices = torch.tensor(ids)
    policy = torch.tensor(np.stack(weights), dtype=torch.float32)
    opt = torch.optim.AdamW(net.parameters(), lr=0.008)
    for _ in range(80):
        logits, passing = net(x)
        scores = logits[indices].masked_fill(indices < 0, -1e6)
        loss = (
            F.binary_cross_entropy_with_logits(passing, target)
            - (policy * scores.log_softmax(1)).sum(1).mean()
        )
        opt.zero_grad()
        loss.backward()
        opt.step()
    return net.eval()


def training_row(job):
    split, i = job
    b = problem(split, i)
    data = prepare(b)
    base = run_policy(b, data, "physics", 11)
    edits = pool(b, data, base)
    sample = None
    if edits:
        oks = [solve(assemble(b, e.design))["passed"] for e in edits]
        sample = (
            [e.x for e in edits],
            oks,
            [selected(base)["kg"] - e.kg for e in edits],
        )
    return len(base["trace"]), sample


def paths(base, edits, nets, verify):
    anchor = selected(base)
    if not anchor:
        return {name: [] for names in ARMS.values() for name in names}
    return {
        name: search_edits(
            edits,
            anchor["kg"],
            BUDGET - len(base["trace"]),
            method,
            verify,
            nets.get(name),
        )
        for method, names in ARMS.items()
        for name in names
    }


def models(root):
    networks = {}
    for seed in SEEDS:
        net = restore(root / f"edits-{seed}.npz")
        for method in ("prior", "tree"):
            networks[f"{method}-{seed}"] = net
    return networks


def evaluate(job):
    split, i, root, exe = job
    b = problem(split, i)
    data = prepare(b)
    base = run_policy(b, data, "physics", 11)
    edits = pool(b, data, base)
    bank = {}

    def verify(k):
        if k not in bank:
            bank[k] = solve(assemble(b, edits[k].design))
        return bank[k]

    runs = paths(base, edits, models(root) if edits else {}, verify)
    # Cache repeated calculations across counterfactuals. Charge every visit in each trace.
    audit = [verify(k) for k in range(len(edits))]
    row = {
        "brief": b,
        "base": base,
        "proof": proved(data, base),
        "paths": runs,
        "audit": audit,
    }
    if b["width"] and exe:
        row["rust"] = {
            str(k): rust_audit(assemble(b, edits[k].design), exe)
            for k in finalists(row)
        }
    return row


def finalists(row):
    bank = row["audit"]
    return sorted(
        {
            k
            for arm in ARMS["tree"]
            if (
                k := min(
                    (j for j in row["paths"][arm] if bank[j]["passed"]),
                    key=lambda j: bank[j]["kg"],
                    default=None,
                )
            )
            is not None
        }
    )


def check_result(r, kg, cases, model):
    if not np.isclose(kg, r["kg"], rtol=1e-9, atol=0):
        raise ValueError("Wrong mass")
    for name in ("inverse_factor", "axial", "travel", "governing"):
        if len(r[name]) != cases or not np.isfinite(r[name]).all():
            raise ValueError("Invalid load cases")
    peak = max(*r["inverse_factor"], *r["axial"], *r["travel"])
    if not 0 < peak == r["risk"] or r["passed"] != (
        peak <= 1 and max(r["inverse_factor"]) < 1
    ):
        raise ValueError("Incorrect verification")
    # Symmetric members can tie for the governing index across BLAS builds.
    fresh = solve(model)
    if fresh["passed"] is not r["passed"] or any(
        not np.allclose(fresh[key], r[key], rtol=1e-8, atol=1e-10)
        for key in ("kg", "risk", "axial", "travel", "inverse_factor")
    ):
        raise ValueError("Solver replay mismatch")


def validate_row(split, i, row, nets):
    b = problem(split, i)
    if row["brief"] != b:
        raise ValueError("Wrong cohort")
    data = prepare(b)
    _, mass, beam, _, designs, _ = data
    cases = 4 if b["width"] else 2
    base = row["base"]
    trace = base["trace"]
    requests = iter(trace)

    def query(k):
        r = next(requests, None)
        if not r or genome(r) != designs[k] or r["novel"]:
            raise ValueError("Incorrect physics prefix")
        check_result(r, mass[k], cases, assemble(b, designs[k]))
        return r["risk"] if r["passed"] else max(1 + 1e-12, r["risk"])

    path = search(mass, beam, query, BUDGET, "feedback", prune=True)[0]
    pick = min(
        (j for j, r in enumerate(trace) if r["passed"]),
        key=lambda j: trace[j]["kg"],
        default=None,
    )
    if (
        len(trace) != len(path)
        or base["pick"] != pick
        or proved(data, base) != row["proof"]
    ):
        raise ValueError("Invalid incumbent or proof")
    edits = pool(b, data, base)
    for edit, r in zip(edits, row["audit"], strict=True):
        check_result(r, edit.kg, cases, assemble(b, edit.design))
    if paths(base, edits, nets, row["audit"].__getitem__) != row["paths"]:
        raise ValueError("Edit path mismatch")
    if b["width"]:
        checks = row["rust"]
        if sorted(map(int, checks)) != finalists(row):
            raise ValueError("Missing independent check")
        for k, a in checks.items():
            if sorted(a.get("warnings", [])) != [
                "BU-ACCURACY",
                "LIN-SECOND-ORDER-UNBOUNDED",
            ]:
                raise ValueError("Unexpected Rust warnings")
            if (
                not 0
                <= a["max_inverse_error"]
                <= 1e-8 + 1e-5 * max(row["audit"][int(k)]["inverse_factor"])
            ):
                raise ValueError("Rust disagreement")


def measure(row, name, budget):
    trace = row["base"]["trace"]
    base = min((r["kg"] for r in trace[:budget] if r["passed"]), default=None)
    checks = min(len(trace), budget)
    ids = row["paths"][name][: budget - checks]
    if not base:
        return [0, 0, checks, 0.0, 0.0]
    best = min(
        (row["audit"][j]["kg"] for j in ids if row["audit"][j]["passed"]), default=base
    )
    return [
        1,
        int(best < base * (1 - TOL)),
        checks + len(ids),
        base - best,
        100 * (base - best) / base,
    ]


def report(rows):
    out = {
        "roofs": len(rows),
        "proofs": sum(r["proof"] for r in rows),
        "early_proofs": sum(
            r["proof"] and len(r["base"]["trace"]) < BUDGET for r in rows
        ),
        "eligible": sum(bool(r["audit"]) for r in rows),
        "max_inverse_error": max(
            (a["max_inverse_error"] for r in rows for a in r.get("rust", {}).values()),
            default=None,
        ),
        "ceiling_pct": round(
            sum(
                max(
                    (
                        100 * (1 - v["kg"] / selected(r["base"])["kg"])
                        for v in r["audit"]
                        if v["passed"]
                    ),
                    default=0.0,
                )
                for r in rows
            )
            / len(rows),
            8,
        ),
        "audit_size": sum(len(r["audit"]) for r in rows),
        "possible": sum(any(v["passed"] for v in r["audit"]) for r in rows),
        "rust": sum(len(r.get("rust", {})) for r in rows),
    }
    for budget in (3, 6, 12):
        scores = {
            m: np.array(
                [[measure(row, name, budget) for name in names] for row in rows]
            )
            for m, names in ARMS.items()
        }
        out[str(budget)] = {
            m: {
                "totals": a[:, :, :4].sum(0).round(6).tolist(),
                "mean_pct": round(float(a[:, :, 4].mean()), 8),
            }
            for m, a in scores.items()
        }
    ids = np.random.default_rng(8801).integers(len(rows), size=(10000, len(rows)))
    for m in ("physics", "uniform", "prior", "mass"):
        delta = scores["tree"][:, :, 4].mean(1) - scores[m][:, :, 4].mean(1)
        out["discordant_" + m] = int(np.count_nonzero(np.abs(delta) > 100 * TOL))
        out["tree_minus_" + m] = [
            round(float(v), 8)
            for v in (delta.mean(), *np.quantile(delta[ids].mean(1), [0.025, 0.975]))
        ]
    return out


def run(root, workers, exe):
    root.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(max_workers=workers) as pool_exec:
        print("Training examples", flush=True)
        train = list(
            pool_exec.map(
                training_row,
                ((s, i) for s in ("train2", "train3") for i in range(COHORTS[s][1])),
            )
        )
        samples = [s for _, s in train if s]
        meta = {
            "roofs": len(train),
            "prefix_calls": sum(n for n, _ in train),
            "eligible": len(samples),
            "edits": sum(len(x) for x, _, _ in samples),
            "passes": sum(sum(y) for _, y, _ in samples),
        }
        print(meta, flush=True)
        (root / "training.json").write_text(json.dumps(meta, indent=2) + "\n")
        for seed in SEEDS:
            net = fit(samples, seed)
            np.savez_compressed(
                root / f"edits-{seed}.npz",
                **{k: v.numpy() for k, v in net.state_dict().items()},
            )
        for split in ("test2", "test3"):
            print(split, flush=True)
            rows = list(
                pool_exec.map(
                    evaluate, ((split, i, root, exe) for i in range(COHORTS[split][1]))
                )
            )
            (root / f"{split}.json.gz").write_bytes(
                gzip.compress(
                    json.dumps(rows, allow_nan=False, separators=(",", ":")).encode(),
                    mtime=0,
                )
            )


def load(root, split):
    return json.loads(gzip.decompress((root / f"{split}.json.gz").read_bytes()))


def replay(root):
    nets = models(root)
    summary = {}
    for split in ("test2", "test3"):
        rows = load(root, split)
        if len(rows) != COHORTS[split][1]:
            raise ValueError("Incomplete cohort")
        for i, row in enumerate(rows):
            validate_row(split, i, row, nets)
        summary[split] = report(rows)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", type=Path)
    parser.add_argument("--rust", type=Path)
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    torch.set_num_threads(1)
    root = args.run or OUT
    if args.run:
        if not args.rust:
            parser.error("Generation requires --rust pointing to arena_pair")
        run(root, args.workers, args.rust.resolve(strict=True))
    summary = replay(root)
    path = root / "summary.json"
    if args.run:
        path.write_text(json.dumps(summary, indent=2) + "\n")
    elif json.loads(path.read_text()) != summary:
        raise ValueError("Score mismatch")
    print(json.dumps(summary), flush=True)
