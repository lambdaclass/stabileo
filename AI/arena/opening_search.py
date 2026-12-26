"""Spend a fixed number of layout checks on a verified route to a clear roof."""

import numpy as np

from .opening_model import forecast, inputs
from .rewire_search import best_first, heavy_priority, puct

ROUTES = ("heavy", "transfer", "nominal", "nominal_back", "forward", "backward", "tree")
DIRECT = ("nominal_direct", "learned_direct")
BUDGETS = (8, 16, 24, 48)


def reward(gain):
    return 1 / (1 + np.exp(-gain / 200))


def routing(view, goal, prob, gain, ask, limit, backward):
    """Lazy shortest paths. Recompute the best remaining path after each observation."""
    # Charge a small cost for each unknown, plus a penalty for predicted failure.
    cost = 5.0 - 80 * np.log(np.clip(prob.astype(float), 1e-6, 1))
    cost[0] = 0
    estimate = gain.astype(float).copy()
    estimate[~goal] = -np.inf
    n = len(cost)
    ids = []
    while len(ids) < limit:
        dist = np.full(n, np.inf)
        dist[0] = 0
        parent = np.zeros(n, int)
        for i, children in enumerate(view.children):
            if dist[i] == np.inf:
                continue
            for j in children:
                length = dist[i] + cost[j]
                if length < dist[j]:
                    dist[j] = length
                    parent[j] = i
        # A zero distance means that an entire passing path is already known.
        scores = estimate - dist
        scores[dist == 0] = -np.inf
        i = int(scores.argmax())
        if not np.isfinite(scores[i]):
            break
        unknown = []
        while i:
            if cost[i] > 0:
                unknown.append(i)
            i = int(parent[i])
        j = unknown[0 if backward else -1]
        ids.append(j)
        value = ask(j)
        cost[j] = 0 if np.isfinite(value) else np.inf
        if goal[j]:
            estimate[j] = value
    return ids


def propose(game, method, ask, limit):
    view, x = inputs(game)
    goal = game.goal
    if method == "heavy":
        return best_first(view, ask, heavy_priority(game, game.space, view), limit).ids
    if method == "transfer":
        from .rewire_eval import forecasts

        return best_first(view, ask, forecasts("guided", view)[0], limit).ids
    if method not in ROUTES + DIRECT:
        raise ValueError(method)
    if method in ("nominal", "nominal_back", "nominal_direct"):
        prob, gain = np.ones(len(x)), view.nominal
    else:
        prob, gain = forecast(x)
    if method in DIRECT:
        rank = gain + 80 * np.log(np.clip(prob, 1e-6, 1))
        ids = sorted(np.flatnonzero(goal).tolist(), key=rank.__getitem__, reverse=True)[
            :limit
        ]
        for i in ids:
            ask(i)
        return ids
    if method == "tree":
        value = np.where(goal, reward(gain), 0.0)
        for i in reversed(range(len(x))):
            for j in view.children[i]:
                value[i] = max(value[i], 0.98 * value[j])
            value[i] *= prob[i]

        def score(i):
            result = ask(i)
            if not np.isfinite(result):
                return -np.inf
            return 200 * reward(result) if goal[i] else 0.0

        return puct(view, score, 8 * value, value, limit).ids
    return routing(
        view, goal, prob, gain, ask, limit, method in ("backward", "nominal_back")
    )


def certify(space, goal, values, ids, direct=False):
    """Earliest time a checked path exists, independent of proposal order."""
    when = {j: t for t, j in enumerate(ids, 1) if np.isfinite(values[j])}
    if len(set(ids)) != len(ids) or 0 in ids:
        raise ValueError("Repeated query")
    arrival = {0: 0}
    paths = {0: [0]}
    if direct:
        for i, t in when.items():
            arrival[i] = t
            paths[i] = [i]
    else:
        for i, children in enumerate(space.children):
            if i not in arrival:
                continue
            for j in children:
                if j in when:
                    t = max(arrival[i], when[j])
                    if t < arrival.get(j, np.inf):
                        arrival[j] = t
                        paths[j] = [*paths[i], j]
    return {i: (t, paths[i]) for i, t in arrival.items() if goal[i]}


def evaluate(game, method, ask, limit):
    seen = {}

    def charge(i):
        if i in seen or i == 0 or len(seen) >= limit:
            raise ValueError("Invalid query")
        seen[i] = ask(i)
        return seen[i]

    ids = propose(game, method, charge, limit)
    if ids != list(seen):
        raise ValueError("Invalid trace")
    verified = certify(game.space, game.goal, seen, ids, method in DIRECT)
    return seen, verified
