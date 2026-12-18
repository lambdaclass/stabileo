"""Replay two independent edits while preserving the opening in a synthetic fixture."""

import math
from copy import deepcopy
from pathlib import Path

from member_bundle import AI, bundle
from revision import read, review


def solve_fixture(model, beam, loose=None):
    from generate import check_response, invoke

    try:
        response = invoke("--3d", model)
    except RuntimeError as error:
        if loose is None or f"mechanism at nodes [{loose}]" not in str(error):
            raise
        return {"mechanism": loose}
    if loose is not None:
        raise ValueError("Unexpected solution with disconnected brace")
    _, warnings = check_response(model, response)
    movement, joint = max(
        (math.hypot(v["ux"], v["uy"]) * 1000, v["nodeId"])
        for v in response["displacements"]
    )
    (force,) = (f for f in response["elementForces"] if f["elementId"] == beam)
    if force["releaseMyEnd"] != bool(model["elements"][beam].get("releaseMyEnd")):
        raise ValueError("Release mismatch")
    if force["releaseMyEnd"] and abs(force["myEnd"]) > 1e-7:
        raise ValueError("Nonzero moment on released axis")
    return {
        "peakMm": round(movement, 6),
        "joint": joint,
        "moment": round(force["myEnd"], 6) or 0,
        "warnings": sorted({d.get("phase", d["code"]) for d in warnings}),
    }


def capture(base, changed, approval):
    changes = review(base, changed, approval)["findings"]
    (split,) = (f for f in changes if f["kind"] == "split_endpoint")
    (release,) = (f for f in changes if f["kind"] == "release_changed")
    if release["fields"] != ["releaseMyEnd"] or len(approval["removed"]) != 2:
        raise ValueError("Unsupported revision fixture")
    beam, brace = release["element"], split["element"]
    loose, joint = split["node"], split["coincident"]
    states = []
    for reconnect, restore in [
        (False, False),
        (True, False),
        (False, True),
        (True, True),
    ]:
        model = deepcopy(changed)
        if reconnect:
            if model["elements"][brace]["nodeJ"] != loose:
                raise ValueError("Unexpected split")
            model["elements"][brace]["nodeJ"] = joint
            del model["nodes"][loose]
        if restore:
            del model["elements"][beam]["releaseMyEnd"]

        def findings(intent, model=model):
            result = review(base, model, intent)
            if not result["requires_reanalysis"]:
                raise ValueError("Opening must invalidate previous results")
            return sorted(f["kind"] for f in result["findings"])

        states.append(
            {
                "logged": findings(approval),
                "unlogged": findings(None),
                "result": solve_fixture(model, beam, None if reconnect else loose),
            }
        )
    nodes = {k: [n[a] for a in "xyz"] for k, n in changed["nodes"].items()}
    levels = sorted({p[2] for p in nodes.values()})

    def line(element):
        a, b = element["nodeI"], element["nodeJ"]
        return [a, b, levels.index(max(nodes[a][2], nodes[b][2]))]

    def edges(kind):
        return [line(e) for e in changed["elements"].values() if e["type"] == kind]

    features = []
    for element in (brace, beam, *approval["removed"]):
        a, b, story = line(changed["elements"].get(element, base["elements"][element]))
        features.append({"id": element, "ends": [a, b], "story": story})
    return {
        "nodes": {k: [round(v, 6) for v in p] for k, p in nodes.items()},
        "members": edges("frame"),
        "braces": edges("truss"),
        "gaps": features,
        "loose": loose,
        "joint": joint,
        "baseline": solve_fixture(base, beam),
        "states": states,
    }


if __name__ == "__main__":
    path = Path("revisions/preview.json")
    bundle(
        "revision",
        "revision.html",
        read(path if path.exists() else AI / "reference" / "revision.json"),
    )
