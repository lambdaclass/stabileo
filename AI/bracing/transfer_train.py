"""Equal downstream budgets for pretrained and from-scratch graph transformers."""

import argparse
import json
import math
import time

import numpy as np
import torch
from transfer_data import DATASETS, ROOT, SPLITS, path, rows
from transfer_features import INPUTS
from transfer_model import Ranker, pretext, rank_loss, teacher, update, within_size_loss

SEEDS = (11, 23, 47)
METHODS = ("scratch", "response", "jepa")
BUDGETS = {32: 160, 128: 400, 1024: 1280}
ZERO = ("rank_only", "rank_response", "rank_jepa")
BATCH = 32
EPOCHS = 32


def arrays(group, n=None):
    with np.load(ROOT / f"{group}.npz", allow_pickle=False) as raw:
        source = str(raw["source"])
        if (
            source
            != json.loads(path(group).with_suffix(".json").read_text())["data_sha256"]
        ):
            raise ValueError("Stale features")
        x = [torch.from_numpy(raw[k][:n]) for k in INPUTS]
        y = torch.from_numpy(raw["after" if group == "pretrain" else "ratio"][:n])
    if len(y) != (n or DATASETS[group][1]) or any(len(t) != len(y) for t in x):
        raise ValueError("Bad split size")
    return x, y, source


def filename(method, seed, n):
    return ROOT / f"{method}-{seed}-{n or 'pre'}.pt"


def restore(method, seed, n):
    checkpoint = torch.load(
        filename(method, seed, n), map_location="cpu", weights_only=True
    )
    if (checkpoint["method"], checkpoint["seed"], checkpoint["count"]) != (
        method,
        seed,
        n,
    ):
        raise ValueError("Checkpoint mismatch")
    for group, source in checkpoint["sources"].items():
        if (
            source
            != json.loads(path(group).with_suffix(".json").read_text())["data_sha256"]
        ):
            raise ValueError("Training split changed")
    model = Ranker()
    model.load_state_dict(checkpoint["weights"])
    return model.eval(), checkpoint["sources"]


def rate(step, total):
    warm = max(1, total // 20)
    if step < warm:
        return (step + 1) / warm
    return 0.1 + 0.45 * (1 + math.cos(math.pi * (step - warm) / (total - warm)))


def fit(method, seed, n):
    if method in (*ZERO, "four_labels") and n is not None:
        raise ValueError("Zero-pair training must not use the pair dataset")
    matched = method == "equal_cost"
    if matched and n != 128:
        raise ValueError("The equal-cost control applies only at 128 labelled frames")
    if method not in (*METHODS, *ZERO, "equal_cost", "four_labels") or (
        n is None and method == "scratch"
    ):
        raise ValueError("Unknown training task")
    torch.manual_seed(seed)
    torch.set_num_threads(1)
    model = Ranker()
    sources = {}
    pre = n is None
    if not pre and method in ("response", "jepa"):
        model, sources = restore(method, seed, None)
    model.train()
    target = teacher(model) if pre and method in ("jepa", "rank_jepa") else None
    group = "pretrain" if pre else "train"
    if method == "four_labels":
        group = "four_train"
    x, y, source = arrays(group, n)
    sources[group] = source
    labels = None
    if method in ZERO:
        if not (
            torch.all(x[3][:, :4].sum(-1) == 1) and torch.all(x[3][:, 4:].sum(-1) == 3)
        ):
            raise ValueError("Expected singles followed by triples")
        labels = torch.tensor(
            [
                [s["drift"] / r["base"]["drift"] for s in r["results"]]
                for r in rows("pretrain")
            ],
            dtype=torch.float32,
        )
    total = EPOCHS * len(y) // BATCH if pre else BUDGETS[n]
    if matched:
        # Each pretraining frame needs one initial solve and eight edits.
        # Each pair-labelled frame needs one initial solve and 15 edits.
        extra, labels, sources["extra"] = arrays("extra")
        if len(labels) * 16 != SPLITS["pretrain"][1] * 9:
            raise ValueError("Different FEM cost")
        x = [torch.cat((a, b)) for a, b in zip(x, extra, strict=True)]
        y = torch.cat((y, labels))
        total += EPOCHS * SPLITS["pretrain"][1] // BATCH
    optimize(method, seed, n, model, target, x, y, sources, total, labels=labels)


def optimize(
    method, seed, n, model, target, x, y, sources, total, *, labels=None, after=None
):
    pre = n is None
    peak = 0.0005 if pre else 0.00035
    opt = torch.optim.AdamW(model.parameters(), lr=peak, weight_decay=0.01)
    rng = torch.Generator().manual_seed(9000 + seed)
    trace = []
    started = time.monotonic()
    step = 0
    losses = []
    report = total // (EPOCHS if pre else 10)
    while step < total:
        for ids in torch.randperm(len(y), generator=rng).split(BATCH):
            opt.param_groups[0]["lr"] = peak * rate(step, total)
            inputs = [v[ids] for v in x]
            if method in ZERO:
                z = model.represent(*inputs)
                loss = within_size_loss(model.rank(z), labels[ids])
                if method != "rank_only":
                    loss = loss + 0.5 * pretext(model, target, inputs, y[ids], z)
            elif pre and method != "four_labels":
                loss = pretext(model, target, inputs, y[ids])
            elif after is not None:
                z = model.represent(*inputs)
                loss = rank_loss(model.rank(z), y[ids].float()) + 0.5 * pretext(
                    model, target, inputs, after[ids], z
                )
            else:
                loss = rank_loss(model(*inputs), y[ids].float())
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(
                model.parameters(), 1.0, error_if_nonfinite=True
            )
            opt.step()
            if target is not None:
                update(target, model.encoder)
            step += 1
            losses.append(loss.item())
            if step % report == 0 or step == total:
                trace.append(sum(losses) / len(losses))
                print(
                    method,
                    seed,
                    n or "pre",
                    step,
                    total,
                    round(trace[-1], 6),
                    round(time.monotonic() - started, 1),
                    flush=True,
                )
                losses.clear()
            if step == total:
                break
    record = {
        "method": method,
        "seed": seed,
        "count": n,
        "steps": step,
        "loss": trace,
        "sources": sources,
        "parameters": sum(p.numel() for p in model.parameters()),
        "seconds": time.monotonic() - started,
    }
    dest = filename(method, seed, n)
    tmp = dest.with_suffix(".tmp")
    torch.save({**record, "weights": model.state_dict()}, tmp)
    tmp.replace(dest)
    dest.with_suffix(".json").write_text(
        json.dumps(record, allow_nan=False, indent=2) + "\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("method", choices=(*METHODS, *ZERO, "equal_cost"))
    parser.add_argument("seed", type=int, choices=SEEDS)
    parser.add_argument("--pretrain", action="store_true")
    parser.add_argument(
        "--budgets", nargs="+", type=int, choices=tuple(BUDGETS), default=list(BUDGETS)
    )
    args = parser.parse_args()
    if args.pretrain or args.method in ZERO:
        fit(args.method, args.seed, None)
    else:
        for budget in [128] if args.method == "equal_cost" else args.budgets:
            fit(args.method, args.seed, budget)
