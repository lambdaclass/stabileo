"""Bundle per-story results and geometry for the offline model review."""

import json
from pathlib import Path

from hybrid_data import cases
from story_review import story_movements

DEMO = Path(__file__).resolve().parents[1] / "demo"


def review(row, answers, record):
    assert row["id"] == record["id"]
    model = row["model"]
    edges = list(model["elements"].values())
    assert all(e["id"] == i for i, e in enumerate(edges, 1))
    winners = {}
    for method, steps in record["traces"].items():
        finished = [tuple(s["layout"]) for s in steps if len(s["layout"]) == 3]
        best = min(finished, key=lambda s: answers[s]["drift"])
        winners[method] = {
            "layout": best,
            "stories": story_movements(model, answers[best]),
            "excess": answers[best]["drift"] / record["minimum"] - 1,
        }
    return {
        "id": row["id"],
        "nodes": [[p[k] for k in "xyz"] for p in model["nodes"].values()],
        "edges": [[e["nodeI"], e["nodeJ"]] for e in edges],
        "braces": row["stacks"],
        "before": story_movements(model, row["base"]),
        "after": winners,
        "best": record["best"],
    }


if __name__ == "__main__":
    report = json.loads(Path("metrics.json").read_text())
    traces = json.loads(Path("traces.json").read_text())
    data = [review(r, a, t) for (r, a), t in zip(cases("holdout"), traces, strict=True)]
    payload = json.dumps(
        {"data": data, "report": report}, separators=(",", ":"), allow_nan=False
    ).replace("<", r"\u003c")
    template = (DEMO / "hybrid_template.html").read_text()
    script = "\n".join(
        (DEMO / file).read_text() for file in ("frame.js", "hybrid_view.js")
    )
    Path("demo.html").write_text(
        template.replace("/*VIEW_JS*/", script).replace("STUDY_DATA", payload)
    )
