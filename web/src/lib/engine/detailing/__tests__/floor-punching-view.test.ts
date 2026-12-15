import { describe, it, expect, beforeAll } from 'vitest';
import { ensureLocale, setLocale, tp } from '../../../i18n';
import {
  checkSlabJointPunching, slabJointPosition,
  type SlabColumnJoint, type SlabJointForce, type SlabPunchingInput,
} from '../slab-punching';
import { punchingByPanel } from '../floor-punching-view';
import type { FloorFamilyDesignRecord } from '../family-record';

const square = [
  { elementId: 1, nodeIds: [1, 2, 5, 4], points: [{ x: 0, y: 0, z: 3 }, { x: 3, y: 0, z: 3 }, { x: 3, y: 3, z: 3 }, { x: 0, y: 3, z: 3 }] },
  { elementId: 2, nodeIds: [2, 3, 6, 5], points: [{ x: 3, y: 0, z: 3 }, { x: 6, y: 0, z: 3 }, { x: 6, y: 3, z: 3 }, { x: 3, y: 3, z: 3 }] },
  { elementId: 3, nodeIds: [5, 6, 9, 8], points: [{ x: 3, y: 3, z: 3 }, { x: 6, y: 3, z: 3 }, { x: 6, y: 6, z: 3 }, { x: 3, y: 6, z: 3 }] },
  { elementId: 4, nodeIds: [4, 5, 8, 7], points: [{ x: 0, y: 3, z: 3 }, { x: 3, y: 3, z: 3 }, { x: 3, y: 6, z: 3 }, { x: 0, y: 6, z: 3 }] },
];

const force = (over: Partial<SlabJointForce>): SlabJointForce => ({
  combinationId: 1, combinationName: 'ok', axialBelow: 900, axialAbove: 600,
  directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0, ...over,
});

const joint = (nodeId: number, forces: SlabJointForce[]): SlabColumnJoint => ({
  nodeId, at: { x: 3, y: 3 }, columnElementId: 100 + nodeId, b: 0.4, h: 0.4,
  elementBelow: 100 + nodeId, elementAbove: 200 + nodeId, forces,
});

const input = (j: SlabColumnJoint): SlabPunchingInput => ({
  panelId: 'P1', joint: j, position: slabJointPosition(5, square),
  thickness: 0.22, cover: 0.025, topBarDiameterMm: 12, fc: 25, qu: 0, staleAnalysis: false,
});

const withheld = checkSlabJointPunching(input(joint(5, [
  force({ combinationId: 1, combinationName: 'ok', directlyDelivered: 100 }),
  force({ combinationId: 2, combinationName: 'broken', directlyDelivered: 500 }),
])));
const verified = checkSlabJointPunching(input(joint(6, [force({ directlyDelivered: 100 })])));

const record = { family: 'slab', ownerId: 'P1', punching: [withheld, verified] } as unknown as FloorFamilyDesignRecord;

describe('the floor panel carries why a punching joint is not verified', () => {
  beforeAll(async () => {
    await ensureLocale('en');
    setLocale('en');
  });

  it('gives a withheld joint its reasons and a verified joint none', () => {
    expect(withheld.status).toBe('UNSUPPORTED');
    expect(verified.status).not.toBe('UNSUPPORTED');
    const joints = punchingByPanel([{ families: [record] }]).get('P1')!;
    expect(joints.map((j) => j.nodeId)).toEqual([5, 6]);
    expect(joints[0].reasons.map((m) => m.key)).toEqual(['detailing.slabPunching.someCombinationsUnbalanced']);
    expect(joints[0].reasons[0].params).toMatchObject({ panel: 'P1', node: 5, count: 1, total: 2, combinations: 'broken' });
    expect(joints[1].reasons).toEqual([]);
  });

  it('says the verdict is withheld, not that the other combinations give it', () => {
    const [reason] = punchingByPanel([{ families: [record] }]).get('P1')![0].reasons;
    const text = tp(reason.key, { ...reason.params } as Record<string, string | number>);
    expect(text).toContain('could not close the punching free body');
    expect(text).toContain('withheld');
    expect(text).not.toContain('reported check comes from');
  });
});
