"""Read-only comparison of two synthetic Stabileo input graphs with fixed geometry."""

import argparse
import hashlib
import json
import math
from collections import Counter, defaultdict
from pathlib import Path


def canonical(value):
    return json.dumps(value, sort_keys=True, allow_nan=False, separators=(",", ":"))


def read(path):
    def unique(pairs):
        result = dict(pairs)
        if len(result) != len(pairs):
            raise ValueError("Duplicate JSON key")
        return result

    return json.loads(path.read_text(), object_pairs_hook=unique)


def digest(model):
    return hashlib.sha256(canonical(json.loads(json.dumps(model))).encode()).hexdigest()


def index(model):
    points = {}
    degree = Counter()
    members = {}
    at = defaultdict(list)
    for key, node in model["nodes"].items():
        if str(node["id"]) != str(key) or type(node["id"]) is not int:
            raise ValueError("Ambiguous joint identifier")
        p = tuple(float(node[axis]) for axis in ("x", "y", "z") if axis in node)
        if "x" not in node or "z" not in node or not all(map(math.isfinite, p)):
            raise ValueError("Unsupported coordinates")
        points[node["id"]] = p
        at[p].append(node["id"])
    if not points or len({len(p) for p in points.values()}) != 1:
        raise ValueError("Mixed or missing coordinate systems")
    for key, e in model["elements"].items():
        if (
            type(e["id"]) is not int
            or str(e["id"]) != str(key)
            or e["type"] not in ("frame", "truss")
        ):
            raise ValueError("Unsupported or ambiguous element")
        ids = e["nodeI"], e["nodeJ"]
        if any(i not in points for i in ids):
            raise ValueError("Missing endpoint")
        a, b = (points[i] for i in ids)
        edge = tuple(sorted((a, b)))
        if a == b or edge in members:
            raise ValueError("Zero length or parallel members require review")
        degree.update(ids)
        props = {k: v for k, v in e.items() if k not in ("nodeI", "nodeJ", "id")}
        # A frame's local axes and end releases depend on its ordering.
        if e["type"] == "frame":
            props["orientation"] = a == edge[0]
        members[edge] = (props, e)
    return points, at, members, degree


def context(model, points):
    if set(model) != {
        "nodes",
        "elements",
        "materials",
        "sections",
        "loads",
        "supports",
    }:
        raise ValueError("Only the six synthetic input tables are supported")

    def located(obj):
        return canonical({**obj, "nodeId": points[obj["nodeId"]]})

    if any(item["type"] != "nodal" for item in model["loads"]):
        raise ValueError("Only nodal loads are supported")
    return (
        canonical(model["materials"]),
        canonical(model["sections"]),
        sorted(located(obj["data"]) for obj in model["loads"]),
        sorted(located(obj) for obj in model["supports"].values()),
    )


def review(previous, current, approval=None):
    """An approval names a precise list of removed element IDs in the previous file."""
    points, at, before, _ = index(previous)
    now, locations, after, degree = index(current)
    if any(len(ids) != 1 for ids in at.values()) or set(at) != set(locations):
        raise ValueError("Ambiguous original geometry or moved joint")
    if context(previous, points) != context(current, now):
        raise ValueError("Loading, support or property tables changed")
    approved = set()
    if approval is not None:
        if set(approval) != {"baseline", "removed"} or approval["baseline"] != digest(
            previous
        ):
            raise ValueError("Opening approval does not match the baseline")
        approved = set(approval["removed"])
        if (
            not approved
            or len(approved) != len(approval["removed"])
            or not all(type(v) is int for v in approved)
            or not approved <= {m[1]["id"] for m in before.values()}
        ):
            raise ValueError("Unknown opening member")
    findings = []

    def report(code, edge, element, **evidence):
        findings.append(
            {"kind": code, "ends": edge, "element": element["id"], **evidence}
        )

    missing = {before[e][1]["id"] for e in before.keys() - after.keys()}
    if approved and not approved <= missing:
        raise ValueError("Approved opening is incomplete")
    for edge in sorted(before.keys() | after.keys()):
        if edge not in after:
            e = before[edge][1]
            if e["id"] in approved:
                kind = "approved_removal"
            elif approval is None:
                kind = "ask_intent"
            else:
                kind = "unlisted_removal"
            report(kind, edge, e)
        elif edge not in before:
            report("added", edge, after[edge][1])
        else:
            old, e = before[edge]
            new, changed = after[edge]
            fields = sorted(
                k for k in old.keys() | new.keys() if old.get(k) != new.get(k)
            )
            if fields:
                code = (
                    "release_changed"
                    if all(k.startswith(("release", "hinge")) for k in fields)
                    else "member_changed"
                )
                report(code, edge, changed, fields=fields, previous=e["id"])
    for p, ids in locations.items():
        if len(ids) == 1:
            continue
        loose = [i for i in ids if degree[i] == 1]
        if len(ids) != 2 or len(loose) != 1 or min(degree[i] for i in ids) < 1:
            raise ValueError("Coincident joints require manual matching")
        node = loose[0]
        edge, e = next(
            (edge, e)
            for edge, (_, e) in after.items()
            if node in (e["nodeI"], e["nodeJ"])
        )
        if e["type"] != "truss" or edge not in before:
            raise ValueError("Coincident joints outside the brace comparison")
        report(
            "split_endpoint",
            edge,
            e,
            node=node,
            coincident=next(i for i in ids if i != node),
            point=p,
        )
    return {
        "baseline": digest(previous),
        "findings": findings,
        "requires_reanalysis": bool(findings),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous", type=Path)
    parser.add_argument("current", type=Path)
    parser.add_argument("--approval", type=Path)
    args = parser.parse_args()
    try:
        result = review(
            read(args.previous),
            read(args.current),
            read(args.approval) if args.approval else None,
        )
    except (ValueError, KeyError, TypeError, AttributeError, StopIteration) as exc:
        parser.error(f"Review unresolved: {exc}")
    print(json.dumps(result, indent=2))
