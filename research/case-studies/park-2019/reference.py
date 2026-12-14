"""Hand statics of the tower under the wind, independent of the engine and of model.py.

From the transcribed paper data and the wind profile stated in README.md: the load resultants of
every story, the stacks worked by hand as in the 1970s (each face's chevron carries its share of the
story shear, the mast columns carry the overturning moment as a couple) and the moment components of
the two peak instants circled in the paper's Fig. 3. Writes reference-results/hand-statics.json (kN,
m, per GN m of base overturning moment). Usage: python3 -I .../reference.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
GN_M = 1e6
EXPOSURE_ALPHA = 9.5


def r(v, digits=9):
    return round(v, digits) + 0.0


def main():
    data = json.loads((HERE / "reference-results/paper-data.json").read_text())
    b = data["building"]
    height, width = b["heightM"]["value"], b["widthM"]["value"]
    stacks, per_stack, legs = b["stacks"]["value"], b["floorsPerStack"]["value"], b["legStories"]["value"]
    levels = legs + stacks * per_stack
    h, a = height / levels, width / 2

    loaded = range(legs, levels + 1)
    raw = {k: (k * h / height) ** (2 / EXPOSURE_ALPHA) * h * (0.5 if k in (legs, levels) else 1.0) for k in loaded}
    scale = GN_M / sum(raw[k] * k * h for k in loaded)
    force = {k: raw[k] * scale for k in loaded}

    def shear_above(level):
        return sum(f for k, f in force.items() if k > level)

    def moment_above(level):
        return sum(f * (k - level) * h for k, f in force.items() if k > level)

    cos_brace = a / math.hypot(a, per_stack * h)
    rows = []
    for s in range(1, stacks + 1):
        vertex = legs + (s - 1) * per_stack
        shear, moment = shear_above(vertex), moment_above(vertex)
        rows.append({
            "stack": s,
            "vertexLevel": vertex,
            "storyShear": r(shear),
            "overturning": r(moment),
            "chevronFace": r(shear / 2 / (2 * cos_brace)),
            "chevronCorner": r(shear / math.sqrt(2) / 2 / (2 * cos_brace)),
            "mastCoupleFace": r(moment / width),
            "mastCoupleCorner": r(moment / math.sqrt(2) / width),
        })

    fig3, t1, t2 = data["figure3PeakResultantGNm"], data["table1PeakOverturningGNm"], data["table2PeakLegAxialMN"]
    instants = {}
    for which, wind in (("face", 0.0), ("corner", 45.0)):
        along, across = fig3[which]["along"], fig3[which]["across"]
        angle = math.radians(wind) + math.atan2(across, along)
        scale_to_table = t1[which]["resultant"] / math.hypot(along, across)
        x, y = math.sin(angle), math.cos(angle)
        instants[which] = {
            "forceDeg": r(math.degrees(angle), 6),
            "readResultant": r(math.hypot(along, across), 6),
            "momentOnNorthSouthLegs": r(t1[which]["resultant"] * abs(y), 9),
            "momentOnEastWestLegs": r(t1[which]["resultant"] * abs(x), 9),
            "scaleToTable1": r(scale_to_table, 9),
        }
    largest = {w: max(instants[w]["momentOnNorthSouthLegs"], instants[w]["momentOnEastWestLegs"]) for w in instants}
    ratio = largest["corner"] / largest["face"]
    u = fig3["readingUncertainty"]
    reading = ratio * math.hypot(u / largest["corner"], u / largest["face"])
    paper = max(t2["corner"].values()) / max(t2["face"].values())
    rounding = paper * math.hypot(0.5 / max(t2["face"].values()), 0.05 / max(t2["corner"].values()))

    out = {
        "storyHeight": r(h),
        "baseShear": r(sum(force.values())),
        "baseMoment": r(sum(f * k * h for k, f in force.items())),
        "braceCosine": r(cos_brace),
        "stacks": rows,
        "legs": {
            "sameMomentCornerOverFace": r(math.cos(math.radians(45))),
            "note": "four legs at mid-side: a moment about one face axis loads only the two legs off that axis, so the largest leg force follows the largest moment component",
        },
        "instants": instants,
        "legRatio": {
            "statics": r(ratio),
            "paperTable2": r(paper),
            "tolerance": r(reading + rounding, 4),
            "readingPart": r(reading),
            "roundingPart": r(rounding),
        },
    }
    (HERE / "reference-results/hand-statics.json").write_text(json.dumps(out, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main()
