import json
from fractions import Fraction
from pathlib import Path

CASE = Path(__file__).parents[3] / 'engine/tests/benchmarks/maxwell_1864.json'


def free_dofs(frame):
    held = {node: kind for node, kind in frame['supports']}
    return [(n, d) for n in range(len(frame['nodes'])) for d in (0, 1)
            if not (held.get(n) == 'pinned' or (held.get(n) == 'rollerX' and d == 1))]


def equilibrium(frame):
    """Rows: free dofs; columns: bars, scaled by their length so every entry is an exact rational."""
    dofs = free_dofs(frame)
    rows = [[Fraction(0)] * len(frame['bars']) for _ in dofs]
    for k, (i, j) in enumerate(frame['bars']):
        (xi, yi), (xj, yj) = frame['nodes'][i], frame['nodes'][j]
        direction = (Fraction(xj - xi), Fraction(yj - yi))
        for r, (n, d) in enumerate(dofs):
            if n == i:
                rows[r][k] += direction[d]
            if n == j:
                rows[r][k] -= direction[d]
    return rows


def rank(rows):
    rows = [row[:] for row in rows]
    r = 0
    for c in range(len(rows[0]) if rows else 0):
        pivot = next((p for p in range(r, len(rows)) if rows[p][c] != 0), None)
        if pivot is None:
            continue
        rows[r], rows[pivot] = rows[pivot], rows[r]
        for i in range(len(rows)):
            if i != r and rows[i][c] != 0:
                f = rows[i][c] / rows[r][c]
                rows[i] = [a - f * b for a, b in zip(rows[i], rows[r])]
        r += 1
    return r


if __name__ == '__main__':
    case = json.loads(CASE.read_text())
    out = {}
    for name, frame in case['frames'].items():
        a = equilibrium(frame)
        dof, bars, r = len(a), len(frame['bars']), rank(a)
        s, m = bars - r, dof - r
        assert (s, m) == (frame['s'], frame['m']), (name, s, m)
        assert dof - bars == m - s
        out[name] = {'joints': len(frame['nodes']), 'bars': bars, 'dof': dof, 'rank': r, 's': s, 'm': m}
    (Path(__file__).parent / 'reference-results/counts.json').write_text(json.dumps(out, indent=2) + '\n')
    print(json.dumps(out))
