import { checkDeclaredSteelMember } from './helpers/declared-demands';
import { expect, it } from 'vitest';
import { runSteelVerification, steelDemandOf, steelSegmentDiagram } from '../verification-service';
import { extractGoverningDemands, type ElementStationResult } from '../station-design-forces';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { momentGradient } from '../steel/moment-gradient';
import type { AnalysisResults3D } from '../types-3d';
import { elementFlanges } from '../steel/flange-bracing';
import { deflectedLine } from './helpers/deflected-line';

const section = { ...profileToSectionFull(profileByName('IPE 300')!), fabrication: 'rolled' as const };
const steel = { fy: 250, fu: 400, e: 200000 };
const ts = [0, 0.25, 0.5, 0.75, 1];
const diagram = ts.map(t => ({ t, m: -80 * t }));
const stations: ElementStationResult = { elementId: 1, length: 16, stationTs: ts, comboResults: [{ comboId: 1, comboName: 'C',
  stations: ts.map(t => ({ t, x: t * 16, n: -100, my: -80 * t, mz: 0, vy: 0, vz: 0, torsion: 0 })) }] };
const ef = { elementId: 1, length: 16, nStart: -100, nEnd: -100, myStart: 0, myEnd: -80,
  mzStart: 0, mzEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, qYI: 0, qYJ: 0, qZI: 0, qZJ: 0 } as AnalysisResults3D['elementForces'][number];
const demand = () => steelDemandOf(ef, extractGoverningDemands(stations), stations);
const bent = (m0: number, m1: number) => { const m = deflectedLine(m0, m1, 100, 16, steel.e * 1000 * section.iy!); return ts.map(t => ({ t, m: m(t) })); };

for (const screen of [false, true]) {
  for (const bottom of [8, 15.999, 16, 16.001]) {
    it(`#2080 selected bottom span ${bottom} determines flexure and interaction Cb screen=${screen}`, () => {
      const actual = checkDeclaredSteelMember(1, demand(), section, steel, { L: 16, Lb: 4, LbNeg: bottom, loadPosition: 'web' }, undefined, { screen })!;
      const own = checkDeclaredSteelMember(1, demand(), section, steel, { L: 16, Lb: bottom, loadPosition: 'web' }, undefined, { screen })!;
      const cb = bottom === 16 ? momentGradient({ stations: bent(0, -80), tStart: 0, tEnd: 1, shape: 'I' }).cb : 1;
      const fixed = { ...demand(), diagrams: undefined };
      const unity = checkDeclaredSteelMember(1, fixed, section, steel, { L: 16, Lb: bottom, loadPosition: 'web' }, undefined, { screen })!;
      expect(actual.flexureZ.phiMn).toBeCloseTo(unity.flexureZ.phiMn * cb, 8);
      expect(actual.flexureZ.phiMn).toBe(own.flexureZ.phiMn);
      expect(actual.interaction!.ratio).toBe(own.interaction!.ratio);
    });
  }
}

it('known wrong result: #2080 both moment signs in one combination use their own span regardless of station order', () => {
  const s = { ...stations, comboResults: [{ ...stations.comboResults[0]!, stations: stations.comboResults[0]!.stations.map((s, i) => ({ ...s, my: i === 0 ? 1 : s.my })) }] };
  const d = steelDemandOf(ef, extractGoverningDemands(s), s);
  const full = checkDeclaredSteelMember(1, d, section, steel, { L: 16, Lb: 8, LbNeg: 16, loadPosition: 'web' })!;
  const negative = checkDeclaredSteelMember(1, d, section, steel, { L: 16, Lb: 16, loadPosition: 'web' })!;
  expect(full.flexureZ.phiMn).toBe(negative.flexureZ.phiMn);
  expect(full.interaction!.ratio).toBe(negative.interaction!.ratio);
});

it('#2080 a chained selected flange reads its own window', () => {
  const model = { nodes: new Map([[1, { x: 0, y: 0 }], [2, { x: 8, y: 0 }], [3, { x: 16, y: 0 }]]),
    elements: new Map([[1, { nodeI: 1, nodeJ: 2 }], [2, { nodeI: 2, nodeJ: 3 }]]) };
  const diagrams = new Map([1, 2].map(id => [id, { ...stations, elementId: id, length: 8,
    comboResults: [{ comboId: 1, comboName: 'C', stations: ts.map(t => ({ ...stations.comboResults[0]!.stations[0]!, t, x: t * 8, my: -40 * (id - 1 + t) })) }] }]));
  const segment = steelSegmentDiagram(1, { Lb: 4, chain: [1, 2] }, diagrams, model)!;
  const actual = checkDeclaredSteelMember(1, demand(), section, steel, { L: 16, Lb: 4, LbNeg: 16, loadPosition: 'web' }, segment)!;
  const controlSegment = steelSegmentDiagram(1, { Lb: 16, chain: [1, 2] }, diagrams, model)!;
  const expected = checkDeclaredSteelMember(1, demand(), section, steel, { L: 16, Lb: 16, loadPosition: 'web' }, controlSegment)!;
  expect(actual.flexureZ.phiMn).toBe(expected.flexureZ.phiMn);
  expect(actual.interaction!.ratio).toBe(expected.interaction!.ratio);
});

it('reads each element of a chain on the stiffness of its own section', () => {
  const deep = { ...profileToSectionFull(profileByName('IPE 500')!), fabrication: 'rolled' as const };
  const nodes = new Map([[1, { x: 0, y: 0 }], [2, { x: 8, y: 0 }], [3, { x: 16, y: 0 }]]), materials = new Map([[1, steel]]);
  const elements = (second: number) => new Map([[1, { nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }], [2, { nodeI: 2, nodeJ: 3, sectionId: second, materialId: 1 }]]);
  const along = (id: number): ElementStationResult => ({ ...stations, elementId: id, length: 8,
    comboResults: [{ comboId: 1, comboName: 'C', stations: ts.map(t => ({ ...stations.comboResults[0]!.stations[0]!, t, x: t * 8, n: -300, my: -40 * (id - 1 + t) })) }] });
  const diagrams = new Map([1, 2].map(id => [id, along(id)])), own = { ...ef, length: 8, nStart: -300, nEnd: -300, myEnd: -40 };
  const lengths = { L: 8, Lb: 16, loadPosition: 'web' as const, chain: [1, 2] };
  const read = (second: number) => {
    const segment = steelSegmentDiagram(1, lengths, diagrams, { nodes, elements: elements(second), sections: new Map([[1, section], [2, deep]]), materials })!;
    return checkDeclaredSteelMember(1, steelDemandOf(own, extractGoverningDemands(along(1)), along(1)), section, steel, lengths, segment)!.flexureZ.phiMn;
  };
  const cbOf = (iy: number) => {
    const ei = (i: number) => steel.e * 1000 * i, a = deflectedLine(0, -40, 300, 8, ei(section.iy!)), b = deflectedLine(-40, -80, 300, 8, ei(iy));
    return momentGradient({ stations: [...ts.map(t => ({ t: t / 2, m: a(t) })), ...ts.map(t => ({ t: 0.5 + t / 2, m: b(t) }))], tStart: 0, tEnd: 1, shape: 'I' }).cb;
  };
  expect(cbOf(deep.iy!) / cbOf(section.iy!)).not.toBeCloseTo(1, 3);
  expect(read(2) / read(1)).toBeCloseTo(cbOf(deep.iy!) / cbOf(section.iy!), 8);
});

it('an unavailable combination diagram retains unity and a uniform moment retains its capacity', () => {
  const d = demand();
  const noDiagram = { ...d, diagrams: undefined };
  const missing = { stations: diagram, byCombo: new Map(), tStart: 0, tEnd: 1 };
  const lengths = { L: 16, Lb: 8, LbNeg: 16, loadPosition: 'web' as const };
  expect(checkDeclaredSteelMember(1, d, section, steel, lengths, missing)!.flexureZ.phiMn)
    .toBe(checkDeclaredSteelMember(1, noDiagram, section, steel, lengths)!.flexureZ.phiMn);
  const uniformUnder = (n: number) => {
    const s = { ...stations, comboResults: [{ ...stations.comboResults[0]!, stations: stations.comboResults[0]!.stations.map(x => ({ ...x, n, my: -80 })) }] };
    const read = { ...steelDemandOf({ ...ef, nStart: n, nEnd: n, myStart: -80 }, extractGoverningDemands(s), s) };
    return checkDeclaredSteelMember(1, read, section, steel, lengths)!.flexureZ.phiMn;
  };
  const unity = checkDeclaredSteelMember(1, noDiagram, section, steel, lengths)!.flexureZ.phiMn;
  expect(uniformUnder(0)).toBe(unity);
  expect(uniformUnder(-100)).toBeCloseTo(unity * momentGradient({ stations: bent(-80, -80), tStart: 0, tEnd: 1, shape: 'I' }).cb, 8);
});

for (const reverse of [false, true]) {
  it(`#2080 one combination caches Cb by selected flange span reverse=${reverse}`, () => {
    const s = { ...stations, comboResults: [{ ...stations.comboResults[0]!, stations: stations.comboResults[0]!.stations.map((s, i) => ({ ...s, my: i === 0 ? 1 : s.my })) }] };
    const d = steelDemandOf(ef, extractGoverningDemands(s), s);
    if (reverse) d.concurrent = [...d.concurrent!].reverse();
    const actual = checkDeclaredSteelMember(1, d, section, steel, { L: 16, Lb: 16, LbNeg: 8, loadPosition: 'web' })!;
    const cb = 1;
    const unity = checkDeclaredSteelMember(1, { ...d, diagrams: undefined }, section, steel, { L: 16, Lb: 16, LbNeg: 8, loadPosition: 'web' })!;
    expect(actual.flexureZ.phiMn).toBeCloseTo(unity.flexureZ.phiMn * cb, 8);
  });
}

it('#2080 the model verification entry point uses the bottom flange window', () => {
  const model = { nodes: new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 16, y: 0, z: 0 }]]),
    elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, type: 'frame', sectionId: 1, materialId: 1, bracing: { bottom: [8] } }]]),
    sections: new Map([[1, { ...section, id: 1 }]]), materials: new Map([[1, { ...steel, id: 1 }]]), supports: new Map() };
  const raw = { elementForces: [ef], displacements: [], reactions: [] } as unknown as AnalysisResults3D;
  const sd = new Map([[1, extractGoverningDemands(stations)]]);
  const actual = runSteelVerification(raw, model as never, sd, new Map([[1, stations]]))[0]!;
  const own = checkDeclaredSteelMember(1, demand(), section, steel, { L: 16, Lb: 16, LbNeg: 8, flanges: elementFlanges(16, 16, { bottom: [8] }) })!;
  expect(actual.flexureZ.phiMn).toBe(own.flexureZ.phiMn);
});
