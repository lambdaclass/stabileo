"""Check the force study independently of the saved test metrics."""

import argparse
from unittest.mock import patch

import numpy as np
import torch
from data import BASIS, solver_input
from force_data import GROUPS, labels, pack, read, scenario
from force_eval import metrics, predict, predictors
from force_model import HEADS, Head
from forces import estimate, reference
from forces import scenario as prior_scenario
from model import World


def checks(live):
    torch.manual_seed(17)
    torch.set_num_threads(1)
    row, edits, weights = scenario("fresh", 380000)
    for group, (start, _) in GROUPS.items():
        sample, layouts, _ = scenario(group, start)
        assert len(set(layouts)) == len(layouts)
        pairs = (
            [(layouts[0], e) for e in layouts[1:]]
            if group == "stress"
            else zip(layouts[::2], layouts[1::2])
        )
        assert all(len(set(a) & set(b)) == 3 for a, b in pairs)
        if live:
            expected, _ = read(group)
            fresh, _ = labels((group, start))
            np.testing.assert_allclose(fresh, expected[0], rtol=1e-10, atol=1e-9)
        if group == "stress":
            weak = next(
                e["nodeI"]
                for e in sample["model"]["elements"].values()
                if e["sectionId"] == 4 and e["nodeI"] <= 16
            )
            incident = {
                i
                for i, stack in enumerate(sample["stacks"])
                if weak in (stack[0][0], stack[1][0])
            }
            assert [bool(incident.intersection(e)) for e in layouts] == [
                False,
                True,
                False,
            ]
    with patch(
        "generate.subprocess.run", side_effect=AssertionError("Prediction called Rust")
    ):
        models = ([World().eval()], {k: [Head(k).eval()] for k in HEADS})
        predictions = predict(row, edits, weights, *models)
        inverse = predict(row, edits[::-1], weights, *models)
        basis = predict(row, edits, BASIS, *models)
        for k, v in predictions.items():
            np.testing.assert_allclose(v, -inverse[k], atol=2e-5)
            np.testing.assert_allclose(
                v, np.einsum("ab,ebns->eans", weights, basis[k]), atol=1e-8
            )
            np.testing.assert_allclose(v[..., -1].sum(-1), 0, atol=1e-4)
        target = np.zeros((16, 5))
        target[0, :2] = [-5, 1]
        pred = -target
        v = metrics(row, pred, target)
        assert v["wrong_5"] == v["total_5"] == 1 and v["wrong_1"] == 2
        assert v["max"] == 10
    if live:
        # Revisit the previous largest individual miss, excluded from all new splits.
        row, edits, w = prior_scenario(360081, "familiar")
        ensemble, heads = predictors()
        forecast = predict(row, edits, w[None], ensemble, heads)
        _, old = estimate(row, edits, w, {"jepa": ensemble})
        a, b = [pack(row, *result) for result in old["jepa"]]
        np.testing.assert_allclose(forecast["reduced"][0, 0], b - a, atol=1e-4)
        n = len(row["model"]["supports"])
        a, b = [pack(row, *reference(solver_input(row, e, w), n)[0]) for e in edits]
        print(
            "Frame 360081, first column, kN",
            {k: float(v[0, 0, 0, 0]) for k, v in forecast.items()}
            | {"rust": float((b - a)[0, 0])},
        )
    print("Force study checks passed")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--live", action="store_true")
    checks(p.parse_args().live)
