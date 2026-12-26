"""Member features and a beam approximation for two-row planar trusses."""

import numpy as np
from catalogue import STRESS
from learning_data import CASES
from tubes import AREA, resistance


def features(candidate):
    """Line graph, with a simply supported beam approximation at each panel."""
    graph = candidate["graph"]
    xy = np.array([[n["x"], n["z"]] for n in graph["nodes"]])
    edges = np.array([[e["nodeI"], e["nodeJ"]] for e in graph["elements"]]) - 1
    a, b = xy[edges].transpose(1, 0, 2)
    length = np.linalg.norm(b - a, axis=1)
    x = (a[:, 0] + b[:, 0]) / 2
    span = xy[:, 0].max()
    sections = np.array([s["a"] for s in graph["sections"]]) * 1e6
    tube = np.abs(sections[:, None] - AREA).argmin(1)
    np.testing.assert_allclose(AREA[tube], sections)
    compression = resistance(length, tube)
    # Two equal rows of joints with the lower chord first.
    c = len(xy) // 2
    roller = next(s["nodeId"] - 1 for s in graph["supports"] if s["type"] == "rollerX")
    support = xy[roller, 0]
    top = (edges >= c).all(1)
    bottom = (edges < c).all(1)
    diag = ~(top | bottom) & (a[:, 0] != b[:, 0])
    depth = np.interp(x, xy[:c, 0], xy[c:, 1] - xy[:c, 1])
    panel = np.floor(x * (c - 1) / span).astype(int)
    count = np.bincount(panel[diag], minlength=c)[panel].clip(min=1)
    slope = (b[:, 1] - a[:, 1]) * np.sign(b[:, 0] - a[:, 0]) / length
    columns = [
        x / span,
        depth / 4,
        length / 5,
        slope,
        top,
        bottom,
        diag,
        sections / 2000,
        compression / 200,
        count / 2,
    ]
    risk = 0.0
    for name in CASES:
        p = np.array([l["data"]["fz"] for l in candidate["loads"][name]])
        left = -p @ (1 - xy[:, 0] / support)
        right = -p.sum() - left
        arm = x[:, None] - xy[:, 0]
        moment = left * x + arm.clip(min=0) @ p + right * np.maximum(x - support, 0)
        shear = left + (arm > 0) @ p + right * (x > support)
        force = moment / depth * (bottom.astype(float) - top)
        force[diag] = -shear[diag] / (slope[diag] * count[diag])
        ratio = np.maximum(
            abs(force) * 1000 / (STRESS * sections), -force / compression
        )
        risk = max(risk, float(ratio.max()))
        columns.extend([moment / 1000, shear / 200, ratio, p[edges].sum(1) / 50])
    incidence = np.eye(len(xy))[edges].sum(1)
    adjacency = incidence @ incidence.T
    np.fill_diagonal(adjacency, 0)
    adjacency /= adjacency.sum(1, keepdims=True)
    return np.column_stack(columns), adjacency, risk
