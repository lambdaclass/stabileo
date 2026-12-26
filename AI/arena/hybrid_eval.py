"""Frozen comparison of response error, missed failures and checked savings."""

import numpy as np
import torch

from .hybrid_data import ROOT, masks
from .hybrid_model import MODES, SEEDS, Hybrid, load
from .hybrid_search import plan, scores
from .mechanics import OUT, save
from .report import pack, paired

BUDGETS = np.array([1, 4, 16, 64])
TEMPERATURES = (0, 0.0001, 0.0005, 0.001, 0.002, 0.005, 0.01)


def predict(data, active, mode):
    if mode == "physics":
        return data.prior.numpy(), []
    predictions = []
    maes = []
    for seed in SEEDS:
        net = Hybrid()
        net.load_state_dict(
            torch.load(
                ROOT / f"{mode}-{seed}" / "model.pt",
                map_location="cpu",
                weights_only=True,
            )
        )
        net.eval()
        pred = torch.cat(
            [
                net.forecast(a, x, active)
                for a, x in zip(data.actions.split(4), data.prior.split(4), strict=True)
            ]
        )
        maes.append(float((pred - data.actual)[:, active.sum(1) > 1].abs().mean()))
        predictions.append(pred.numpy())
    return np.mean(predictions, axis=0), maes


def quality(data, pred, known):
    actual = data.actual.numpy()[:, ~known]
    response = pred[:, ~known]
    truth = data.peak[:, ~known]
    peak = response.max(2)
    errors = abs(peak - truth)
    return {
        "response_mae": abs(actual - response).mean((1, 2), dtype=np.float64),
        "peak_mae": errors.mean(1),
        "false_pass": ((peak <= 1) & (truth > 1)).sum(1),
        "false_rejection": ((peak > 1) & (truth <= 1)).sum(1),
        "p99_peak_error": np.quantile(errors, 0.99, axis=1),
    }


def temperature(data, pred, known):
    gain = data.gain
    valid = (gain > 1e-6) & ~known
    exact = np.maximum(0, gain * (data.peak <= 1))
    incumbent = exact[:, known].max(1)
    peak = pred.max(2)
    values = []
    for t in TEMPERATURES:
        choice = np.where(valid, scores(gain, peak, t), -np.inf).argmax(1)
        values.append(
            float(np.maximum(incumbent, exact[np.arange(len(gain)), choice]).mean())
        )
    return TEMPERATURES[np.argmax(values)], values


def results(data, pred, known, t, use_tree):
    histories = []
    winners = []
    queries = []
    for gain, peak, actual in zip(data.gain, pred.max(2), data.peak, strict=True):
        payoff = np.maximum(0, gain * (actual <= 1))
        start = int(np.where(known, payoff, -np.inf).argmax())
        order = plan(
            gain, peak, known, payoff.__getitem__, int(BUDGETS[-1]), t, use_tree
        )
        ids = np.array([start, *order])
        chosen = ids[[np.argmax(payoff[ids[: b + 1]]) for b in BUDGETS]]
        histories.append(payoff[chosen])
        winners.append(chosen)
        queries.append(order)
    return np.array(histories), np.array(winners), queries


def run():
    torch.set_num_threads(1)
    val = load("validation")
    test = load("test")
    active = torch.tensor(masks(test.actions.size(1)), dtype=torch.float32)
    train_mask = torch.tensor(masks(val.actions.size(1)), dtype=torch.float32)
    known = (active.sum(1) <= 1).numpy()
    payoff = np.maximum(0, test.gain * (test.peak <= 1))
    best = payoff.max(1)
    base = payoff[:, known].max(1)
    out = {
        "briefs": len(best),
        "bundles": int((~known).sum() * len(best)),
        "budgets": BUDGETS.tolist(),
        "single_kg": float(base.mean()),
        "oracle_kg": float(best.mean()),
        "improvable": int(np.sum(best > base + 1e-6)),
        "optimal_edits": np.bincount(
            active.sum(1).numpy()[payoff.argmax(1)].astype(int),
            minlength=active.shape[1] + 1,
        ).tolist(),
        "temperatures": TEMPERATURES,
        "models": {},
    }
    quality_by_method = {}
    values = {}
    saved = {}
    for mode in ("physics", *MODES):
        reference, _ = predict(val, train_mask, mode)
        t, sweep = temperature(val, reference, (train_mask.sum(1) <= 1).numpy())
        pred, maes = predict(test, active, mode)
        metrics = quality(test, pred, known)
        row = {
            k: float(v.mean()) if v.dtype.kind == "f" else int(v.sum())
            for k, v in metrics.items()
        }
        row.update(seed_mae=maes, temperature=t, validation_kg=sweep)
        quality_by_method[mode] = metrics
        # Sensitivity check at common penalties, diagnostic only.
        row["matched_first_kg"] = {}
        for penalty in (0.0005, 0.001):
            first = scores(test.gain, pred.max(2), penalty)
            choice = np.where((test.gain > 1e-6) & ~known, first, -np.inf).argmax(1)
            row["matched_first_kg"][str(penalty)] = float(
                np.maximum(base, payoff[np.arange(len(base)), choice]).mean()
            )
        for name, use_tree in (("flat", False), ("puct", True)):
            gain, winners, queries = results(test, pred, known, t, use_tree)
            values[mode, name] = gain
            row[name] = {
                "kg": pack(gain.mean(0)),
                "optima": (abs(gain - best[:, None]) < 1e-6).sum(0).tolist(),
                "mean_queries": pack(
                    np.minimum([len(q) for q in queries], BUDGETS[:, None]).mean(1)
                ),
            }
            saved[f"{mode}-{name}"] = winners
        row["tree_minus_flat"] = [
            paired(d) for d in (values[mode, "puct"] - values[mode, "flat"]).T
        ]
        out["models"][mode] = row
        print(
            mode,
            row["response_mae"],
            row["peak_mae"],
            row["false_pass"],
            row["false_rejection"],
            t,
            row["flat"]["kg"],
            row["puct"]["kg"],
            flush=True,
        )
    for mode in ("physics", "direct", "shuffled"):
        out[f"jepa_minus_{mode}"] = {
            **{
                k: paired(v - quality_by_method[mode][k])
                for k, v in quality_by_method["jepa"].items()
            },
            "flat_kg": [
                paired(d) for d in (values["jepa", "flat"] - values[mode, "flat"]).T
            ],
        }
    print(out["single_kg"], out["oracle_kg"], out["optimal_edits"])
    np.savez_compressed(ROOT / "selected.npz", seeds=test.seeds, **saved)
    save(OUT / "hybrid.json", out)


if __name__ == "__main__":
    run()
