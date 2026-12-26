"""Regression checks for blind ranking, paired layouts and the solver boundary."""

import argparse
from unittest.mock import patch

import numpy as np
import torch
from force_data import REVIEW_GROUPS, labels, read, scenario
from force_model import HEADS, Head
from force_review import allocate, calibrate, fit, forecasts, scores, within_building
from model import World


def checks(live):
    torch.manual_seed(8)
    torch.set_num_threads(1)
    for name, (start, size) in REVIEW_GROUPS.items():
        row, edits, w = scenario(name, start)
        assert len(set(edits)) == len(edits)
        assert all(len(set(e) & set(edits[0])) == 3 for e in edits[1:])
        if name in ("alternatives", "repeat"):
            assert len(edits) == 17
        if name == "challenge":
            assert 430000 <= row["id"] < 468400
        with np.testing.assert_raises(ValueError):
            scenario(name, start + size)
        if live:
            values, _ = labels((name, start))
            stored, _ = read(name)
            np.testing.assert_allclose(values, stored[0], atol=1e-8, rtol=1e-10)
    with patch(
        "generate.subprocess.run", side_effect=AssertionError("Unexpected solve")
    ):
        models = ([World().eval()], {k: [Head(k).eval()] for k in HEADS})
        original = forecasts(row, edits, w, models)
        reverse = forecasts(row, [edits[0], *edits[:0:-1]], w, models)
        for (sig, pred), (other, check) in zip(
            original, reversed(reverse), strict=True
        ):
            np.testing.assert_allclose(pred, check, atol=1e-4)
            np.testing.assert_allclose(
                list(sig.values()), list(other.values()), atol=1e-4
            )
        model = fit([s for s, _ in original], np.arange(16))
        assert np.isfinite(scores(model, original[0][0])["combined"])
        with np.testing.assert_raises(ValueError):
            forecasts(row, edits, w[:2], models)
    # The finite-sample 95th percentile for 19 calibration scores is the largest.
    assert calibrate([{"error": i, "scores": {"combined": 1}} for i in range(19)]) == 18
    history = []

    def observe(i, j):
        assert (i, j) not in history
        history.append((i, j))
        return 5 if i == 0 else 0

    selected = allocate(np.array([[1, 3, 0], [8, 9, 7]]), 3, observe)
    assert selected.sum() == 3 and history == [(0, 1), (1, 1), (0, 0)]
    with np.testing.assert_raises(ValueError):
        allocate(np.ones((2, 3)), 1, observe)
    with np.testing.assert_raises(ValueError):
        within_building([{"frame": 1, "layout": ["ABCD", "ABCE"]}] * 16)
    print("Review checks passed")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--live", action="store_true")
    checks(p.parse_args().live)
