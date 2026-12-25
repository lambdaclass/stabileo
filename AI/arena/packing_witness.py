"""Find and independently reassemble a pair of edits that works only together."""

import json
from dataclasses import asdict

import numpy as np

from .audit import reverse
from .cuts import subset
from .mechanics import OUT, REFERENCE, Brief, Design, save
from .packing_game import Board, Edit, fixture
from .packing_search import dataset
from .resilience import Pair
from .robust import design
from .stock import schedule
from .transfer import batch
from .verify import verify


def select(margin=False):
    candidates = []
    for p in dataset("test"):
        passed = p.singles[:, 12].astype(bool)
        joint = np.flatnonzero((p.peak <= 1) & ~passed[p.ends].any(1))
        for k in joint:
            candidates.append(
                (
                    round(p.gain[k], 5),
                    min(1 - p.peak[k], float(p.singles[p.ends[k], 11].min()) - 1)
                    if margin
                    else float(p.singles[p.ends[k], 11].min()),
                    p.seed,
                    int(k),
                )
            )
    if not candidates:
        raise ValueError("No jointly feasible witness")
    gain, _, seed, k = max(candidates, key=lambda c: (c[1], c[0]) if margin else c)
    pair, sizes, keep = fixture(seed, "test")
    with np.load(OUT / "packing/test" / f"{seed}.npz", allow_pickle=False) as data:
        np.testing.assert_array_equal(keep, data["keep"])
        np.testing.assert_array_equal(sizes, data["original"])
        edits = [
            Edit(int(i), int(t))
            for i, t in data["actions"][data["pairs"][k, :2].astype(int)]
        ]
        base = data["x"]
    return {
        "seed": seed,
        "index": k,
        "joint_count": len(candidates),
        "gain": gain,
        "brief": asdict(pair.b),
        "design": asdict(pair.d),
        "keep": keep,
        "x": base.tolist(),
        "edits": [asdict(edit) for edit in edits],
    }


def replay(spec):
    pair = subset(
        Pair(Brief(**spec["brief"]), Design.make(**spec["design"])), spec["keep"]
    )
    board = Board(pair)
    base = np.array(spec["x"])
    a, b = [Edit(**e) for e in spec["edits"]]
    records = {}
    for name, steps in [
        ("initial", ()),
        ("first", (a,)),
        ("second", (b,)),
        ("both", (a, b)),
    ]:
        x = board.apply(base, *steps)
        d = design(pair, x)
        screens = [verify(pair.b, side) for side in (d, reverse(pair.b, d))]
        state = pair.evaluate(x)
        receipt = batch(pair, x, state)
        order = schedule(pair, x, 12000, 4)
        np.testing.assert_allclose(board.purchase(x), order["purchased_kg"], rtol=1e-9)
        clear = (
            state.clear
            and receipt["min_factor"] > 1
            and all(r["study"]["clear"] for r in screens)
        )
        if clear != (name in ("initial", "both")):
            raise ValueError("Did not reproduce interaction")
        records[name] = {
            "purchase": order["purchased_kg"],
            "sticks": len(order["sticks"]),
            "spatial": state.summary(),
            "planar": max(r["study"]["worst_ratio"] for r in screens),
            "planar_cases": sum(r["rust_cases"] for r in screens),
            "checks": receipt,
            "clear": clear,
        }
    np.testing.assert_allclose(
        records["initial"]["purchase"] - records["both"]["purchase"],
        spec["gain"],
        atol=1e-5,
    )
    return records


if __name__ == "__main__":
    import argparse

    p = argparse.ArgumentParser()
    p.add_argument("--check", action="store_true")
    p.add_argument("--margin", action="store_true")
    args = p.parse_args()
    filename = "margin.json" if args.margin else "witness.json"
    spec = (
        json.loads((REFERENCE / filename).read_text())
        if args.check
        else select(args.margin)
    )
    records = replay(spec)
    if args.check:
        for name, record in records.items():
            expected = spec["records"][name]
            if (
                expected["spatial"]["loss"] != record["spatial"]["loss"]
                or expected["sticks"] != record["sticks"]
            ):
                raise ValueError("Changed incident or stock allocation")
            for item in (record, expected):
                if not item["checks"]["min_factor"] > 1:
                    raise ValueError("Unresolved stability")
            np.testing.assert_allclose(
                [
                    record["checks"]["min_factor"],
                    record["purchase"],
                    record["spatial"]["worst"],
                ],
                [
                    expected["checks"]["min_factor"],
                    expected["purchase"],
                    expected["spatial"]["worst"],
                ],
                rtol=1e-6,
            )
    else:
        save(
            OUT / filename,
            {**spec, "records": records, "eligible_for_design": False},
        )
    for name, item in records.items():
        print(
            name,
            item["purchase"],
            item["spatial"]["worst"],
            item["planar"],
            item["clear"],
        )
