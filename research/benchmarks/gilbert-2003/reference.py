# -*- coding: utf-8 -*-
import json
import math
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/gilbert_2003.json'


def potential_bars(divisions):
    # Grid of (2d + 1) x (2d + 1) nodes over [0, 2] x [-1, 1]; a bar joins two nodes unless it passes
    # through a third, i.e. its offset (di, dj) is primitive. Each primitive offset with di > 0, or
    # di = 0 and dj > 0, fits (n - |di|)(n - |dj|) times.
    n = 2 * divisions + 1
    total = 0
    for di in range(0, n):
        for dj in range(-(n - 1), n):
            if di == 0 and dj <= 0:
                continue
            if math.gcd(di, abs(dj)) != 1:
                continue
            total += (n - di) * (n - abs(dj))
    return total


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    out = {
        'leastVolume': 1 + math.pi / 2,
        'potentialBars': {str(d): potential_bars(d) for d in case['divisions']},
    }
    (Path(__file__).parent / 'reference-results/ground_structures.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
