"""The case the engine test and the page share, from the report's transcribed data and our stated assumptions.

Writes engine/tests/benchmarks/seed_1988.json: the three lake-bed sites (depth to the hard layer, clay
velocity, layers of Fig. 4-1), the recorded spectra of Figs. 6-1 to 6-4, and the building frames we
place on them. The frames are ours (the report has no building model): three bays, storeys of equal
height, the floors' mass at the joints, columns sized for their gravity load. Both the Rust test and
the page build the soil column and the frame from these numbers.
Usage: python3 -I research/case-studies/seed-1988/model.py
"""
import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/seed_1988.json"


def main():
    paper = json.loads((HERE / "reference-results/paper-data.json").read_text())
    sites = {
        key: {
            "name": s["name"],
            "depth": s["depthM"],
            "vs": s["clayVs"],
            "layers": [[h, v] for _, h, v in s["layers"]],
        }
        for key, s in paper["sites"].items()
    }
    spectra = {key: paper["spectra"][key] for key in ("unam", "sct", "caf", "cao")}
    periods = [round(0.2 + 0.05 * k, 2) for k in range(97)]
    case = {
        "about": "Seed et al. (1987/1988), Mexico City 1985: the lake-bed soil columns and the recorded spectra from research/case-studies/seed-1988/reference-results/paper-data.json, and our building frames. Written by research/case-studies/seed-1988/model.py.",
        "soil": {
            "density": paper["soils"]["unitWeightTm3"]["value"],
            "elementHeight": 1.0,
            "damping": 0.03,
            "periods": periods,
            "depthRange": [10, 80],
            "vsRange": [40, 150],
            "sites": sites,
        },
        "frame": {
            "bays": 3,
            "bay": 6.0,
            "storeyHeight": 3.0,
            "spacing": 6.0,
            "floorMass": 1.0,
            "e": 22000.0,
            "nu": 0.2,
            "columnStress": 8000.0,
            "columnMin": 0.35,
            "columnStep": 0.05,
            "beam": [0.35, 0.7],
            "cracked": {"column": 0.7, "beam": 0.35},
            "storeys": [3, 25],
            "modes": 12,
            "damping": 0.05,
            "rule": "CQC",
        },
        "spectra": spectra,
        "defaults": {"site": "sct", "storeys": 12, "cracked": False},
        "checks": {
            "uniform": [[38, 75], [45, 64], [56, 60], [10, 150], [80, 40], [26, 70], [44, 70]],
            "storeys": [3, 6, 9, 12, 16, 20, 25],
        },
    }
    OUT.write_text(json.dumps(case, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
