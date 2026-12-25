"""Keep the original layout and try one extra tie, diagonal or crossed pair."""

import itertools
import json

from challenge import (
    CASES,
    PATH,
    SOLVER,
    build,
    changes,
    lower,
    member_mass,
    save,
    seed,
)
from spatial import factor, verify


def catalogue(m):
    present = {frozenset(pair) for pair in lower(m)}
    choices = []
    for a in range(2, 11):
        if frozenset((a, a + 22)) not in present:
            choices.append(((a, a + 22),))
    for i, j in itertools.combinations(range(1, 12), 2):
        pair = ((i, j + 22), (j, i + 22))
        if all(frozenset(bar) not in present for bar in pair):
            choices.extend([(pair[0],), (pair[1],), pair])
    return sorted(choices, key=lambda c: (sum(member_mass(m, p) for p in c), c))


def repair(exe, stations):
    brief, design = seed()
    base, kg = build(brief, design, stations, "gravity", ())
    # Fixed first checks came from the incumbent's missing-diagonal counterexamples.
    front = [("uplift_left", (1, 27)), ("uplift_right", (7, 33))]
    if any(edit not in changes(base) for _, edit in front):
        raise ValueError("The reference layout must contain the challenge diagonals")
    choices = catalogue(base)
    trials = []
    best = None
    for extra in choices:
        intact, mass = build(brief, design, stations, "gravity", (), additions=extra)
        if best and mass > best["kg"] + 1e-6:
            break
        tests = list(itertools.product(CASES, changes(intact)))
        records = []
        for case, edit in front + [t for t in tests if t not in front]:
            m, _ = build(brief, design, stations, case, edit, additions=extra)
            value, alerts = factor(exe, m)
            control = verify(exe, m, value)
            fine, _ = build(
                brief, design, stations, case, edit, divisions=4, additions=extra
            )
            refined, fine_alerts = factor(exe, fine)
            if (
                alerts != fine_alerts
                or abs(refined / value - 1) > 0.01
                or (value > 1) != (refined > 1)
            ):
                raise ValueError("Unresolved retrofit check")
            records.append(
                {
                    "case": case,
                    "edit": edit,
                    "factor": value,
                    "warnings": alerts,
                    "refined": refined,
                    **control,
                }
            )
            if value <= 1:
                break
        worst = min(records, key=lambda t: t["factor"])
        match = worst["factor"] > 1 and len(records) == len(tests)
        entry = {
            "extra": extra,
            "kg": mass,
            "added_kg": mass - kg,
            "solves": len(records),
            "records": records,
            "worst_checked": worst,
            "match": match,
        }
        trials.append(entry)
        if match and (not best or worst["factor"] > best["worst_checked"]["factor"]):
            best = entry
    return {
        "catalogue": len(choices),
        "trials": trials,
        "best": best,
        "eligible_for_design": False,
    }


if __name__ == "__main__":
    result = repair(SOLVER, (0, 4, 6, 10))
    save(PATH / "retrofit.json", result)
    print(
        result["catalogue"],
        len(result["trials"]),
        sum(t["solves"] for t in result["trials"]),
        json.dumps(result["best"]["worst_checked"] if result["best"] else None),
    )
