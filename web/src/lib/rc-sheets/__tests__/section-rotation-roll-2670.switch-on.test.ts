import { it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { beamDemands, columnDemands } from '../demands';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';

const forces = (id: number, L: number) => ({
  elementId: id, length: L, nStart: -50, nEnd: -50, vyStart: 40, vyEnd: -40, vzStart: 10, vzEnd: -10, mxStart: 0, mxEnd: 0,
  myStart: -5, myEnd: 7, mzStart: -60, mzEnd: 80,
  releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
});

const beam = (rollAngle: number, rotation: number) => {
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 5, y: 0, z: 3 }]]);
  return beamDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1, rollAngle }]]), sections: new Map([[1, { id: 1, b: 0.2, h: 0.5, rotation }]]),
    supportNodes: new Set([1, 2]), shells: { nodes }, groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1], quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces: [forces(1, 5)] } as unknown as AnalysisResults3D }],
  } as never)[0]!;
};

const column = (rollAngle: number, rotation: number) => {
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 3 }]]);
  return columnDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1, rollAngle }]]), sections: new Map([[1, { id: 1, b: 0.3, h: 0.5, rotation }]]),
    supportNodes: new Set([1]), shells: { nodes }, groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1], quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces: [forces(1, 3)] } as unknown as AnalysisResults3D }],
  } as never)[0]!;
};

const beamReading = (d: ReturnType<typeof beam>) => ({ b: d.b, h: d.h, start: d.start, span: d.span, end: d.end, vu: d.vu, combos: d.combos });

it('reads a beam turned by its section rotation as the same beam turned by its roll', () => {
  expect(beamReading(beam(0, 90))).toEqual(beamReading(beam(90, 0)));
  expect(beamReading(beam(30, 60))).toEqual(beamReading(beam(90, 0)));
});

it('cuts a column turned by its section rotation in the axes the solve gives it', () => {
  expect(column(0, 90).cases[0]!.base).toEqual(column(90, 0).cases[0]!.base);
  expect(column(0, 90).plan).toEqual(column(90, 0).plan);
});

it('still reads an upright beam about its strong axis', () => {
  const d = beam(0, 0);
  expect({ b: d.b, h: d.h }).toEqual({ b: 0.2, h: 0.5 });
  expect(beamReading(beam(0, 0))).not.toEqual(beamReading(beam(90, 0)));
});

const span = (pieces: ReadonlyArray<{ roll: number; rotation?: number; my: number; mz: number }>) => {
  const nodes = new Map(pieces.map((_, i) => i).concat(pieces.length).map((i) => [i + 1, { id: i + 1, x: 2.5 * i, y: 0, z: 3 }]));
  const elements = new Map(pieces.map((p, i) => [i + 1, { id: i + 1, nodeI: i + 1, nodeJ: i + 2, sectionId: i + 1, rollAngle: p.roll }]));
  const sections = new Map(pieces.map((p, i) => [i + 1, { id: i + 1, b: 0.3, h: 0.5, rotation: p.rotation ?? 0 }]));
  const elementForces = pieces.map((p, i) => ({ ...forces(i + 1, 2.5), vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, myStart: p.my, myEnd: p.my, mzStart: p.mz, mzEnd: p.mz }));
  return beamDemands({
    nodes, elements, sections, supportNodes: new Set([1, pieces.length + 1]), shells: { nodes },
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: pieces.map((_, i) => i + 1), quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces } as unknown as AnalysisResults3D }],
  } as never)[0]!;
};

it('reads each piece of a span in its own bending plane', () => {
  const d = span([{ roll: 0, my: 50, mz: 0 }, { roll: 90, my: 0, mz: -80 }]);
  expect(d.combos[0]!.mPos).toBeCloseTo(80, 9);
  expect({ b: d.b, h: d.h }).toEqual({ b: 0.3, h: 0.3 });
  expect(d.oblique).toBeUndefined();
  const same = span([{ roll: 0, my: 50, mz: 0 }, { roll: 0, rotation: 90, my: 0, mz: -80 }]);
  expect(beamReading(same)).toEqual(beamReading(d));
});

it('reads a span turned throughout by the face each moment pulls', () => {
  const d = span([{ roll: 90, my: 0, mz: -80 }, { roll: 90, my: 0, mz: -30 }]);
  expect(d.combos[0]!.mPos).toBeCloseTo(80, 9);
  expect(span([{ roll: 270, my: 0, mz: 80 }, { roll: 270, my: 0, mz: 30 }]).combos[0]!.mPos).toBeCloseTo(80, 9);
  expect({ b: d.b, h: d.h }).toEqual({ b: 0.5, h: 0.3 });
});

it.each(['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023', 'tcvn5574-2018', 'nsr10-c-2010', 'ds60-2011', 'e060-2009', 'ntc-concreto-2023', 'bnbc2020-concrete', 'sni2847-2019', 'ce2021-concrete', 'ntc2018-concrete'] as const)('refuses a span with an oblique piece in %s', (code) => {
  const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
  for (const roll of [4.9, 5.1, 45, 85.1, 84.9]) {
    const d = span([{ roll: 0, my: 50, mz: 0 }, { roll, my: 50, mz: 0 }]);
    const row = rulesFor(code).beamRow(d, ctx as never, undefined, makeFmt('.'));
    const refused = row.verifications.find((v) => v.label === 'rcSheets.v.obliqueRoll');
    if (roll < 5 || roll > 85) { expect(d.oblique).toBeUndefined(); expect(refused).toBeUndefined(); continue; }
    expect(d.oblique).toEqual(['e2']);
    expect(refused).toMatchObject({ ok: false, demand: 'e2' });
    expect(row.status).toBe('fail');
  }
});
