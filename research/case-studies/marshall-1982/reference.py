"""Hand statics of the walkway hangers, independent of the engine and of model.py.

Each stringer span is simply supported (the report's code check, Section 9.3.1), so a box beam
receives half of each adjacent span on each side. A box beam is a simple beam on its two supporting
rods: the stringer reactions act at the stringers, the as-built lower rods at their own holes.
Writes reference-results/hand-statics.json (kN). Usage: python3 -I .../reference.py
"""
import json
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
LB = 0.0044482216152605


def main():
    data = json.loads((HERE / "reference-results/report-data.json").read_text())
    g = data["geometry"]
    feet = g["columnLinesFt"]["value"]
    spans = [feet[i + 1] - feet[i] for i in range(4)]
    a = g["stringerSpacingIn"]["value"] / 2
    half = g["boxBeamLengthIn"]["value"] / 2
    b = half - g["upperRodFromEndIn"]["value"]
    c = half - g["lowerRodFromEndIn"]["value"]
    w, d, live, occ = data["spanWeightsLb"], data["designLoadsLb"], data["upperBoundLiveLb"], data["occupancy"]
    crowd = [100 * occ["bodyWeightLb"] / 2 * s / sum(spans) for s in spans]
    sym = lambda xs: {"E": [x / 2 for x in xs], "W": [x / 2 for x in xs]}
    cases = {
        "deadMeasured": {"fourth": sym(w["fourth"]), "second": sym(w["second"])},
        "liveNight": {f: {"E": live[f]["east"], "W": live[f]["west"]} for f in ("fourth", "second")},
        "deadNominal": {f: sym(d[f]["dead"]) for f in ("fourth", "second")},
        "liveDesign": {f: sym(d[f]["live"]) for f in ("fourth", "second")},
        "crowd100": {f: sym(crowd) for f in ("fourth", "second")},
    }

    def lever(p_e, p_w, at, support):
        """Reaction on the east support of a simple beam with supports at ±support and loads at ±at."""
        return (p_e * (support + at) + p_w * (support - at)) / (2 * support)

    out = {}
    for name, loads in cases.items():
        result = {"asBuilt": {}, "original": {}}
        for k, line in enumerate((8, 9, 10), start=1):
            p = {f: {s: (loads[f][s][k - 1] + loads[f][s][k]) / 2 for s in "EW"} for f in ("fourth", "second")}
            for detail, support in (("asBuilt", c), ("original", b)):
                q = {"E": lever(p["second"]["E"], p["second"]["W"], a, support), "W": lever(p["second"]["W"], p["second"]["E"], a, support)}
                own = {"E": lever(p["fourth"]["E"], p["fourth"]["W"], a, b), "W": lever(p["fourth"]["W"], p["fourth"]["E"], a, b)}
                for s, o in (("E", "W"), ("W", "E")):
                    if detail == "asBuilt":
                        upper = own[s] + lever(q[s], q[o], c, b)
                        fourth = upper
                    else:
                        upper = own[s] + q[s]
                        fourth = upper - q[s]
                    result[detail][f"{line}U{s}"] = round(fourth * LB, 9)
                    result[detail][f"{line}L{s}"] = round(q[s] * LB, 9)
                    result[detail][f"rod{line}{s}"] = round(upper * LB, 9)
        total = sum(sum(loads[f][s]) for f in loads for s in "EW") * LB
        result["total"] = round(total, 9)
        out[name] = result
    (HERE / "reference-results/hand-statics.json").write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
