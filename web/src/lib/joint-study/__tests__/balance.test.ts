/**
 * The balance of a truss node's forces: the bars of the starting truss node with the forces of a
 * reader's example leave 187 kN along the chord, as the engine reported; the forces `balanced`
 * gives the chord the joint bears on close it, the chord pulling where the other one pulls.
 */
import { describe, expect, it } from 'vitest';
import { atNode, balanced, imbalance } from '../balance';
import { templateStudy } from '../scratch';

const names = { column: 'C', beam: 'B', brace: 'D', rafter: 'R', girder: 'G', chord: 'Ch', diagonal: 'Di', post: 'P', purlin: 'Pu' };

describe('the balance of a joint at its node', () => {
  const study = templateStudy('trussNode', 1, 'J', names, 'C1');
  const forces = { 1: [-80, 0, 0, 0, 0, 0], 2: [100, 0, 0, 0, 0, 0], 3: [30, 0, 0, 0, 0, 0], 4: [-20, 0, 0, 0, 0, 0], 5: [20, 0, 0, 0, 0, 0] } as const;

  it('leaves out of balance what the engine reported for the same forces', () => {
    const { force } = imbalance(study.members, forces as never);
    expect(force[0]).toBeCloseTo(187.07, 1);
    expect(force[2]).toBeCloseTo(-15.36, 1);
  });

  it('gives the chord the joint bears on the forces that close the balance', () => {
    const fixed = balanced(study.members, forces as never, 1);
    expect(fixed[0]).toBeCloseTo(107.07, 1);
    const after = imbalance(study.members, { ...forces, 1: fixed } as never);
    for (const v of [...after.force, ...after.moment]) expect(Math.abs(v)).toBeLessThan(1e-9);
  });

  it('puts a tension on a member that starts at the node as a pull along it', () => {
    const m = study.members.find((x) => x.id === 2)!;
    expect(atNode(m, [10, 0, 0, 0, 0, 0]).force[0]).toBeCloseTo(10 * m.axes[0][0], 12);
  });
});
