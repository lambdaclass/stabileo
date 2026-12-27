/** The parts of the OpenSeesPy script that are the same for every model. */
export const SCRIPT_BODY = {
  head: `"""Independent check of a Stabileo model with OpenSees.

    pip install openseespy
    python this_file.py

Solves the model below with OpenSees and prints, for each load case and combination,
the largest difference with Stabileo's displacements and reactions.
Units: kN, m, kPa. Written by Stabileo (https://stabileo.com).
"""
import json
import sys

import openseespy.opensees as ops
`,
  code: `
RIGID = 1e7
# A released torsion keeps this part of the member's stiffness: free at both ends, it would spin and leave no solution.
FAINT = 1e-9


def build():
    """The structure, the node each member load acts on, and the released member ends tied to each joint."""
    ops.wipe()
    ops.model('basic', '-ndm', 3, '-ndf', 6)
    for tag, xyz in NODES.items():
        ops.node(tag, *xyz)
    tied = {}
    count = {'node': max(NODES), 'tag': max([0, *MEMBERS])}

    def new(kind):
        count[kind] += 1
        return count[kind]

    def spring(node_i, node_j, stiffness, *orient):
        dirs = [d + 1 for d in range(6) if stiffness[d] > 0]
        mats = []
        for d in dirs:
            mats.append(new('tag'))
            ops.uniaxialMaterial('Elastic', mats[-1], stiffness[d - 1])
        if dirs:
            ops.element('zeroLength', new('tag'), node_i, node_j, '-mat', *mats, '-dir', *dirs, *orient)

    for tag, (held, springs) in SUPPORTS.items():
        ops.fix(tag, *held)
        if any(k > 0 for k in springs):
            ground = new('node')
            ops.node(ground, *NODES[tag])
            ops.fix(ground, 1, 1, 1, 1, 1, 1)
            spring(ground, tag, springs)

    sections = {}
    for corners, E, nu, thickness in SHELLS.values():
        if (E, nu, thickness) not in sections:
            sections[E, nu, thickness] = new('tag')
            ops.section('ElasticMembranePlateSection', sections[E, nu, thickness], E, nu, thickness, 0.0)
        ops.element('ShellMITC4' if len(corners) == 4 else 'ShellDKGT', new('tag'), *corners, sections[E, nu, thickness])

    for node, master in RIGID_LINKS:
        ops.rigidLink('beam', master, node)

    points = {}
    for tag, (kind, i, j, (E, G, A, J, Iy, Iz, Asy, Asz), ex, ey, ez, rel_i, rel_j, stations) in MEMBERS.items():
        if kind == 'truss':
            mat = new('tag')
            ops.uniaxialMaterial('Elastic', mat, E)
            ops.element('Truss', tag, i, j, A, mat)
            continue
        length = sum((b - a) ** 2 for a, b in zip(NODES[i], NODES[j])) ** 0.5

        def end(node, released):
            if not any(released):
                return node
            own = new('node')
            ops.node(own, *NODES[node])
            ops.equalDOF(node, own, 1, 2, 3)
            tied.setdefault(node, []).append(own)
            turn = RIGID * 4 * E * max(Iy, Iz) / length
            spring(node, own, [0, 0, 0] + [(FAINT * G * J / length if d == 0 else 0) if r else turn for d, r in enumerate(released)], '-orient', *ex, *ey)
            return own

        chain = [(0.0, end(i, rel_i), -1)]
        for at, k in sorted((x, k) for k, x in enumerate(stations)):
            mid = new('node')
            ops.node(mid, *[a + e * at for a, e in zip(NODES[i], ex)])
            chain.append((at, mid, k))
        chain.append((length, end(j, rel_j), -2))
        for _, node, k in chain:
            points[tag, k] = node
        for (_, a, _), (_, b, _) in zip(chain, chain[1:]):
            transf = new('tag')
            ops.geomTransf('Linear', transf, *ez)
            if Asy > 0 and Asz > 0:
                ops.element('ElasticTimoshenkoBeam', new('tag'), a, b, E, G, A, J, Iy, Iz, Asz, Asy, transf)
            else:
                ops.element('elasticBeamColumn', new('tag'), a, b, A, E, G, J, Iy, Iz, transf)
    return points, tied


def solve(case):
    points, tied = build()
    _, nodal, member = CASES[case]
    ops.timeSeries('Linear', 1)
    ops.pattern('Plain', 1, 1)
    for node, f in nodal:
        ops.load(node, *f)
    for tag, station, f in member:
        kind, i, j, _, ex, ey, ez, _, _, stations = MEMBERS[tag]
        turned = [sum(f[3 * p + a] * axis[c] for a, axis in enumerate((ex, ey, ez))) for p in range(2) for c in range(3)]
        if kind == 'truss':
            length = sum((b - a) ** 2 for a, b in zip(NODES[i], NODES[j])) ** 0.5
            t = 0.0 if station == -1 else 1.0 if station == -2 else stations[station] / length
            ops.load(i, *[(1 - t) * v for v in turned])
            ops.load(j, *[t * v for v in turned])
        else:
            ops.load(points[tag, station], *turned)
    ops.constraints('Transformation')
    ops.numberer('RCM')
    ops.system('UmfPack')
    ops.algorithm('Linear')
    ops.integrator('LoadControl', 1.0)
    ops.analysis('Static')
    if ops.analyze(1) != 0:
        sys.exit(f'OpenSees did not solve case {CASES[case][0]}')
    ops.reactions()
    held = {}
    for tag, (fixed, springs) in SUPPORTS.items():
        d, r = ops.nodeDisp(tag), ops.nodeReaction(tag)
        for own in tied.get(tag, []):
            r = [a + b for a, b in zip(r[:3], ops.nodeReaction(own)[:3])] + r[3:]
        held[tag] = [r[k] if fixed[k] else -springs[k] * d[k] for k in range(6)]
    return {'displacements': {n: ops.nodeDisp(n) for n in NODES}, 'reactions': held}


def combine(results, factors):
    out = {}
    for what in ('displacements', 'reactions'):
        rows = out[what] = {}
        for case, factor in factors:
            for node, v in results[case][what].items():
                rows[node] = [a + factor * b for a, b in zip(rows.get(node, [0.0] * 6), v)]
    return out


def difference(ours, theirs):
    """The largest difference of each kind, over the largest value of that kind in either (or a ten-thousandth of the largest force, when it is only round-off)."""
    pushed = max([abs(v[k]) for side in (ours, theirs) for v in side['reactions'].values() for k in range(3)] + [0.0])
    out = {}
    for what, parts in (('displacements', (('translations', 0, 1000, 'mm'),)), ('reactions', (('forces', 0, 1, 'kN'), ('moments', 3, 1, 'kNm')))):
        for name, first, scale, unit in parts:
            rows = [(node, k) for node in ours[what] if int(node) in theirs[what] for k in range(first, first + 3)]
            size = max([abs(v) for n, k in rows for v in (theirs[what][int(n)][k], ours[what][n][k])] + [1e-9 if what == 'displacements' else max(1e-9, 1e-4 * pushed)])
            worst = max([abs(ours[what][n][k] - theirs[what][int(n)][k]) for n, k in rows] + [0.0])
            out[name] = {'largest_' + unit: round(size * scale, 6), 'difference_' + unit: float('%.3g' % (worst * scale)), 'relative': float('%.3g' % (worst / size))}
    return out


if __name__ == '__main__':
    solved = {case: solve(case) for case in CASES}
    report = {'load_cases': {CASES[c][0]: difference(STABILEO_CASES[c], solved[c]) for c in CASES},
              'combinations': {name: difference(STABILEO_COMBINATIONS[c], combine(solved, factors)) for c, (name, factors) in COMBINATIONS.items()}}
    worst = max([v['relative'] for group in report.values() for row in group.values() for v in row.values()] + [0.0])
    report['largest_relative_difference'] = worst
    print(json.dumps(report, indent=1, ensure_ascii=False))
    allowed = 0.02 if SHELLS else 1e-4
    print('Stabileo and OpenSees agree.' if worst < allowed else 'Stabileo and OpenSees DIFFER: see the relative differences above.')
    sys.exit(0 if worst < allowed else 1)
`,
};
