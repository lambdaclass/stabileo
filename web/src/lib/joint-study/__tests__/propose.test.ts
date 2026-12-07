import { describe, expect, it } from 'vitest';
import type { FeJointMember } from '../../connection/fe/layout-kit';
import type { Axes } from '../../connection/fe/types';
import { carriersOf, proposeConnections } from '../propose';
import { connectionsOfTypology } from '../from-typology';
import { defaultParams } from '../../connection/typology';

const HEB200 = { shape: 'i', h: 0.2, b: 0.2, tf: 0.015, tw: 0.009 } as const;
const IPE300 = { shape: 'i', h: 0.3, b: 0.15, tf: 0.0107, tw: 0.0071 } as const;
const ANGLE = { shape: 'angle', h: 0.1, b: 0.1, t: 0.01 } as const;
const r = Math.SQRT1_2;
const m = (id: number, kind: FeJointMember['kind'], section: FeJointMember['section'], axes: Axes, end: 'start' | 'end' = 'start'): FeJointMember => ({ id, kind, section, fy: 240, fu: 370, axes, end });
const below = m(1, 'column', HEB200, [[0, 0, 1], [0, -1, 0], [1, 0, 0]], 'end');
const above = m(2, 'column', HEB200, [[0, 0, 1], [0, -1, 0], [1, 0, 0]]);
const beam = m(3, 'beam', IPE300, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
const onWeb = m(5, 'beam', IPE300, [[0, 1, 0], [-1, 0, 0], [0, 0, 1]]);
const brace = { ...m(4, 'brace', ANGLE, [[r, 0, r], [0, 1, 0], [-r, 0, r]]), pinned: true };

describe('a first way to join the members of a joint', () => {
  it('takes the column that goes on through as what carries the rest', () => {
    expect(carriersOf([below, above, beam, brace]).map((x) => x.id)).toEqual([1, 2]);
    expect(carriersOf([below, beam]).map((x) => x.id)).toEqual([1]);
  });

  it('takes a beam on a column flange by an end plate and one on its web by a fin plate', () => {
    const c = proposeConnections([below, above, beam, onWeb], false);
    expect(c.map((x) => [x.member, x.kind, 'to' in x ? x.to : null])).toEqual([[3, 'endPlate', 1], [5, 'finPlate', 1]]);
  });

  it('takes a brace onto a gusset in its plane and, in a braced bay, the beams by fin plates that leave the face to it', () => {
    const c = proposeConnections([below, above, beam, brace], false);
    expect(c.map((x) => [x.member, x.kind, 'to' in x ? x.to : null])).toEqual([[4, 'trussNode', 1], [3, 'finPlate', 1]]);
  });

  it('stands a supported column alone on a base plate, and joins two members that meet by an end plate or a splice', () => {
    expect(proposeConnections([m(1, 'column', HEB200, [[0, 0, 1], [0, -1, 0], [1, 0, 0]])], true).map((x) => x.kind)).toEqual(['basePlate']);
    expect(proposeConnections([m(1, 'column', HEB200, [[0, 0, 1], [0, -1, 0], [1, 0, 0]])], false)).toEqual([]);
    const left = m(1, 'beam', IPE300, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]), right = m(2, 'beam', IPE300, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], 'end');
    expect(proposeConnections([left, right], false).map((x) => x.kind)).toEqual(['splice']);
  });
});

describe('a typology of the design read as connections', () => {
  it('keeps its plates, bolts and welds', () => {
    const p = { ...defaultParams('endPlate'), boltD: 24, rows: 3, plateT: 25, weldLeg: 9, stiffeners: true };
    const read = connectionsOfTypology('endPlate', p, [below, above, beam], 3);
    expect(read).toEqual({ connections: [{ id: 1, member: 3, kind: 'endPlate', to: 1, plateT: 25, width: null, height: null, gauge: null, join: { by: 'bolts', d: 24, grade: p.boltGrade, rows: 3 }, flangeWeld: { type: 'fillet', leg: 9, sides: 'both' }, webWeld: { type: 'fillet', leg: 9, sides: 'both' }, stiffeners: true }] });
  });

  it('places a base on the concrete given, and says when nothing carries the member', () => {
    const read = connectionsOfTypology('baseFixed', { ...defaultParams('baseFixed'), plateN: 400, anchors: 6 }, [m(1, 'column', HEB200, [[0, 0, 1], [0, -1, 0], [1, 0, 0]])], 1, 30);
    expect(read).toMatchObject({ connections: [{ kind: 'basePlate', length: 400, width: null, anchors: 6, concreteFc: 30 }] });
    expect(connectionsOfTypology('endPlate', defaultParams('endPlate'), [beam], 3)).toEqual({ unsupportedKey: 'jointFe.unsupported.support' });
  });
});
