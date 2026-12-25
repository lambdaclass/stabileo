"""Compare flat ordering and PUCT on the same forecast over a binary decision tree."""

import numpy as np


def scores(gain, peak, temperature):
    # Known purchase change, discounted for predicted overload near the limit.
    if not temperature:
        return np.where(peak <= 1, gain, -peak)
    return gain / (1 + np.exp(np.clip((peak - 1) / temperature, -40, 40)))


def tree(score, eligible, answer, budget, exploration=0.5):
    """One decision per group. Leaf reward is revealed only on the first visit.

    The forecast initializes action preferences and values from the best
    predicted descendant. A checked leaf is removed from both methods.
    """
    n = len(score)
    if n < 2 or n & (n - 1):
        raise ValueError("Expected a complete binary action space")
    valid = np.flatnonzero(eligible)
    if not len(valid):
        return []
    # Make bit zero (first edit) the first decision instead of the last.
    leaves = np.arange(n).reshape([2] * (n.bit_length() - 1)).T.ravel()
    values = np.full(2 * n, -np.inf)
    scale = max(1, float(np.max(score[valid])))
    values[n:] = np.where(eligible[leaves], score[leaves] / scale, -np.inf)
    k = n // 2
    while k:
        values[k : 2 * k] = values[2 * k : 4 * k].reshape(-1, 2).max(1)
        k //= 2
    visits = np.zeros(2 * n, dtype=int)
    total = np.zeros(2 * n)
    trace = []
    for _ in range(min(budget, len(valid))):
        i = 1
        while i < n:
            a = 2 * i
            b = a + 1
            if not np.isfinite(values[a]):
                i = b
                continue
            if not np.isfinite(values[b]):
                i = a
                continue
            prior = 1 / (1 + np.exp(np.clip(8 * (values[b] - values[a]), -40, 40)))
            bonus = exploration * np.sqrt(1 + visits[i])
            left = (total[a] + values[a] + bonus * prior) / (1 + visits[a])
            right = (total[b] + values[b] + bonus * (1 - prior)) / (1 + visits[b])
            i = a if left >= right else b
        idx = int(leaves[i - n])
        gain = answer(idx)
        trace.append(idx)
        values[i] = -np.inf
        while i > 1:
            i //= 2
            visits[i] += 1
            total[i] += gain / scale
            values[i] = max(values[2 * i], values[2 * i + 1])
    return trace


def plan(gain, peak, known, answer, budget, temperature, use_tree):
    priority = scores(gain, peak, temperature)
    eligible = (gain > 1e-6) & ~known
    if use_tree:
        return tree(priority, eligible, answer, budget)
    ids = np.flatnonzero(eligible)
    return ids[np.argsort(-priority[ids], kind="stable")[:budget]].tolist()
