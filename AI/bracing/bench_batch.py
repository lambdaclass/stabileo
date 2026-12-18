"""Compare process-per-solve and batched calls on identical 3D frames."""

from statistics import median
from time import perf_counter

from pairs_generate import evaluate, prepare
from plan_data import STATES, braces, simulate


def benchmark():
    times = [[], []]
    for index in (0, 15, 30, 1000, 1001, 1002):
        row = prepare(index)
        answers = {}
        for method in (index % 2, 1 - index % 2):
            start = perf_counter()
            if method:
                answers[method] = simulate(row, STATES)
            else:
                answers[method] = [
                    evaluate(row["model"], braces(row, s)) for s in STATES
                ]
            times[method].append(perf_counter() - start)
        for a, b in zip(answers[0], answers[1], strict=True):
            assert a["u"] == b["u"] and a["drift"] == b["drift"]
            assert sorted(a["warnings"]) == sorted(b["warnings"])
    for method, sec in zip(("separate", "batch"), times, strict=True):
        print(
            method,
            "median seconds per 42 layouts",
            round(median(sec), 4),
            "total",
            round(sum(sec), 4),
        )
    print("Total time ratio", round(sum(times[0]) / sum(times[1]), 2))


if __name__ == "__main__":
    benchmark()
