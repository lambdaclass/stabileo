import { it, expect } from 'vitest';
import { openingReach, openingShare, withPunchingOpenings } from '../punching-openings';
import type { PunchingRow } from '../punching-row';

const row = (utilization: number) => ({
  family: 'punching', key: 'punching:1', name: 'C1', position: 'interior', vu: 1, phiVc: 1, utilization, verifications: [], combos: { headers: [], rows: [] }, status: 'ok', steps: [], isAdopted: true,
  demand: { key: 'punching:1', name: 'C1', joint: { nodeId: 1, at: { x: 0, y: 0 }, columnElementId: 1, b: 0.4, h: 0.4, elementBelow: 1, elementAbove: null, forces: [] }, adjoining: [], thickness: 0.2 },
  figure: { b: 0.4, h: 0.4, d: 0.2, offset: 0.1, rounded: false, bo: 2.4, clause: '§22.6.4.1', position: 'interior', openBearingDeg: null },
}) as unknown as PunchingRow;
const hole = [{ x: 0.5, y: -0.25 }, { x: 1, y: -0.25 }, { x: 1, y: 0.25 }, { x: 0.5, y: 0.25 }];

it('takes off the control perimeter the part an opening near the column shadows from its centroid', () => {
  expect(openingShare(row(0.6), [hole], 0.8)).toBeCloseTo(0.3 / 2.4, 2);
  expect(openingShare(row(0.6), [hole], 0.2), 'beyond the reach it takes nothing').toBe(0);
});

it('raises the stress by the perimeter it loses, with the clause of each code', () => {
  const r = withPunchingOpenings(row(0.6), 'cirsoc201-2025', [hole]);
  expect(r.utilization).toBeCloseTo(0.6 / (1 - 0.125), 2);
  expect(r.verifications.at(-1)).toMatchObject({ label: 'rcSheets.v.punchingOpening', clause: '§22.6.4.3', ok: true });
  expect(withPunchingOpenings(row(0.95), 'aci318-19', [hole]).status).toBe('fail');
  expect(openingReach('en1992-1-1', 0.2, 0.17)).toMatchObject({ reach: 6 * 0.17, clause: '§6.4.2(3)' });
  expect(openingReach('ts500-2000', 0.2, 0.17).clause).toMatch(/ACI 318-19 §22.6.4.3/);
});
