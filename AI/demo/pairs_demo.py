"""Bundle the paired study or the three-step planner as a standalone local page."""

import argparse
import itertools
import json
from pathlib import Path


def bundle(planner):
    source = Path("plans.jsonl" if planner else "frames.jsonl")
    records = json.loads(Path("paths.json" if planner else "ranking.json").read_text())
    held = {r["id"]: r for r in records}
    data = []
    with source.open() as f:
        for line in f:
            r = json.loads(line)
            if r["id"] not in held:
                continue
            model = r["model"]
            nodes = [[p[k] for k in "xyz"] for p in model["nodes"].values()]
            edges = [[e["nodeI"], e["nodeJ"]] for e in model["elements"].values()]
            item = {
                **held[r["id"]],
                "plan": r["layout"],
                "nodes": nodes,
                "edges": edges,
                "braces": r["stacks"],
                "base": r["base"]["drift"],
            }
            if not planner:
                item["y"] = [o["drift"] for o in r["results"]]
            data.append(item)
    assert len(data) == len(held) == (120 if planner else 216)
    payload = json.dumps(
        {
            "data": data,
            "planner": planner,
            "pairs": list(itertools.combinations(range(6), 2)),
        },
        separators=(",", ":"),
        allow_nan=False,
    ).replace("<", r"\u003c")
    template = Path(__file__).with_name("pairs_template.html").read_text()
    view = "\n".join(
        Path(__file__).with_name(name).read_text() for name in ("frame.js", "view.js")
    )
    html = template.replace("/*VIEW_JS*/", view).replace("STUDY_DATA", payload)
    Path("demo.html").write_text(html)


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--planner", action="store_true")
    bundle(args.parse_args().planner)
