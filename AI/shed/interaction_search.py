"""Rank three-way interactions using only the intact model and ten single edits."""

import json
from statistics import median

import numpy as np
from interaction_data import (
    ACTIONS,
    LAYOUTS,
    OUT,
    PAIR_MASKS,
    SINGLES,
    TEST,
    TRIPLES,
    diagonals,
    scenarios,
)


def pairs(action):
    return [
        tuple(x * y for x, y in zip(action, mask, strict=True)) for mask in PAIR_MASKS
    ]


def parts(action):
    a, b, c = action
    return [(a, 0, 0), (0, b, 0), (0, 0, c)]


def read_groups(replication=False):
    folder = OUT / "replication" if replication else OUT
    groups = []
    for j, spec in enumerate(scenarios(replication)):
        data = json.loads((folder / f"group-{j:03}.json").read_text())
        rows = {tuple(r["action"]): r for r in data["rows"]}
        if (
            spec != data["spec"]
            or len(data["rows"]) != len(ACTIONS)
            or set(rows) != set(ACTIONS)
        ):
            raise ValueError("Incomplete or wrong group")
        for r in rows.values():
            values = [r["factor"], r["seconds"], r["refined"]]
            if (
                not np.isfinite(values).all()
                or min(values) <= 0
                or len(r["shape"]) != 22
                or not np.isfinite(r["shape"]).all()
            ):
                raise ValueError("Invalid solver output")
        # Define a stress test relative to the most vulnerable single edit.
        cutoff = min(rows[a]["factor"] for a in SINGLES) / (1 + spec["margin"])
        groups.append((spec, rows, cutoff))
    return groups


def features(spec, singles, cutoff, action):
    """No pairs, triples, refined factors or test labels are inputs."""
    loss, bearing, sign = action
    flip = spec["uplift"] == "uplift_right"
    ends = diagonals(spec["layout"])[loss]
    near, far = sorted(ends, key=lambda n: n > 11)
    i, j = ((n - 1) % 22 for n in (near, far))
    x = (bearing - 1) % 22
    if flip:
        i, j, x = 10 - i, 10 - j, 10 - x
    k = spec["stiffness"]
    a = [
        (spec["span"] - 30) / 6,
        (spec["depth"] - 3.5) / 0.7,
        np.log10(k) - 3,
        sign * spec["force"] / 75,
        sign,
        i / 10,
        j / 10,
        x / 10,
        int(bearing > 11),
        int(x == i if bearing <= 11 else x == j),
        int(x == (0 if i + j < 10 else 10)),
        *[int(spec["layout"] == name) for name in LAYOUTS],
    ]
    states = []
    for code in [(0, 0, 0), *parts(action)]:
        row = singles[code]
        mode = np.array(row["shape"]).reshape(2, 11)
        if flip:
            mode = mode[:, ::-1]
        states.append([np.log(row["factor"] / cutoff), *mode.flatten()])
    return states, a


def target(spec, rows, cutoff, action):
    mode = np.array(rows[action]["shape"]).reshape(2, 11)
    if spec["uplift"] == "uplift_right":
        mode = mode[:, ::-1]
    margins = [np.log(rows[a]["factor"] / cutoff) for a in [action, *pairs(action)]]
    return [*margins, *mode.flatten()]


def frequency_table(training):
    """Count training hits by action. Transfer excludes the specified layout."""
    table = {}
    for mode in ("span", "transfer"):
        for layout in LAYOUTS:
            for uplift in ("uplift_left", "uplift_right"):
                sample = [
                    (rows, cutoff)
                    for spec, rows, cutoff in training
                    if spec["uplift"] == uplift
                    and (spec["layout"] == layout) == (mode == "span")
                ]
                if not sample:
                    raise ValueError("No training cases for frequency table")
                hits = [
                    sum(
                        rows[a]["factor"] <= c
                        and all(rows[p]["factor"] > c for p in pairs(a))
                        for rows, c in sample
                    )
                    for a in TRIPLES
                ]
                table[f"{mode}/{layout}/{uplift}"] = {
                    "groups": len(sample),
                    "hits": hits,
                }
    return table


def frequency_scores(table, spec, transfer):
    mode = "transfer" if transfer else "span"
    row = table[f"{mode}/{spec['layout']}/{spec['uplift']}"]
    return -np.array(row["hits"]) / row["groups"]


def dataset(groups, labels=True):
    inputs, actions, targets = [], [], []
    for spec, rows, cutoff in groups:
        singles = {a: rows[a] for a in SINGLES}
        for action in TRIPLES:
            x, a = features(spec, singles, cutoff, action)
            inputs.append(x)
            actions.append(a)
            if labels:
                targets.append(target(spec, rows, cutoff, action))
    values = (inputs, actions, targets) if labels else (inputs, actions)
    return tuple(np.array(v, dtype=np.float32) for v in values)


def split(groups):
    return tuple(
        [g for g in groups if (g[0]["span"] in TEST) == test] for test in (False, True)
    )


def crossing(rows, cutoff, a):
    return rows[a]["factor"] <= cutoff and rows[a]["refined"] <= cutoff


def clear(rows, cutoff, a):
    return rows[a]["factor"] > cutoff and rows[a]["refined"] > cutoff


def confirmed(rows, cutoff, action):
    return crossing(rows, cutoff, action) and all(
        clear(rows, cutoff, a) for a in pairs(action)
    )


def trace(group, order, budget=64):
    """Cache earlier checks. A crossing needs all three two-edit controls."""
    _, rows, cutoff = group
    if not all(clear(rows, cutoff, a) for a in SINGLES):
        raise ValueError("Unresolved single-edit screen")
    if sorted(order) != list(range(len(TRIPLES))):
        raise ValueError("Expected a full permutation")
    if not 0 <= budget <= len(ACTIONS) - len(SINGLES):
        raise ValueError("Invalid additional budget")
    limit = len(SINGLES) + budget
    checked = dict.fromkeys(SINGLES)
    for j in order:
        action = TRIPLES[j]
        if len(checked) == limit:
            break
        checked[action] = None
        if not crossing(rows, cutoff, action):
            continue
        for a in pairs(action):
            if a not in checked and len(checked) == limit:
                return None, list(checked)
            checked[a] = None
            if not clear(rows, cutoff, a):
                break
        else:
            return action, list(checked)
    return None, list(checked)


BUDGETS = (4, 8, 16, 32)


def metrics(groups, scores):
    scores = np.asarray(scores).reshape(len(groups), len(TRIPLES))
    if not np.isfinite(scores).all():
        raise ValueError("Invalid rank")
    hits = []
    costs = []
    details = []
    for group, values in zip(groups, scores, strict=True):
        spec, _, cutoff = group
        found, checked = trace(group, np.argsort(values, kind="stable"))
        extra = len(checked) - len(SINGLES)
        costs.append(extra)
        if found:
            hits.append(extra)
        details.append(
            {"spec": spec, "cutoff": cutoff, "found": found, "checked": checked}
        )
    return {
        "confirmed": {str(b): sum(h <= b for h in hits) for b in BUDGETS},
        "median_extra_to_hit": median(hits) if hits else None,
        "extra_until_hit_or_exhaustion": sum(costs),
    }, details
