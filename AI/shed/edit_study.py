"""Train and test edit, switch and stability forecasts on separate roof cohorts."""

import argparse
import gzip
import json
import random
from concurrent.futures import ProcessPoolExecutor
from functools import partial
from pathlib import Path

import numpy as np
import torch
from catalogue import HERE
from edit_plan import BUDGET, LONGEST, MODES, catalogue, outlook, propose, refine
from edit_state import GROUPS, HIGH, LOW, Frozen, Reduced, Roof, solve_state
from edit_world import CASES, KINDS, Anchor, EditModel, Learned, context, logs
from open_truss import Genome
from transfer_data import brief

ROOT = HERE.parent / "reference/edits"
SEEDS = (11, 23, 47)
# First generator index of each cohort. Regimes alternate within a cohort.
COHORTS = {"train": 900000, "value": 920000, "dev": 950000, "test": 960000}
COHORTS["shift"] = 980000


def problem(cohort, i):
    index = COHORTS[cohort] + i
    rng = random.Random(f"edits-v1/{index}")
    b = brief(index, f"{i // 4 % 16:04b}")
    b["width"] = rng.uniform(4, 7.5)
    if i % 2:
        b["wind"] = rng.uniform(0.001, 0.005)
        b["grip"] = float(np.exp(rng.uniform(np.log(0.002), np.log(0.02))))
    else:
        b["wind"] = rng.uniform(0.04, 0.18)
        b["grip"] = 1.0
    if cohort == "shift":
        b["span"] = rng.uniform(32, 36)
        b["width"] = rng.uniform(7.5, 9)
    return b


def genomes(b):
    n = b["panels"] // 2
    for crosses in ((), (0,), (n - 1,), (0, n - 1), (1, n - 2)):
        half = "".join("X" if i in crosses else b["web_direction"] for i in range(n))
        yield half


def walk(rng, start, depth):
    sizes = np.array(start)
    for _ in range(depth):
        options = [
            (g, d)
            for g in range(GROUPS)
            for d in (-1, 1)
            if LOW[g] <= sizes[g] + d <= HIGH[g]
        ]
        g, d = options[rng.integers(len(options))]
        sizes[g] += d
    return sizes


def label(job):
    """Exact responses for edit sequences around anchors a planner visits."""
    cohort, i, anchors, edits = job
    b = problem(cohort, i)
    rng = np.random.default_rng([COHORTS[cohort], i])
    half = list(genomes(b))[rng.integers(5)]
    roof = Roof(b, Genome.base(half, rng.integers(3, 6, 3)))
    ctx = context(b, half)
    solved = solve_state(roof, roof.base, MODES)
    rows = []
    for _ in range(anchors):
        anchor = Anchor(roof, solved, ctx)
        depth = rng.integers(1, 9, edits)
        sizes = np.array([walk(rng, solved.sizes, d) for d in depth])
        # The planner searches near the acceptance limit, so half the labels do too.
        near = propose(roof, solved.sizes, Frozen(roof, solved), {solved.sizes}, np.inf)
        if near:
            for j in range(0, edits, 2):
                sizes[j] = walk(rng, near[0], rng.integers(0, 4))
        exact = [solve_state(roof, s) for s in sizes]
        ratio, member, base = anchor.physics(sizes)
        reduced = Reduced(roof, solved)(sizes)
        rows.append(
            {
                "static": np.tile(anchor.static(), (edits, 1)),
                "ratio": ratio,
                "member": member,
                "base": base,
                "reduced": logs(reduced).reshape(edits, -1),
                "y": logs(np.stack([e.demand for e in exact])).reshape(edits, -1),
                "steps": abs(sizes - np.array(solved.sizes)).sum(1),
                "roof": np.full(edits, i),
            }
        )
        if near and rng.random() < 0.7:
            solved = solve_state(roof, near[0], MODES)
        else:
            solved = solve_state(roof, sizes[rng.integers(edits)], MODES)
    return {
        k: np.concatenate([r[k] for r in rows]).astype(
            np.int32 if k in ("steps", "roof") else np.float32
        )
        for k in rows[0]
    }


def gather(workers, cohort, count, anchors=6, edits=16):
    jobs = [(cohort, i, anchors, edits) for i in range(count)]
    rows = list(workers.map(label, jobs, chunksize=4))
    return {k: np.concatenate([r[k] for r in rows]) for k in rows[0]}


def tensors(data, kind):
    base = data["base"]
    if kind == "refined":
        base = np.concatenate([data["reduced"], base], 1)
    return [
        torch.from_numpy(x)
        for x in (data["static"], data["ratio"], data["member"], base)
    ]


def fit(path, roofs, kind, seed, updates, threads, batch=1024):
    """Every kind and data size receives the same number of gradient steps."""
    torch.set_num_threads(threads)
    with np.load(path) as f:
        keep = f["roof"] < roofs
        data = {k: f[k][keep] for k in f.files}
    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    x = tensors(data, kind)
    y = torch.from_numpy(data["y"])
    net = EditModel(kind, x[0].shape[1])
    net.center.copy_(x[0].mean(0))
    net.scale.copy_(x[0].std(0).clamp(min=0.01))
    opt = torch.optim.AdamW(net.parameters(), lr=0.001, weight_decay=1e-4)
    plan = torch.optim.lr_scheduler.OneCycleLR(opt, 0.002, total_steps=updates)
    for _ in range(updates):
        k = torch.from_numpy(rng.integers(len(y), size=batch))
        loss = nn_loss(net(*(v[k] for v in x)), y[k])
        opt.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
        opt.step()
        plan.step()
    return net.eval()


def nn_loss(guess, y):
    """Relative error matters only where a demand can govern."""
    weight = torch.sigmoid(4 * (y + 1.5)) + 0.02
    error = torch.nn.functional.smooth_l1_loss(guess, y, beta=0.02, reduction="none")
    return (weight * error).mean()


@torch.no_grad()
def predict(nets, data):
    x = tensors(data, nets[0].kind)
    return torch.stack([net(*x) for net in nets]).mean(0).numpy()


def accuracy(guess, data):
    """Peak demand errors in percent, by metric, edit count and stability regime."""
    y = data["y"].reshape(-1, 3, CASES).max(2)
    p = guess.reshape(-1, 3, CASES).max(2)
    error = 100 * abs(np.expm1(p - y))
    steps = np.minimum(data["steps"], 8)
    soft = data["roof"] % 2 == 1
    out = {}
    for name, mask in (("stable", ~soft), ("buckling", soft)):
        item = {"count": int(mask.sum())}
        for m, metric in enumerate(("axial", "travel", "buckling")):
            item[metric] = {
                "median": float(np.median(error[mask, m])),
                "p95": float(np.quantile(error[mask, m], 0.95)),
            }
            item[metric]["mean_by_edits"] = [
                float(error[mask & (steps == s), m].mean())
                if (mask & (steps == s)).any()
                else None
                for s in (1, 2, 4, 8)
            ]
        truth, said = y[mask].max(1) <= 0, p[mask].max(1) <= 0
        unstable = y[mask, 2] >= 0
        item.update(
            passes=int(truth.sum()),
            false_passes=int((said & ~truth).sum()),
            false_failures=int((~said & truth).sum()),
            unstable=int(unstable.sum()),
            missed_unstable=int((unstable & (p[mask, 2] < 0)).sum()),
            false_unstable=int((~unstable & (p[mask, 2] >= 0)).sum()),
        )
        out[name] = item
    return out


def save(net, path):
    np.savez_compressed(path, **{k: v.numpy() for k, v in net.state_dict().items()})


def restore(path, kind):
    with np.load(path, allow_pickle=False) as state:
        net = EditModel(kind, len(state["center"]))
        net.load_state_dict({k: torch.from_numpy(state[k]) for k in state.files})
    return net.eval()


def explore(job, models=None):
    """Edit from every catalogue state so that any switch rule can be replayed."""
    cohort, i, names = job
    torch.set_num_threads(1)
    b = problem(cohort, i)
    path, estimate = catalogue(b, BUDGET)
    out = {
        "cohort": cohort,
        "index": i,
        "estimate": estimate.tolist(),
        "catalogue": [s.kg if s.passed else None for *_, s in path],
        "path": [],
    }
    for web, g, roof, s in path[:LONGEST]:
        row = {
            "web": web,
            "sizes": list(g.sizes),
            "kg": s.kg,
            "passed": s.passed,
            "peak": s.peak.tolist(),
        }
        for name in names:
            if name in ("frozen", "reduced"):
                forecaster = Frozen if name == "frozen" else Reduced
            else:
                nets = [
                    restore(Path(models) / f"{name}-{seed}.npz", name) for seed in SEEDS
                ]
                forecaster = Learned(nets, context(b, g.web[: len(g.web) // 2]))
            row[name] = {
                "outlook": outlook(roof, s, forecaster),
                "trace": [
                    {
                        "sizes": list(e.sizes),
                        "kg": e.kg,
                        "passed": e.passed,
                        "peak": e.peak.tolist(),
                        "forecast": f,
                    }
                    for e, f in refine(roof, s, BUDGET - 1, forecaster)
                ],
            }
        out["path"].append(row)
    return out


def run_paths(workers, cohort, count, names, models=None):
    task = partial(explore, models=models)
    return list(workers.map(task, [(cohort, i, names) for i in range(count)]))


def write(path, rows):
    text = json.dumps(rows, separators=(",", ":"), allow_nan=False)
    path.write_bytes(gzip.compress(text.encode(), mtime=0))


def read(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=("labels", "fit", "curve", "paths"))
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--data", type=Path)
    parser.add_argument("--models", type=Path)
    parser.add_argument("--cohort", choices=COHORTS, default="dev")
    parser.add_argument("--count", type=int, default=64)
    parser.add_argument("--names", nargs="+", default=["frozen", "reduced"])
    parser.add_argument("--kinds", nargs="+", default=list(KINDS))
    parser.add_argument("--updates", type=int, default=12000)
    parser.add_argument("--threads", type=int, default=1)
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    torch.set_num_threads(1)
    with ProcessPoolExecutor(args.workers) as workers:
        if args.stage == "labels":
            data = gather(workers, args.cohort, args.count)
            np.savez(args.out / f"{args.cohort}.npz", **data)
            print(len(data["y"]), "labels")
        elif args.stage == "paths":
            rows = run_paths(workers, args.cohort, args.count, args.names, args.models)
            write(args.out / f"paths-{args.cohort}.json.gz", rows)
        else:
            source = args.data / "train.npz"
            with np.load(source) as f:
                total = int(f["roof"].max()) + 1
            check = dict(np.load(args.data / f"{args.cohort}.npz"))
            sizes = (
                [total]
                if args.stage == "fit"
                else [n for n in (100, 300, 1000, 3000) if n < total] + [total]
            )
            jobs = {}
            for roofs in sizes:
                for kind in args.kinds:
                    for seed in SEEDS:
                        jobs[roofs, kind, seed] = workers.submit(
                            fit, source, roofs, kind, seed, args.updates, args.threads
                        )
            nets = {k: job.result() for k, job in jobs.items()}
            report = {
                "frozen": accuracy(check["base"], check),
                "reduced": accuracy(check["reduced"], check),
            }
            for roofs in sizes:
                for kind in args.kinds:
                    group = [nets[roofs, kind, seed] for seed in SEEDS]
                    name = kind if roofs == total else f"{kind}-{roofs}"
                    report[name] = accuracy(predict(group, check), check)
            for kind in args.kinds:
                for seed in SEEDS:
                    save(nets[total, kind, seed], args.out / f"{kind}-{seed}.npz")
            (args.out / f"accuracy-{args.cohort}.json").write_text(
                json.dumps(report, indent=2, allow_nan=False) + "\n"
            )


if __name__ == "__main__":
    main()
