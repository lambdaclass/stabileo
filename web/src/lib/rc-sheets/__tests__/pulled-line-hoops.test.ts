/**
 * Hoops do not hold the face bending relieves where tension pulls through a beam: a line whose spans
 * are short of it alone is laid out the same without reading every closer hoop back.
 */
import { describe, expect, it, vi } from 'vitest';
import { beamLine, CIRSOC_LINE, type LineCode } from '../beam-line';
import { beamRow, type BeamDemand } from '../beam-row';
import { beamDemands } from '../demands';
import { makeFmt } from '../format';

const L = 6, w = 4, fmt = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const } as never;

function rows(tension: number, load = w) {
  const end = load * L * L / 12, shear = load * L / 2;
  const nodes = new Map([0, 1, 2].map((i) => [i + 1, { id: i + 1, x: i * L, y: 0, z: 3 }]));
  const forces = [1, 2].map((elementId) => ({
    elementId, length: L, nStart: tension, nEnd: tension, myStart: -end, myEnd: -end, mzStart: 0, mzEnd: 0, mxStart: 0, mxEnd: 0, vyStart: 0, vyEnd: 0, vzStart: shear, vzEnd: -shear,
    hingeStart: false, hingeEnd: false, qYI: 0, qYJ: 0, qZI: -load, qZJ: -load, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
  }));
  const demands: BeamDemand[] = beamDemands({
    nodes, elements: new Map([1, 2].map((id) => [id, { id, nodeI: id, nodeJ: id + 1, sectionId: 1 }])), supportNodes: new Set([1, 2, 3]), shells: { nodes },
    sections: new Map([[1, { id: 1, shape: 'rect', b: 0.25, h: 0.55 }]]),
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1, 2], quads: [], plates: [] }], sets: [{ name: 'U', result: { elementForces: forces } }],
  } as unknown as Parameters<typeof beamDemands>[0]);
  return demands.map((d) => beamRow(d, ctx, undefined, fmt));
}
function laidOut(given: ReturnType<typeof rows>, skips: boolean) {
  const spanRow = vi.fn(CIRSOC_LINE.spanRow!), code: LineCode = { ...CIRSOC_LINE, spanRow, pulledStress: skips ? CIRSOC_LINE.pulledStress : undefined };
  return { line: beamLine(given, ctx, undefined, fmt, code), read: spanRow.mock.calls.length };
}

describe('the hoops of a line pulled through its section', () => {
  it('are the same with far fewer rows read back', () => {
    const given = rows(260), every = laidOut(given, false), few = laidOut(given, true);
    expect(few.line).toEqual(every.line);
    expect(few.read).toBeLessThan(every.read / 2);
    expect(given.map((r) => r.verifications.filter((v) => !v.ok).length)).toEqual([0, 0]);
  });
  it('are read back where the line is not pulled', () => {
    const given = rows(0, 30), every = laidOut(given, false), few = laidOut(given, true);
    expect(few.line).toEqual(every.line);
    expect(few.read).toBe(every.read);
  });
});
