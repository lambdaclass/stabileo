"""Regression tests for geometry, transitions, local queries and the solver boundary."""

import argparse
import json
import tempfile
from pathlib import Path
from unittest.mock import patch

import numpy as np
import torch
from audit import analyze
from data import BASIS, SPLITS, building, case_weights, loaded
from forces import compare, estimate, vertical
from model import Forecast, World, batch, combine, orient, physical
from plan import live, plan


def checks(run_solver):
    torch.manual_seed(42)
    torch.set_num_threads(1)
    ids = [set(range(start, start + n)) for start, n in SPLITS.values()]
    assert len(set.union(*ids)) == sum(map(len, ids))
    with patch("pairs_generate.invoke", side_effect=AssertionError("Unexpected solve")):
        row = building(350002, (2, 2), 2)
        w = case_weights(127, 23, -1, 0.6)
        network = World().eval()
        f = Forecast([network], row)
        e = [(), (0, 1), (2, 3, 4, 5)]
        a = f.basis(e)
        np.testing.assert_allclose(a[1], f.basis([(1, 0)])[0], atol=1e-9)
        assert not a[:, 9:].any() and not a[:, :, :, 2:].any()
        new = {**row, "stacks": row["stacks"][::-1]}
        b = Forecast([network], new).basis([tuple(7 - j for j in i) for i in e])
        np.testing.assert_allclose(a, b, atol=1e-9)
        g = batch([row])
        signed = torch.from_numpy(a)[None]
        values = orient(signed / g[5][:, None, None, :, None, None], g[3])
        torch.testing.assert_close(physical(values, g), signed)
        assert all(
            torch.equal(x, y)
            for x, y in zip(g, batch([{**row, "model": loaded(row, w)}]))
        )
        assert not torch.equal(g[0], batch([building(350002, (2, 2), 2, 5.0)])[0])
        np.testing.assert_allclose(combine(a, BASIS), a.swapaxes(1, 2))
        legal, paths, picks, scores = plan(f, [w], (0,), (3,))
        assert (
            len(legal) == 20 and len(set(picks)) == 3 and np.all(np.diff(scores) >= 0)
        )
        for path, pick in zip(paths, picks):
            assert tuple(sorted([0, *path])) == pick and pick in legal and 3 not in pick
        assert len(plan(f, [w], (0, 1, 2, 3))[2]) == 1
        with np.testing.assert_raises(ValueError):
            plan(f, [w], (1,), (1,))
        for invalid in ((0, 0), (-1,), (8,)):
            with np.testing.assert_raises(ValueError):
                f.basis([invalid])
        with np.testing.assert_raises(ValueError):
            case_weights(float("nan"))
        edits = [(0, 1, 2, 3), (0, 1, 2, 4)]
        _, estimated = estimate(row, edits, w, {"probe": [network]})
        for results in estimated.values():
            for columns, reactions in results:
                assert len(columns) == 18
                np.testing.assert_allclose(reactions.sum(), 540, atol=1e-8)
        # Gravity in an unbraced axial system goes straight down each line.
        gravity = loaded(row, case_weights(0, 0))
        columns, reactions = vertical(gravity, 9, np.zeros((27, 2)))
        np.testing.assert_allclose(reactions, 60)
        np.testing.assert_allclose(sorted(columns.values()), [30] * 9 + [60] * 9)
        with np.testing.assert_raises(ValueError):
            compare(row, [edits[0], edits[0]], w, {})
    if run_solver:
        result = compare(row, edits, w, {"probe": [network]})
        reverse = compare(row, edits[::-1], w, {"probe": [network]})
        for method, m in result["methods"].items():
            assert 1 <= m["rank"] <= 18
            np.testing.assert_allclose(
                m["column_mae_kN"], reverse["methods"][method]["column_mae_kN"]
            )
            assert m["max_error_kN"] >= m["column_mae_kN"]

        y, _ = analyze(row, e, BASIS)
        direct, _ = analyze(row, e, [w])
        np.testing.assert_allclose(combine(y.swapaxes(1, 2), w), direct, atol=1e-12)
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp) / "selected"
            report = live(row, [w], [network], (0,), (3,), True, dest)
            assert (
                report["analyses"] == 3 and report["audit"]["additional_analyses"] == 17
            )
            model = json.loads((dest / "case-1.json").read_text())
            assert len(model["elements"]) == len(row["model"]["elements"]) + 16
    print("World checks passed", "with Rust" if run_solver else "offline")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    checks(parser.parse_args().live)
