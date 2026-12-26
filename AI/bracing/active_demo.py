"""Build a portable, precomputed observation replay."""

import argparse
import json
from pathlib import Path

from member_bundle import AI, bundle


def capture():
    from active_data import DIRECTORY
    from active_eval import (
        CALIBRATION,
        CONDITIONS,
        METHODS,
        MODES,
        cases,
        evaluate,
        load,
        trials,
    )

    calibration = json.loads(CALIBRATION.read_text())
    results = json.loads((DIRECTORY / "irregular.json").read_text())
    if results["version"] != calibration["version"] or calibration["methods"] != list(
        METHODS
    ):
        raise ValueError("Incompatible results")
    nets = {name: load(name) for name in MODES}
    frames = []
    for _, meta, obs, fields in cases("irregular", calibration["version"]):
        if obs is None:
            continue
        seed = meta["seed"]
        truth = meta["target"] + 1
        track, sites = evaluate(obs, fields, truth, seed, nets)
        measured = trials(seed, fields, truth, sites).reshape(
            len(CONDITIONS), 2, -1, len(sites), 3
        )
        grid = obs.grid
        frame = {
            "id": seed,
            "nodes": {
                k: [round(v[axis], 4) for axis in "xyz"]
                for k, v in obs.model["nodes"].items()
            },
            "members": [[*grid.endpoints(s), s.story] for s in grid.present],
            "braces": [
                [grid.ids[a], grid.ids[b], max(a[2], b[2])] for a, b in grid.braces
            ],
            "gaps": [
                {"ends": grid.endpoints(s), "story": s.story, "kind": s.kind}
                for s in grid.missing
            ],
            "truth": truth - 1,
            "paths": {},
        }
        for j, key in enumerate(METHODS):
            paths = {}
            for c, label in enumerate(CONDITIONS):
                pair = []
                for t in [0, 1]:
                    steps = []
                    for n, (pick, prob, site) in enumerate(track[:, j, c, t, 0].T):
                        site = int(site)
                        guess = (
                            int(pick) - 1
                            if prob > calibration["thresholds"][j][n]
                            else None
                        )
                        steps.append(
                            [
                                int(sites[site]) + 1,
                                guess,
                                measured[c, t, 0, site].round(4).tolist(),
                            ]
                        )
                    pair.append(steps)
                paths[label] = pair
            frame["paths"][key] = paths
        frames.append(frame)
        if len(frames) == 3:
            break
    if len(frames) != 3:
        raise ValueError("Incomplete replay")
    return {
        "frames": frames,
        "totals": results["counts"],
        "trials": results["trials_per_condition"],
        "buildings": results["frames"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--capture", action="store_true")
    args = parser.parse_args()
    if args.capture:
        data = capture()
        path = Path("active/preview.json")
        path.write_text(json.dumps(data, allow_nan=False, separators=(",", ":")) + "\n")
    else:
        path = Path("members/active/preview.json")
        if not path.is_file():
            path = AI / "reference" / "active.json"
        data = json.loads(path.read_text())
        extra = Path("members/active/robust/confirmation.json")
        if not extra.is_file():
            extra = AI / "reference" / "active-confirmation.json"
        data["confirmation"] = json.loads(extra.read_text())
        stopping = Path("members/active/robust/stopping.json")
        if not stopping.is_file():
            stopping = AI / "reference" / "active-stopping.json"
        data["stopping"] = json.loads(stopping.read_text())
        bundle("active", "active.html", data)
