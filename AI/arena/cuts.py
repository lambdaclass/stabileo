"""Two independent paths to a restrained y DOF for a pair of planar trusses."""

import warnings
from copy import copy

import numpy as np


def graph(pair):
    # Contract all laterally fixed joints to one root. A cross-plane bar has
    # nonzero y projection and therefore constrains one transverse difference.
    n = pair.n // 2
    return [
        (0 if i % n < 2 else int(i), 0 if j % n < 2 else int(j))
        for i, j in pair.ids[2 * pair.chord_count :]
    ]


def violations(edges, keep):
    """Return unanchored components and single-edge cuts, including parallel edges."""
    adj = {i: [] for edge in edges for i in edge}
    for k in keep:
        i, j = edges[k]
        adj[i].append((j, k))
        adj[j].append((i, k))
    visited = {}
    weak = []

    def dfs(i, prior):
        visited[i] = len(visited)
        low = visited[i]
        branch = {i}
        for j, k in adj[i]:
            if k == prior:
                continue
            if j in visited:
                low = min(low, visited[j])
            else:
                reach, child = dfs(j, k)
                if reach > visited[i]:
                    weak.append((int(k), child))
                low = min(low, reach)
                branch.update(child)
        return low, branch

    dfs(0, None)
    for i in adj:
        if i not in visited:
            _, component = dfs(i, None)
            weak.append((None, component))
    return weak


def subset(pair, keep):
    """Build a new spatial template with selected transverse bars in original order."""
    prefix = 2 * pair.chord_count
    if len(set(keep)) != len(keep) or any(not 0 <= k < pair.m - prefix for k in keep):
        raise ValueError("Invalid brace subset")
    ids = [*range(prefix), *(prefix + int(k) for k in sorted(keep))]
    selected = copy(pair)
    selected.m = len(ids)
    elements = {
        k: {**pair.template["elements"][j + 1], "id": k} for k, j in enumerate(ids, 1)
    }
    selected.template = {**pair.template, "elements": elements}
    for key in ("sizes", "ids", "lengths", "ends", "H"):
        setattr(selected, key, getattr(pair, key)[ids])
    return selected


def minimal(pair, cost):
    """Exact binary cut separation in a fixed ground set, without a strength claim."""
    from scipy.optimize import Bounds, LinearConstraint, OptimizeWarning, milp

    edges = graph(pair)
    vertices = {i for edge in edges for i in edge}
    if len(vertices) != pair.n - 3:
        raise ValueError("Missing a free transverse DOF")
    cuts = {frozenset([i]) for i in vertices}
    cuts.remove(frozenset([0]))
    for iteration in range(128):
        A = np.array(
            [
                [int((i in cut) != (j in cut)) for i, j in edges]
                for cut in sorted(cuts, key=lambda s: tuple(sorted(s)))
            ]
        )
        with warnings.catch_warnings():
            warnings.filterwarnings(
                "ignore",
                message="Unrecognized options detected.*threads",
                category=RuntimeWarning,
            )
            warnings.filterwarnings(
                "ignore",
                message="Unrecognized options detected.*threads",
                category=OptimizeWarning,
            )
            result = milp(
                cost,
                integrality=np.ones(len(edges)),
                bounds=Bounds(0, 1),
                constraints=LinearConstraint(A, 2, np.inf),
                options={"threads": 1, "mip_rel_gap": 0},
            )
        if not result.success or result.mip_gap > 1e-8:
            raise ValueError("Unresolved bracing LP")
        keep = np.flatnonzero(result.x > 0.5).tolist()
        weak = violations(edges, keep)
        if not weak:
            np.testing.assert_allclose(
                result.fun, sum(cost[i] for i in keep), rtol=1e-8
            )
            return keep, {
                "rounds": iteration + 1,
                "cuts": len(cuts),
                "objective": float(result.fun),
            }
        cuts.update(frozenset(nodes) for _, nodes in weak)
    raise ValueError("Cut separation did not converge")
