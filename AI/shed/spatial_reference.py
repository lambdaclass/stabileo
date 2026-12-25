"""Dense, independent energy calculation for the circular-tube shed fixture only."""

import numpy as np

POINTS, WEIGHTS = np.polynomial.legendre.leggauss(3)


def energy(direction, length, section, material, frame):
    """Integrate squared curvature and slope in global coordinates."""
    start, rot_a, end, rot_b = np.eye(12).reshape(4, 3, 12)
    normal = np.eye(3) - np.outer(direction, direction)
    delta = end - start
    strain = direction @ delta / length
    e = material["e"] * 1000
    ea = e * section["a"]
    elastic = length * ea * np.outer(strain, strain)
    if not frame:
        return elastic, delta.T @ normal @ delta / length, ea * strain
    if section["iy"] != section["iz"] or section["j"] != 2 * section["iy"]:
        raise ValueError("Requires circular tubes")
    # The slopes at the two ends follow from rotation cross tangent.
    a = np.cross(rot_a.T, direction).T
    b = np.cross(rot_b.T, direction).T
    twist = direction @ (rot_b - rot_a)
    polar = section["j"] * np.outer(twist, twist) / length
    elastic += e / (2 * (1 + material["nu"])) * polar
    geometric = polar / section["a"]
    for point, weight in zip(POINTS, WEIGHTS, strict=True):
        x = (1 + point) / 2
        slope = (
            6 * x * (1 - x) * normal @ delta / length
            + (1 - 4 * x + 3 * x * x) * a
            + (3 * x * x - 2 * x) * b
        )
        bend = (
            6 * (1 - 2 * x) * normal @ delta / length
            + (6 * x - 4) * a
            + (6 * x - 2) * b
        ) / length
        elastic += weight * length / 2 * e * section["iy"] * (bend.T @ bend)
        geometric += weight * length / 2 * (slope.T @ slope)
    return elastic, geometric, ea * strain


def dense(model):
    """Solve the preload and first positive buckling factor with no Rust inputs beyond the model."""
    if model.get("connectors"):
        raise ValueError("Dense reference requires direct supports")
    coords = np.array([[node[k] for k in "xyz"] for node in model["nodes"].values()])
    n = 6 * len(coords)
    elastic = np.zeros((n, n))
    geometric = np.zeros_like(elastic)
    load = np.zeros(n)
    fixed = np.zeros(n, dtype=bool)
    for s in model["supports"].values():
        i = 6 * (s["nodeId"] - 1)
        fixed[i : i + 6] = [s[k] for k in ("rx", "ry", "rz", "rrx", "rry", "rrz")]
        if "ky" in s:
            if s["ry"] or not np.isfinite(s["ky"]) or s["ky"] <= 0:
                raise ValueError("Expected a positive spring on a free y direction")
            elastic[i + 1, i + 1] += s["ky"]
    for item in model["loads"]:
        d = item["data"]
        i = 6 * (d["nodeId"] - 1)
        load[i : i + 6] += [d[k] for k in ("fx", "fy", "fz", "mx", "my", "mz")]
    terms = []
    for member in model["elements"].values():
        i, j = member["nodeI"] - 1, member["nodeJ"] - 1
        dofs = np.r_[6 * i : 6 * i + 6, 6 * j : 6 * j + 6]
        delta = coords[j] - coords[i]
        length = np.linalg.norm(delta)
        k, g, axial = energy(
            delta / length,
            length,
            model["sections"][member["sectionId"]],
            model["materials"][member["materialId"]],
            member["type"] == "frame",
        )
        elastic[np.ix_(dofs, dofs)] += k
        terms.append((dofs, g, axial))
    free = np.flatnonzero(~fixed)
    selection = np.ix_(free, free)
    k = elastic[selection]
    u = np.zeros(n)
    u[free] = np.linalg.solve(k, load[free])
    for dofs, g, axial in terms:
        geometric[np.ix_(dofs, dofs)] += g * (axial @ u[dofs])
    # Largest positive reciprocal eigenvalue gives the first critical multiplier.
    lower = np.linalg.cholesky(k)
    left = np.linalg.solve(lower, -geometric[selection])
    symmetric = np.linalg.solve(lower, left.T)
    largest = np.linalg.eigvalsh((symmetric + symmetric.T) / 2)[-1]
    if not np.isfinite(largest) or largest <= 0:
        raise ValueError("No positive reference multiplier")
    return 1 / float(largest), u.reshape(-1, 6)[:, :3]
