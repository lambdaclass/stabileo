"""Rebuild every challenge independently, check preloads and double the chord mesh."""

import json
from concurrent.futures import ThreadPoolExecutor

from challenge import PATH, SOLVER, build, save, seed
from spatial import factor, verify


def audit(exe, rows):
    brief, design = seed()

    def check(job):
        stations, t = job
        args = brief, design, stations, t["case"], tuple(t["edit"])
        m, _ = build(*args)
        control = verify(exe, m, t["factor"])
        fine, _ = build(*args, divisions=4)
        refined, alerts = factor(exe, fine)
        if alerts != t["warnings"]:
            raise ValueError("Mesh change affected warnings")
        return {"case": t["case"], "edit": t["edit"], "refined": refined, **control}

    result = []
    with ThreadPoolExecutor(max_workers=2) as pool:
        for row in rows:
            cases = list(
                pool.map(check, [(tuple(row["stations"]), t) for t in row["trials"]])
            )
            result.append({"stations": row["stations"], "trials": cases})
            print(len(result), min(t["refined"] for t in cases), flush=True)
    return result


if __name__ == "__main__":
    save(
        PATH / "audit.json",
        audit(SOLVER, json.loads((PATH / "cases.json").read_text())),
    )
