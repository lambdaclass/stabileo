import math


def jacobi(A):
    A = [row[:] for row in A]
    n = len(A)
    for _ in range(200):
        off = max(abs(A[i][j]) for i in range(n) for j in range(n) if i != j)
        if off < 1e-14 * max(abs(A[i][i]) for i in range(n)):
            break
        for i in range(n):
            for j in range(i + 1, n):
                if abs(A[i][j]) < 1e-300:
                    continue
                theta = (A[j][j] - A[i][i]) / (2 * A[i][j])
                t = math.copysign(1, theta) / (abs(theta) + math.sqrt(theta * theta + 1))
                c = 1 / math.sqrt(t * t + 1)
                s = t * c
                for r in range(n):
                    A[i][r], A[j][r] = c * A[i][r] - s * A[j][r], s * A[i][r] + c * A[j][r]
                for r in range(n):
                    A[r][i], A[r][j] = c * A[r][i] - s * A[r][j], s * A[r][i] + c * A[r][j]
    return sorted(A[i][i] for i in range(n))


def frequencies(case):
    """Undamped frequencies (Hz) of the 11-DOF shear-beam stick model as we read Tables I-II: horizontal
    displacements of the base and nine nodes plus one rocking rotation shared by every node."""
    solver = case['solver']
    G = solver['materials']['1']['e'] * 1e6 / (2 * (1 + solver['materials']['1']['nu'])) / 1e3
    nodes = {int(k): v for k, v in solver['nodes'].items()}
    index = {100: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9}
    base_of = {}
    n = 11
    K = [[0.0] * n for _ in range(n)]
    M = [0.0] * n
    for e in solver['elements'].values():
        sec = solver['sections'][str(e['sectionId'])]
        if 'asY' not in sec:
            continue
        i, j = base_of.get(e['nodeI'], e['nodeI']), e['nodeJ']
        L = nodes[e['nodeJ']]['z'] - nodes[e['nodeI']]['z']
        k = G * sec['asY'] / L
        v = [0.0] * n
        v[index[j]] += 1
        v[index[i]] -= 1
        v[10] -= L
        for a in range(n):
            for b in range(n):
                K[a][b] += k * v[a] * v[b]
    support = solver['supports']['1']
    K[0][0] += support['kx']
    K[10][10] += support['kz']
    for m in solver['masses']['nodal']:
        M[index[m['nodeId']]] += m['massX']
        M[10] += m['iy']
    scaled = [[K[a][b] / math.sqrt(M[a] * M[b]) for b in range(n)] for a in range(n)]
    return [math.sqrt(w) / (2 * math.pi) for w in jacobi(scaled)]
