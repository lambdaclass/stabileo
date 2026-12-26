"""Independent direct equilibrium and compatibility for the determinate catalogue."""

import argparse
import json
import time
from itertools import islice, product

import numpy as np
from catalogue import (
    DESIGNS,
    OUTPUT,
    SIZES,
    STRESS,
    TRAVEL,
    binary,
    cohort,
    fingerprint,
    read,
    request,
)
from compare import metrics


def grid(b):
    x = np.linspace(0, b["span"], 11)
    lower = np.zeros(11)
    lower[4:7] = b["lift"]
    upper = b["depth"] + np.r_[np.linspace(0, 1.2, 6), np.linspace(0.96, 0, 5)]
    return np.column_stack((np.tile(x, 2), np.r_[lower, upper]))


def bars(mask):
    result = []
    for k in range(10):
        rising = bool(mask & 2 ** (min(k, 9 - k))) != (k >= 5)
        result.extend(
            [(k + 11, k + 12), (k, k + 1), (k, k + 12) if rising else (k + 11, k + 1)]
        )
    result.extend((k, k + 11) for k in range(11))
    return np.array(result)


def matrix(nodes, edges, roller=10):
    i, j = edges.T
    delta = nodes[j] - nodes[i]
    lengths = np.linalg.norm(delta, axis=1)
    direction = delta / lengths[:, None]
    incidence = np.eye(len(nodes))[j] - np.eye(len(nodes))[i]
    extension = (incidence[:, :, None] * direction[:, None, :]).reshape(len(edges), -1)
    free = np.delete(np.arange(2 * len(nodes)), [0, 1, 2 * roller + 1])
    return lengths, abs(incidence), extension[:, free], free


def loads(b):
    # kN applied at the roof nodes, with half-width tributaries at ends.
    gravity = -b["gravity"] * np.r_[0.5, np.ones(9), 0.5]
    uplift = b["uplift"] * np.r_[0.5, np.ones(4), 0.7, np.full(4, 0.4), 0.2]
    return np.c_[np.zeros((2, 11)), np.stack([gravity, uplift]) * b["span"] / 10]


def direct(b, weight=True, conventional=False, *, sizes=SIZES):
    """Solve every choice in batches. Only square, nonsingular compatibility matrices apply."""
    nodes = grid(b)
    applied = loads(b)
    triples = np.array(list(product(sizes, repeat=3)))
    group = np.r_[np.tile([0, 1, 2], 10), np.full(11, 2)]
    areas = triples[:, group] * 1e-6
    result = []
    for mask in range(1 if conventional else 32):
        lengths, ends, B, free = matrix(nodes, bars(mask))
        if B.shape[0] != B.shape[1]:
            raise ValueError("Requires a determinate layout")
        mass = areas * lengths * 7850
        # Extension = B u. Thus equilibrium is B.T N = f.
        inverse = np.linalg.inv(B)
        if np.max(abs(B @ inverse - np.eye(len(B)))) > 1e-10:
            raise ValueError("Unresolved compatibility matrix")
        vertical = np.broadcast_to(applied, (len(areas), 2, 22)).copy()
        if weight:
            vertical -= (mass @ ends * 0.00981 / 2)[:, None, :]
        f = np.zeros((len(areas), 2, 44))
        f[:, :, 1::2] = vertical
        axial = f[:, :, free] @ inverse
        stress = axial / areas[:, None, :] / 1000
        extensions = stress * lengths / 200000
        uz = (extensions @ inverse.T)[:, :, free % 2 == 1] * 1000
        results = np.stack([abs(stress).max(axis=2), abs(uz).max(axis=2)], axis=-1)
        result.append(np.c_[mass.sum(axis=1), results.reshape(len(areas), 4)])
    return np.vstack(result)


def permitted(rows):
    return (rows[:, 1::2].max(axis=1) <= STRESS) & (rows[:, 2::2].max(axis=1) <= TRAVEL)


def winner(rows):
    ok = permitted(rows)
    if not ok.any():
        return None
    return int(np.argmin(np.where(ok, rows[:, 0], np.inf)))


def audit(full):
    source = fingerprint()
    exe = binary()
    errors = np.zeros(5)
    elapsed = []
    feasible = 0
    count = 0
    for name, b in cohort() if full else islice(cohort(), 3):
        rust = np.array(read(OUTPUT / "catalogues" / f"{name}.json", b, source)["rows"])
        start = time.perf_counter()
        direct_rows = direct(b)
        elapsed.append(time.perf_counter() - start)
        errors = np.maximum(errors, abs(direct_rows - rust).max(axis=0))
        if (
            not np.all(errors <= 1e-6)
            or not np.array_equal(permitted(rust), permitted(direct_rows))
            or winner(rust) != winner(direct_rows)
        ):
            raise ValueError(f"Catalogue mismatch on {name}: {errors}")
        chosen = winner(direct_rows)
        if chosen is not None:
            mask, *sizes = DESIGNS[chosen]
            fresh = metrics(request(exe, "check", b, mask=mask, sizes=sizes))
            if not np.allclose(fresh, direct_rows[chosen], rtol=0, atol=1e-6):
                raise ValueError(f"Independent replay failed on {name}")
            feasible += 1
        count += 1
    result = {
        "briefs": count,
        "rows": count * len(DESIGNS),
        "winners_replayed": feasible,
        "max_absolute_error": errors.tolist(),
    }
    print(json.dumps(result, indent=2))
    print(
        f"Direct calculation median {np.median(elapsed) * 1000:.2f} ms per brief excluding I/O and final Rust checks"
    )
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--full", action="store_true")
    audit(parser.parse_args().full)
