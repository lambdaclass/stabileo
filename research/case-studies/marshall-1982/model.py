"""Writes engine/tests/benchmarks/marshall_1982.json, the walkway model the native test and the page share.

Geometry, loads and capacities come from reference-results/report-data.json (transcribed from
NBS BSS 143). Usage: python3 -I research/case-studies/marshall-1982/model.py
"""
import json
import math
import pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / "engine/tests/benchmarks/marshall_1982.json"
FT, IN, LB = 0.3048, 0.0254, 0.0044482216152605
KIP = 1000 * LB
KSI_TO_MPA = 6.894757293168361


def r(v, digits=9):
    return round(v, digits) + 0.0


def box_section(d, bf, tw, tf):
    """Two channels toe to toe, as thin rectangles (fillets ignored), in inches."""
    width = 2 * bf
    flange = (bf - tw) * tf
    area = 2 * (d * tw + 2 * flange)
    iy = 2 * (tw * d ** 3 / 12 + 2 * ((bf - tw) * tf ** 3 / 12 + flange * (d / 2 - tf / 2) ** 2))
    iz = 2 * (d * tw ** 3 / 12 + d * tw * (width / 2 - tw / 2) ** 2) + 4 * (tf * (bf - tw) ** 3 / 12 + flange * ((bf - tw) / 2) ** 2)
    enclosed = (d - tf) * (width - tw)
    j = 4 * enclosed ** 2 / (2 * (d - tf) / tw + 2 * (width - tw) / tf)
    return area, iy, iz, j


def main():
    data = json.loads((HERE / "reference-results/report-data.json").read_text())
    g = data["geometry"]
    lines = [v * FT for v in g["columnLinesFt"]["value"]]
    spans = [lines[i + 1] - lines[i] for i in range(4)]
    stringer_y = g["stringerSpacingIn"]["value"] / 2 * IN
    half_box = g["boxBeamLengthIn"]["value"] / 2
    outer_y = (half_box - g["upperRodFromEndIn"]["value"]) * IN
    inner_y = (half_box - g["lowerRodFromEndIn"]["value"]) * IN
    floor = g["atriumFloorFt"]["value"]
    depth = g["boxBeamDepthIn"]["value"] / 12
    level = {f: (g["boxBeamTopFt"][f] - depth / 2 - floor) * FT for f in ("second", "fourth")}
    roof = (g["rodTopFt"]["value"] - floor) * FT
    side_sign = {"E": -1, "W": 1}

    nodes, elements = [], []

    def node(x, y, z):
        nodes.append([len(nodes) + 1, r(x), r(y), r(z)])
        return len(nodes)

    def element(role, i, j):
        elements.append([len(elements) + 1, role, i, j])
        return len(elements)

    box, stringer_nodes, joint_start, joint_end = {}, {}, [], []
    supports = []
    for f, tag in (("second", "L"), ("fourth", "U")):
        z = level[f]
        for k, line in enumerate((8, 9, 10), start=1):
            x = lines[k]
            ids = {}
            for s in ("E", "W"):
                ids[(s, "outer")] = node(x, side_sign[s] * outer_y, z)
                ids[(s, "inner")] = node(x, side_sign[s] * inner_y, z)
                ids[(s, "stringer")] = node(x, side_sign[s] * stringer_y, z)
            box[(tag, line)] = ids
            order = [ids[("E", "outer")], ids[("E", "inner")], ids[("E", "stringer")], ids[("W", "stringer")], ids[("W", "inner")], ids[("W", "outer")]]
            for a, b in zip(order, order[1:]):
                element("boxBeam", a, b)
        for s in ("E", "W"):
            y = side_sign[s] * stringer_y
            ends = [node(lines[0], y, z)] + [box[(tag, line)][(s, "stringer")] for line in (8, 9, 10)] + [node(lines[4], y, z)]
            supports.append([ends[0], True, True, True, True, False, False])
            supports.append([ends[-1], False, True, True, True, False, False])
            chain = []
            for span in range(4):
                points = [ends[span]] + [node(lines[span] + q * spans[span] / 4, y, z) for q in (1, 2, 3)] + [ends[span + 1]]
                chain.append(points)
                ids = [element("stringer", a, b) for a, b in zip(points, points[1:])]
                if span > 0:
                    joint_start.append(ids[0])
                if span < 3:
                    joint_end.append(ids[-1])
            stringer_nodes[(tag, s)] = chain
        for span in range(4):
            for q in (1, 2, 3):
                element("crossBeam", stringer_nodes[(tag, "E")][span][q], stringer_nodes[(tag, "W")][span][q])
        for span, q in ((0, 0), (3, 4)):
            element("crossBeam", stringer_nodes[(tag, "E")][span][q], stringer_nodes[(tag, "W")][span][q])

    connections = []
    for line in (8, 9, 10):
        for s in ("E", "W"):
            top = node(lines[(8, 9, 10).index(line) + 1], side_sign[s] * outer_y, roof)
            supports.append([top, True, True, True, False, False, False])
            u, l = box[("U", line)], box[("L", line)]
            upper = element("upperRod", top, u[(s, "outer")])
            as_built = element("lowerRodAsBuilt", u[(s, "inner")], l[(s, "inner")])
            original = element("lowerRodOriginal", u[(s, "outer")], l[(s, "outer")])
            connections.append({"id": f"{line}U{s}", "floor": "fourth", "line": line, "side": s, "upperRod": upper, "lowerRodAsBuilt": as_built, "lowerRodOriginal": original})
            connections.append({"id": f"{line}L{s}", "floor": "second", "line": line, "side": s, "lowerRodAsBuilt": as_built, "lowerRodOriginal": original})
    connections.sort(key=lambda c: (c["floor"] != "fourth", c["line"], c["side"]))

    def span_loads(per_span):
        """{(tag, side): [lb per span]} on each stringer, uniform, lumped at the quarter points."""
        out = {}
        for (tag, s), values in per_span.items():
            for span, w in enumerate(values):
                for q, share in enumerate((0.125, 0.25, 0.25, 0.25, 0.125)):
                    n = stringer_nodes[(tag, s)][span][q]
                    out[n] = out.get(n, 0.0) + share * w * LB
        return [[n, r(-v, 12)] for n, v in sorted(out.items()) if v != 0]

    half = lambda xs: [x / 2 for x in xs]
    weights, design, live = data["spanWeightsLb"], data["designLoadsLb"], data["upperBoundLiveLb"]
    occ = data["occupancy"]
    total_length = sum(spans)
    crowd = [100 * occ["bodyWeightLb"] / 2 * L / total_length for L in spans]
    load_cases = {
        "deadMeasured": span_loads({(t, s): half(weights[f]) for f, t in (("second", "L"), ("fourth", "U")) for s in "EW"}),
        "liveNight": span_loads({(t, s): live[f]["east" if s == "E" else "west"] for f, t in (("second", "L"), ("fourth", "U")) for s in "EW"}),
        "deadNominal": span_loads({(t, s): half(design[f]["dead"]) for f, t in (("second", "L"), ("fourth", "U")) for s in "EW"}),
        "liveDesign": span_loads({(t, s): half(design[f]["live"]) for f, t in (("second", "L"), ("fourth", "U")) for s in "EW"}),
        "crowd100": span_loads({(t, s): half(crowd) for t in "LU" for s in "EW"}),
    }

    ch = g["channel"]
    a_box, iy_box, iz_box, j_box = box_section(ch["d"], ch["bf"], ch["tw"], 0.311)
    rod_d = g["rodDiameterIn"]["value"]
    rod_a, rod_i = math.pi * rod_d ** 2 / 4, math.pi * rod_d ** 4 / 64
    in2, in4 = IN ** 2, IN ** 4
    sections = {
        "stringer": {"id": 1, "name": "W16x26", "a": r(7.68 * in2, 12), "iy": r(301 * in4, 14), "iz": r(9.59 * in4, 14), "j": r(0.262 * in4, 14)},
        "boxBeam": {"id": 2, "name": "2 MC8x8.5", "a": r(a_box * in2, 12), "iy": r(iy_box * in4, 14), "iz": r(iz_box * in4, 14), "j": r(j_box * in4, 14)},
        "rod": {"id": 3, "name": "1 1/4 in rod", "a": r(rod_a * in2, 12), "iy": r(rod_i * in4, 14), "iz": r(rod_i * in4, 14), "j": r(2 * rod_i * in4, 14)},
        "crossBeam": {"id": 4, "name": "W8x10", "a": r(2.96 * in2, 12), "iy": r(30.8 * in4, 14), "iz": r(2.09 * in4, 14), "j": r(0.0426 * in4, 14)},
    }
    case = {
        "id": "marshall-1982",
        "about": "Second and fourth floor walkways of the Kansas City Hyatt Regency (NBS BSS 143), generated by research/case-studies/marshall-1982/model.py from reference-results/report-data.json. x north from column line 7, y west, z up from the atrium floor; m, kN, MPa.",
        "units": {"ft": FT, "in": IN, "lb": LB, "kip": KIP},
        "material": {"e": r(29000 * KSI_TO_MPA, 6), "nu": 0.3},
        "sections": sections,
        "roles": {"stringer": "stringer", "boxBeam": "boxBeam", "upperRod": "rod", "lowerRodAsBuilt": "rod", "lowerRodOriginal": "rod", "crossBeam": "crossBeam"},
        "nodes": nodes,
        "elements": elements,
        "joints": {"start": joint_start, "end": joint_end},
        "supports": supports,
        "connections": connections,
        "loadCases": load_cases,
        "report": {
            "capacityKip": data["capacityKip"],
            "codeKip": data["codeKip"],
            "table96Lb": data["table96Lb"]["total"],
            "people": occ["people"],
            "bodyWeightLb": occ["bodyWeightLb"],
            "deckAreaFt2": r(2 * g["clearWidthFt"]["value"] * (g["columnLinesFt"]["value"][-1] - g["columnLinesFt"]["value"][0]), 6),
        },
    }
    OUT.write_text(json.dumps(case, indent=1, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
