"""A four-decision design game with one paid verification per terminal visit."""

import itertools
import math

import numpy as np

# Top chord, bottom chord, web tube, then one of five mirrored web layouts.
SIZES = np.array(list(itertools.product((3, 4, 5), (3, 4, 5), (3, 4, 5))))
BRANCHES = (3, 3, 3, 5)
N = math.prod(BRANCHES)
# Nodes are contiguous by depth. A child indexes the next decision or a design.
OFFSET = (0, 1, 4, 13)
DEPTH = np.repeat(np.arange(4), (1, 3, 9, 27))
MASK = np.arange(5)[None, :] < np.array(BRANCHES)[DEPTH, None]
COUNTS = np.array([45, 15, 5, 1])[DEPTH, None] * MASK


def states(context, mass, beam):
    """Partial decisions expose only static estimates of possible completions."""
    rows = []
    for d, k in enumerate(BRANCHES):
        m = mass.reshape(-1, k, N // math.prod(BRANCHES[: d + 1]))
        b = beam.reshape(m.shape)
        lower = m.min(2) / 3000
        risk = b.min(2)
        best = np.where(b <= 1, m, 1e4).min(2) / 3000
        info = np.stack([lower, risk, b.mean(2), best], axis=2)
        rows.append(np.pad(info, ((0, 0), (0, 5 - k), (0, 0))).reshape(len(m), -1))
    return np.column_stack(
        [np.tile(context, (len(DEPTH), 1)), np.eye(4)[DEPTH], np.vstack(rows)]
    )


def search(
    mass,
    beam,
    query,
    budget,
    method,
    prior=None,
    value=None,
    noise=None,
    *,
    prune=False,
):
    """A query returns the maximum normalized demand of a single complete design."""
    if not 1 <= budget <= N:
        raise ValueError("Invalid verification budget")
    if method not in ("mass", "feedback", "uniform", "policy", "tree", "portfolio"):
        raise ValueError(method)
    if method in ("tree", "portfolio", "policy") and (prior is None or value is None):
        raise ValueError("Missing policy and value")
    if method == "uniform":
        prior = MASK / MASK.sum(1, keepdims=True)
        value = np.zeros(len(DEPTH))
    if noise is not None:
        prior = 0.75 * prior + 0.25 * noise
    visits = np.zeros(MASK.shape, dtype=int)
    earned = np.zeros(MASK.shape)
    checked = np.zeros(N, dtype=bool)
    trace = []
    error = 0.0
    incumbent = math.inf
    for step in range(budget):
        available = ~checked
        if prune:
            available &= mass < incumbent
            if not available.any():
                break
        physical = method in ("mass", "feedback") or (
            method == "portfolio" and step % 2 == 0
        )
        if physical:
            scale = math.exp(error / step) if step else 1.0
            excess = (
                np.maximum(0.0, beam * scale - 1) if method != "mass" else np.zeros(N)
            )
            idx = next(
                int(i) for i in np.lexsort((np.arange(N), mass, excess)) if available[i]
            )
        else:
            idx = 0
            for d, k in enumerate(BRANCHES):
                node = OFFSET[d] + idx
                counts = visits[node, :k]
                scores = prior[node, :k].copy()
                if method != "policy":
                    # Bootstrap unvisited subtrees with the network value.
                    if d < 3:
                        initial = value[
                            OFFSET[d + 1] + idx * k : OFFSET[d + 1] + (idx + 1) * k
                        ]
                    else:
                        initial = np.zeros(k)
                    q = (earned[node, :k] + initial) / (counts + 1)
                    scores = q + 1.5 * scores * math.sqrt(1 + counts.sum()) / (
                        1 + counts
                    )
                if prune:
                    open_actions = available.reshape(
                        -1, k, N // math.prod(BRANCHES[: d + 1])
                    )[idx].any(1)
                    scores[~open_actions] = -np.inf
                else:
                    scores[counts >= COUNTS[node, :k]] = -np.inf
                idx = idx * k + int(np.argmax(scores))
        if not available[idx]:
            raise ValueError("Repeated query")
        risk = float(query(idx))
        if not math.isfinite(risk) or risk <= 0:
            raise ValueError("Invalid response")
        if risk <= 1:
            incumbent = min(incumbent, mass[idx])
        trace.append(idx)
        checked[idx] = True
        error += math.log(risk / beam[idx])
        reward = mass.min() / mass[idx] if risk <= 1 else -min(1.0, risk - 1)
        prefix = 0
        for d, (k, action) in enumerate(
            zip(BRANCHES, np.unravel_index(idx, BRANCHES), strict=True)
        ):
            node = OFFSET[d] + prefix
            visits[node, action] += 1
            earned[node, action] += reward
            prefix = prefix * k + action
    return trace, visits, earned
