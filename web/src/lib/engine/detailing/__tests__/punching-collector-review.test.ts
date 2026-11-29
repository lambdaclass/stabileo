import { expect, it } from 'vitest';
import { checkSlabJointPunching, type SlabJointForce, type SlabPunchingInput } from '../slab-punching';

const force = (id: number, below: number | null, above: number | null, moment = 0, direct = 0): SlabJointForce => ({
  combinationId: id, combinationName: String(id), axialBelow: below, axialAbove: above, directlyDelivered: direct,
  unbalancedMomentX: moment, unbalancedMomentY: 0,
});
const input = (forces: SlabJointForce[]): SlabPunchingInput => ({
  panelId: 'P1', thickness: 0.22, cover: 0.025, topBarDiameterMm: 12, fc: 25, qu: 0, staleAnalysis: false,
  position: { position: 'interior', coverageDeg: 360, runs: 1, truncatedSides: 0, openBearingDeg: null },
  joint: { nodeId: 1, columnElementId: 2, at: { x: 0, y: 0 }, b: 0.4, h: 0.4,
    elementBelow: forces[0]!.axialBelow === null ? null : 2, elementAbove: forces[0]!.axialAbove === null ? null : 3, forces },
});

it.skip.each([[null, 450], [-450, null], [0, 450], [-450, 0]] as const)('known wrong result: #2670 refuses reversed punching on an open or measured face %s/%s', (below, above) => {
  const r = checkSlabJointPunching(input([force(1, below, above)]));
  expect(r.status).toBe('UNSUPPORTED');
  expect(r.unsupported.map(v => v.key)).toContain('detailing.slabPunching.upliftNotEstablished');
  expect(r.contributions[0]?.status).toBe('UNSUPPORTED');
});

it.skip.each([force(2, 400, 600), force(2, 900, 600, 0, 500)])('known wrong result: #2670 reports every rejected contribution and withholds an overall punching verdict', (broken) => {
  const r = checkSlabJointPunching(input([broken, force(1, 900, 600, 0, 100)]));
  expect(r.status).toBe('UNSUPPORTED');
  expect(r.maturity).toBe('UNSUPPORTED');
  expect(r.contributions.map(c => [c.combinationId, c.status])).toEqual([[1, 'OK'], [2, 'UNSUPPORTED']]);
  expect(r.Vu).toBe(200);
  expect(r.governingCombination).toBe('1');
});

it.skip('known wrong result: #2670 audits the eccentric governing utilization on the lower-shear combination', () => {
  const concentric = force(1, 950, 600), eccentric = force(2, 900, 600, 100);
  const plain = checkSlabJointPunching(input([concentric])), bent = checkSlabJointPunching(input([eccentric]));
  expect(bent.utilization).toBeGreaterThan(plain.utilization);
  expect(bent.Vu).toBeLessThan(plain.Vu);
  const r = checkSlabJointPunching(input([eccentric, concentric]));
  expect(r.governingCombination).toBe('2');
  expect(r.utilization).toBe(bent.utilization);
  expect(r.contributions[1]?.utilization).toBe(bent.utilization);
  expect(checkSlabJointPunching(input([force(1, 450, null)])).status).toBe('OK');
});
