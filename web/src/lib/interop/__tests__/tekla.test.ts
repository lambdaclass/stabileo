import { describe, it, expect } from 'vitest';
import { readStaad } from '../staad/read';
import { readTekla, caseType, teklaCatalogueName } from '../tekla/read';
import { teklaChanges, teklaProfileName } from '../tekla/changes';
import { stabileoAxes, sub, unit } from '../axes';
import { toJSONModel } from '../to-json-model';
import { installLinked, diffWithModel } from '../update';
import { findLink } from '../link';
import { exchangeFromModel } from '../from-model';
import { modelStore, resultsStore } from '../../store';
import { loadFixture } from '../../templates/load-fixture';
import type { ExchangeModel, Vec3 } from '../exchange';
import type { TeklaEnd, TeklaPart, TeklaSnapshot } from '../tekla/snapshot';

const STAAD = `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 0 4 0; 3 6 0 0; 4 6 4 0; 5 3 4 0; 6 3 0 -5; 7 3 4 -5
MEMBER INCIDENCES
1 1 2; 2 3 4; 3 2 5; 4 5 4; 5 5 7; 6 6 7
DEFINE MATERIAL START
ISOTROPIC S355
E 2.1e+08
POISSON 0.3
DENSITY 78.5
TYPE STEEL
END DEFINE MATERIAL
MEMBER PROPERTY EUROPEAN
1 2 6 TABLE ST HE300B
3 4 TABLE ST IPE400
5 TABLE ST IPE300
CONSTANTS
MATERIAL S355 ALL
BETA 90 MEMB 6
MEMBER RELEASE
5 START MZ
SUPPORTS
1 3 FIXED
6 PINNED
LOAD 1 LOADTYPE Dead TITLE DEAD
SELFWEIGHT Y -1
MEMBER LOAD
3 4 UNI GY -10
JOINT LOAD
7 FY -20
LOAD 2 LOADTYPE Live TITLE LIVE
MEMBER LOAD
5 CON GY -15 2.5
3 TRAP GY -2 -4 1 3
4 TRAP GY -4 -6 0 2
LOAD 3 LOADTYPE Wind TITLE WIND
JOINT LOAD
2 FX 5
MEMBER LOAD
1 UNI GZ 3
LOAD COMB 4 ULS
1 1.2 2 1.6
LOAD COMB 5 ULS WIND
1 1.2 2 1.6 3 1.0
PERFORM ANALYSIS
FINISH
`;

const staad = readStaad(STAAD).model;
const c3Roll = staad.members.find((m) => m.id === '6')!.roll ?? 0;
const GUID = { c1: 'ID-C1', c2: 'ID-C2', g: 'ID-G', b: 'ID-B', c3: 'ID-C3' };

function part(id: string, kind: TeklaPart['kind'], start: Vec3, end: Vec3, profile: string, roll = 0): TeklaPart {
  return { id, kind, name: kind.toUpperCase(), profile, material: 'S355JR', materialType: 'STEEL', start, end, axisY: stabileoAxes(unit(sub(end, start)), roll).ez, profileType: 'I' };
}

const rigid: TeklaEnd = { dofs: ['fixed', 'fixed', 'fixed', 'fixed', 'fixed', 'fixed'], springs: [0, 0, 0, 0, 0, 0], support: false };
const fixedBase: TeklaEnd = { ...rigid, support: true };
const pinnedBase: TeklaEnd = { dofs: ['fixed', 'fixed', 'fixed', 'free', 'free', 'free'], springs: [0, 0, 0, 0, 0, 0], support: true };
const pinMajor: TeklaEnd = { ...rigid, dofs: ['fixed', 'fixed', 'fixed', 'fixed', 'free', 'fixed'] };

function base(): Omit<TeklaSnapshot, 'analysis'> {
  return {
    schema: 'stabileo.tekla', version: 1, tekla: '2026.0', model: { name: 'Portal', path: 'C:\\TeklaStructuresModels\\Portal' },
    parts: [
      part(GUID.c1, 'column', [0, 0, 0], [0, 0, 4], 'HEB300'),
      part(GUID.c2, 'column', [6, 0, 0], [6, 0, 4], 'HE300B'),
      part(GUID.g, 'beam', [0, 0, 4], [6, 0, 4], 'IPE400'),
      part(GUID.b, 'beam', [3, 0, 4], [3, 5, 4], 'IPE300'),
      part(GUID.c3, 'column', [3, 5, 0], [3, 5, 4], 'HEB300', c3Roll),
    ],
    plates: [{ id: 'ID-PLATE', profile: 'PL20', material: 'S355', outline: [[0, 0, 4], [0.4, 0, 4], [0.4, 0.3, 4]], thickness: 0.02 }],
    materials: [{ name: 'S355JR', type: 'STEEL', e: 210000, nu: 0.3, density: 78.5 }],
    loadGroups: [
      { id: 'G1', name: 'DEAD', type: 'EUROCODE_PERMANENT_LOAD' },
      { id: 'G2', name: 'LIVE', type: 'EUROCODE_LIVE_LOAD_HOUSING' },
      { id: 'G3', name: 'WIND', type: 'EUROCODE_WIND_LOAD' },
    ],
    loads: [
      { id: 'L1', group: 'G1', kind: 'line', part: GUID.g, points: [[0, 0, 4], [6, 0, 4]], forces: [[0, 0, -10], [0, 0, -10]], moments: [[0, 0, 0], [0, 0, 0]] },
      { id: 'L2', group: 'G1', kind: 'point', points: [[3, 5, 4]], forces: [[0, 0, -20]], moments: [[0, 0, 0]] },
      { id: 'L3', group: 'G2', kind: 'point', part: GUID.b, points: [[3, 2.5, 4]], forces: [[0, 0, -15]], moments: [[0, 0, 0]] },
      { id: 'L4', group: 'G2', kind: 'line', part: GUID.g, points: [[1, 0, 4], [5, 0, 4]], forces: [[0, 0, -2], [0, 0, -6]], moments: [[0, 0, 0], [0, 0, 0]] },
      { id: 'L5', group: 'G3', kind: 'point', points: [[0, 0, 4]], forces: [[5, 0, 0]], moments: [[0, 0, 0]] },
      { id: 'L6', group: 'G3', kind: 'line', part: GUID.c1, points: [[0, 0, 0], [0, 0, 4]], forces: [[0, -3, 0], [0, -3, 0]], moments: [[0, 0, 0], [0, 0, 0]] },
      { id: 'L7', group: 'G2', kind: 'area', points: [[0, 0, 4], [6, 0, 4], [6, 5, 4]], forces: [[0, 0, -3]], moments: [[0, 0, 0]] },
    ],
  };
}

function withAnalysis(): TeklaSnapshot {
  return {
    ...base(),
    analysis: {
      name: 'Portal AM',
      nodes: [
        { id: '1', at: [0, 0, 0] }, { id: '2', at: [0, 0, 4] }, { id: '3', at: [6, 0, 0] }, { id: '4', at: [6, 0, 4] },
        { id: '5', at: [3, 0, 4] }, { id: '6', at: [3, 5, 0] }, { id: '7', at: [3, 5, 4] },
      ],
      members: [
        { part: GUID.c1, nodes: ['1', '2'], start: fixedBase, end: rigid },
        { part: GUID.c2, nodes: ['3', '4'], start: fixedBase, end: rigid },
        { part: GUID.g, nodes: ['2', '5', '4'], start: rigid, end: rigid },
        { part: GUID.b, nodes: ['5', '7'], start: pinMajor, end: rigid },
        { part: GUID.c3, nodes: ['6', '7'], start: pinnedBase, end: rigid },
      ],
      combinations: [
        { id: 'C1', name: 'ULS', factors: [{ group: 'G1', factor: 1.2 }, { group: 'G2', factor: 1.6 }] },
        { id: 'C2', name: 'ULS WIND', factors: [{ group: 'G1', factor: 1.2 }, { group: 'G2', factor: 1.6 }, { group: 'G3', factor: 1 }] },
      ],
    },
  };
}

function reactions(x: ExchangeModel): string[] {
  modelStore.clear(); resultsStore.clear();
  loadFixture(toJSONModel(x).json, modelStore.fixtureApi() as never);
  modelStore.refreshCanonicalSections();
  const b = modelStore.solveCombinations3D(true, false, true);
  if (!b || typeof b === 'string') throw new Error(String(b));
  const coord = new Map([...modelStore.nodes.values()].map((n) => [n.id, `${n.x.toFixed(3)},${n.y.toFixed(3)},${(n.z ?? 0).toFixed(3)}`]));
  const names = new Map(modelStore.model.combinations.map((c) => [c.id, c.name]));
  return [...b.perCombo.entries()].flatMap(([id, r]) => r.reactions.map((q) => `${names.get(id)}@${coord.get(q.nodeId)} ${[q.fx, q.fy, q.fz, q.mx, q.my, q.mz].map((v) => (Math.round(v * 100) / 100 + 0).toFixed(2)).join(' ')}`)).sort();
}

describe('Tekla model with its analysis model', () => {
  const read = readTekla(withAnalysis());

  it('solves to the same reactions as the same frame written in STAAD', () => {
    expect(reactions(read.model)).toEqual(reactions(staad));
  });

  it('takes the nodes, end conditions and supports Tekla states', () => {
    expect(read.model.members.map((m) => `${m.id} ${m.i}-${m.j}`).sort()).toEqual([
      'ID-B 5-7', 'ID-C1 1-2', 'ID-C2 3-4', 'ID-C3 6-7', 'ID-G#1 2-5', 'ID-G#2 5-4',
    ]);
    expect(read.model.members.find((m) => m.id === 'ID-B')!.releaseI).toEqual({ my: true });
    expect(read.model.supports.map((s) => s.node).sort()).toEqual(['1', '3', '6']);
    expect(read.model.source?.supports).toBeUndefined();
  });

  it('reads both European spellings of a wide flange as the same profile', () => {
    expect(new Set(read.model.members.filter((m) => m.id.startsWith('ID-C')).map((m) => read.model.sections.find((s) => s.id === m.section)!.catalogue))).toEqual(new Set(['HEB 300']));
  });
});

describe('Tekla physical model', () => {
  it('joins a beam stopped short of a column, and cuts the girder where the beam lands', () => {
    const s = base();
    s.parts[3] = part(GUID.b, 'beam', [3, 0, 4], [3, 4.995, 4], 'IPE300');
    const x = readTekla(s).model;
    expect(x.members.find((m) => m.id === GUID.b)!.j).toBe(x.members.find((m) => m.id === GUID.c3)!.j);
    expect(x.members.filter((m) => m.id.startsWith(GUID.g)).length).toBe(2);
    expect(x.source?.supports).toBe('absent');
  });

  it('tells the free ends, which need a support or a joint', () => {
    const r = readTekla(base());
    const free = r.report.findings.filter((f) => f.code === 'tekla.freeEnd').map((f) => f.at).sort();
    expect(free).toEqual(['@0,0,0', '@3000,5000,0', '@6000,0,0']);
  });

  it('leaves the supports added in Stabileo alone on the next read', () => {
    const x = readTekla(base()).model;
    installLinked(x, { program: 'tekla', document: 'portal' });
    const link = findLink(modelStore.model, 'tekla', 'portal')!.link;
    for (const n of ['@0,0,0', '@6000,0,0', '@3000,5000,0']) modelStore.addSupport(link.nodes[n], 'fixed3d' as never);
    expect(diffWithModel(readTekla(base()).model, { program: 'tekla', document: 'portal' }).diff.changes).toEqual([]);
  });
});

describe('Tekla names', () => {
  it('maps load group types to case types', () => {
    expect(['EUROCODE_SELF_WEIGHT', 'AISC_ROOF_LIVE_LOAD', 'IBC_LIVE_LOAD', 'EUROCODE_SNOW_LOAD', 'UBC_WIND_LOAD', 'ACI_SEISMIC_LOAD', 'BRITISH_CODE_TEMPERATURE_LOAD', 'EUROCODE_ACCIDENTAL_LOAD'].map(caseType))
      .toEqual(['D', 'Lr', 'L', 'S', 'W', 'E', 'T', 'other']);
  });

  it('writes catalogue names Tekla reads, and reads its parametric spelling', () => {
    expect(teklaProfileName({ id: '', name: 'IPE 300', catalogue: 'IPE 300', a: 1, iy: 1, iz: 1 })).toBe('IPE300');
    expect(teklaCatalogueName('l100*100*10')).toBe('L100X100X10');
  });

  it('takes a parametric concrete rectangle from its report properties, height along the part y', () => {
    const s = base();
    s.parts = [{ ...part('ID-RC', 'beam', [0, 0, 3], [5, 0, 3], '600*300'), material: 'C30/37', materialType: 'CONCRETE', profileType: 'B', props: { h: 0.6, b: 0.3 } }];
    const x = readTekla(s).model;
    expect(x.sections[0]).toMatchObject({ shape: 'rect', h: 0.6, b: 0.3 });
    expect(x.materials[0]).toMatchObject({ kind: 'concrete', e: 30000 });
  });
});

describe('Tekla changes out', () => {
  it('asks for a new profile and the end forces of a combination', () => {
    const snap = withAnalysis();
    installLinked(readTekla(snap).model, { program: 'tekla', document: snap.model.path });
    const link = findLink(modelStore.model, 'tekla', snap.model.path)!.link;
    const hea = modelStore.addSection({ name: 'IPE 360', a: 7.27e-3, iy: 1.627e-4, iz: 1.043e-5, j: 3.71e-7 } as never);
    modelStore.updateElementSection(link.members[GUID.b], hea);
    const current = exchangeFromModel(modelStore.model, { includeSelfWeight: false }).model;
    const e = { nStart: -12, nEnd: -12, vyStart: 1, vyEnd: 1, vzStart: -40.5, vzEnd: 38, mxStart: 0, mxEnd: 0, myStart: 0, myEnd: -55.25, mzStart: 0, mzEnd: 0 };
    const out = teklaChanges({ snapshot: snap, current, link, profiles: true, forces: { combination: 'ULS', byMember: new Map([[link.members[GUID.b], e]]) } });
    expect(out.changes.parts).toEqual([{ id: GUID.b, profile: 'IPE360', endForces: { shear: [40.5, 38], axial: [-12, -12], moment: [0, 55.25], combination: 'ULS' } }]);
  });
});
