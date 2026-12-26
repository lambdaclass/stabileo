"""Search for the lightest layout with explicit Rust evidence for every decision."""

import math

import numpy as np
from duel_data import CASES, LAYOUTS, mass

DESIGNS = range(len(LAYOUTS))
TESTS = range(len(CASES))
POLICIES = ("ordered", "reuse", "end_first", "challenger", "designer", "duel")


def weights(brief):
    return np.array([mass(brief, i) for i in DESIGNS])


def status(value):
    if len(value) != 2 or not all(math.isfinite(v) and v > 0 for v in value):
        raise ValueError("Invalid solver evidence")
    if min(value) > 1:
        return "clear"
    if max(value) <= 1:
        return "rejected"
    return "unresolved"


def challenge_order(brief, policy, scores, previous):
    # These four corner cases dominated the first training examples.
    first = [12, 22, 9, 15] if brief["far"] else [9, 15, 12, 22]
    if policy in ("duel", "challenger"):
        order = np.argsort(scores, kind="stable").tolist()
    elif policy in ("end_first", "designer"):
        order = first + list(TESTS)
    else:
        order = list(TESTS)
    if previous is not None and policy != "ordered":
        order.insert(0, previous)
    return list(dict.fromkeys(order))


def try_layout(layout, order, query, log):
    # A mesh disagreement cannot prove rejection. Keep looking for a decisive fault.
    uncertain = False
    for case in order:
        value = query(layout, case)
        result = status(value)
        log.append(
            {
                "layout": layout,
                "case": case,
                "factor": float(value[0]),
                "refined": float(value[1]),
            }
        )
        if result == "rejected":
            return result, case
        uncertain |= result == "unresolved"
    return ("unresolved" if uncertain else "clear"), None


def search(brief, policy, query, designer=None, challenger=None):
    if policy not in POLICIES:
        raise ValueError("Unknown policy")
    kg = weights(brief)
    by_mass = sorted(DESIGNS, key=lambda i: (kg[i], i))
    if policy in ("designer", "duel"):
        # Get a verified upper bound, then try to beat it in increasing mass order.
        proposal = next(
            (i for i in by_mass if designer[i] >= 0.5), int(np.argmax(designer))
        )
        by_mass.remove(proposal)
        by_mass.insert(0, proposal)
    log = []
    winner = None
    first = None
    previous = None
    for i in by_mass:
        if winner is not None and kg[i] >= kg[winner]:
            continue
        order = challenge_order(
            brief, policy, None if challenger is None else challenger[i], previous
        )
        decision, failed = try_layout(i, order, query, log)
        if decision == "clear":
            if first is None:
                first = {"layout": i, "checks": len(log), "kg": float(kg[i])}
            winner = i
        elif failed is not None:
            previous = failed
    verdict = verify(brief, log, winner)
    return {
        "winner": winner,
        "kg": float(kg[winner]) if winner is not None else None,
        "verdict": verdict,
        "first": first,
        "checks": len(log),
        "log": log,
    }


def verify(brief, log, winner):
    """Check a finite catalogue claim from the ledger alone."""
    evidence = [{} for _ in DESIGNS]
    for row in log:
        i, k = row["layout"], row["case"]
        if i not in DESIGNS or k not in TESTS or k in evidence[i]:
            raise ValueError("Invalid or duplicate query")
        evidence[i][k] = status((row["factor"], row["refined"]))
    if winner is not None and (
        winner not in DESIGNS
        or len(evidence[winner]) != len(TESTS)
        or set(evidence[winner].values()) != {"clear"}
    ):
        raise ValueError("Missing winner evidence")
    kg = weights(brief)
    unknown = False
    for i in DESIGNS:
        if winner is not None and kg[i] >= kg[winner]:
            continue
        if "rejected" in evidence[i].values():
            continue
        if len(evidence[i]) != len(TESTS) or "unresolved" not in evidence[i].values():
            raise ValueError("Missing lighter-layout counterexample")
        unknown = True
    if unknown:
        return "unresolved"
    return "none" if winner is None else "minimum"
