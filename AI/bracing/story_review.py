"""Locate peak relative motion without proposing any design changes."""

import json
import math
from pathlib import Path

from pairs_generate import prepare


def story_movements(model, response):
    """Peak horizontal movement across each story of a generated frame."""
    elevations = {int(k): node["z"] for k, node in model["nodes"].items()}
    u = response["u"]
    peaks = {}
    for e in model["elements"].values():
        if e["sectionId"] not in (1, 4):
            continue
        a, b = e["nodeI"], e["nodeJ"]
        delta = math.dist(u[a - 1][:2], u[b - 1][:2]) * 1000
        level = elevations[b]
        if level not in peaks or delta > peaks[level]["peak_mm"]:
            peaks[level] = {"peak_mm": delta, "column_id": e["id"]}
    return [dict(story=i, **peaks[z]) for i, z in enumerate(sorted(peaks), 1)]


if __name__ == "__main__":
    row = prepare(5000)
    stories = story_movements(row["model"], row["base"])
    for s in stories:
        print(f"Story {s['story']} · column {s['column_id']} · {s['peak_mm']:.3f} mm")
    print("Solver warnings", row["base"]["warnings"])
    Path("review.json").write_text(
        json.dumps({**row, "split": "live", "stories": stories}, allow_nan=False)
    )
