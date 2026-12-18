"""Bundle held-out examples for local inspection, with no dependencies at viewing time."""

import itertools
import json
from pathlib import Path

root = Path.cwd()
ranks = {r["id"]: r["order"] for r in json.loads((root / "ranking.json").read_text())}
data = []
for line in (root / "frames.jsonl").open():
    r = json.loads(line)
    if r["id"] not in ranks:
        continue
    nodes = [[p[k] for k in "xyz"] for p in r["model"]["nodes"].values()]
    edges = [[e["nodeI"], e["nodeJ"]] for e in r["model"]["elements"].values()]
    data.append(
        {
            "id": r["id"],
            "plan": r["layout"],
            "nodes": nodes,
            "edges": edges,
            "braces": r["stacks"],
            "base": r["base"]["drift"],
            "y": [o["drift"] for o in r["results"]],
            "order": ranks[r["id"]],
        }
    )
assert len(data) == len(ranks) == 216
payload = json.dumps(
    {"data": data, "pairs": list(itertools.combinations(range(6), 2))},
    separators=(",", ":"),
    allow_nan=False,
).replace("<", r"\u003c")
template = Path(__file__).with_name("pairs_template.html").read_text()
view = Path(__file__).with_name("view.js").read_text()
html = template.replace("/*VIEW_JS*/", view).replace("STUDY_DATA", payload)
(root / "demo.html").write_text(html)
