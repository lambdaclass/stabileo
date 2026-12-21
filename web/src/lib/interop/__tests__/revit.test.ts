import { describe, it, expect } from 'vitest';
import { readStaad } from '../staad/read';
import { readRevit, SELF_WEIGHT_CASE } from '../revit/read';
import { revitChanges, endActions } from '../revit/changes';
import { stabileoAxes, sub, unit } from '../axes';
import { toJSONModel } from '../to-json-model';
import { installLinked } from '../update';
import { findLink } from '../link';
import { exchangeFromModel } from '../from-model';
import { modelStore, resultsStore } from '../../store';
import { loadFixture } from '../../templates/load-fixture';
import type { ExchangeModel, Vec3 } from '../exchange';
import type { RevitMember, RevitSnapshot } from '../revit/snapshot';

/** The same frame as `snapshot()`, in STAAD (Y up: Stabileo's (x, y, z) is STAAD's (x, z, −y)), the girder cut where the beam lands. */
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

function member(id: string, start: Vec3, end: Vec3, section: string, roll = 0, extra: Partial<RevitMember> = {}): RevitMember {
  const ex = unit(sub(end, start));
  const { ey, ez } = stabileoAxes(ex, roll);
  const free = [false, false, false, false, false, false] as RevitMember['releaseStart'];
  return { id, role: 'beam', start, end, ey, ez, rotation: (roll * Math.PI) / 180, section, material: 'mat-s355', releaseStart: free, releaseEnd: free, ...extra };
}

function snapshot(): RevitSnapshot {
  const c3Roll = staad.members.find((m) => m.id === '6')!.roll ?? 0;
  return {
    schema: 'stabileo.revit', version: 1, revit: '2026', document: { title: 'Portal', path: 'C:\\proj\\portal.rvt' },
    nodes: [{ id: 'node-base-1', at: [0, 0, 0] }, { id: 'node-top-7', at: [3, 5, 4] }],
    members: [
      member('C1', [0, 0, 0], [0, 0, 4], 'sec-heb300', 0, { role: 'column', physical: { id: 'p-c1', family: 'HE', type: 'HEB300' } }),
      member('C2', [6, 0, 0], [6, 0, 4], 'sec-heb300', 0, { role: 'column' }),
      member('G', [0, 0, 4], [6, 0, 4], 'sec-ipe400', 0, { role: 'girder', physical: { id: 'p-g', family: 'IPE', type: 'IPE400' } }),
      member('B', [3, 0, 4], [3, 5, 4], 'sec-ipe300', 0, { releaseStart: [false, false, false, false, true, false] }),
      member('C3', [3, 5, 0], [3, 5, 4], 'sec-heb300', c3Roll, { role: 'column' }),
    ],
    panels: [{ id: 'slab-1', role: 'floor', outline: [[0, 0, 4], [6, 0, 4], [6, 5, 4], [0, 5, 4]], openings: [], thickness: 0.2, material: 'mat-c30' }],
    sections: [
      { id: 'sec-heb300', family: 'HE', type: 'HEB300', key: 'HEB300', shape: 'IWideFlange' },
      { id: 'sec-ipe400', family: 'IPE', type: 'IPE400', key: 'IPE400', shape: 'IWideFlange' },
      { id: 'sec-ipe300', family: 'IPE', type: 'IPE300', shape: 'IWideFlange' },
    ],
    materials: [
      { id: 'mat-s355', name: 'S355', class: 'Steel', e: 210000, nu: 0.3, density: 78.5, fy: 355 },
      { id: 'mat-c30', name: 'C30/37', class: 'Concrete', e: 33000, nu: 0.2, density: 25 },
    ],
    supports: [
      { id: 'bc-1', kind: 'point', at: [0, 0, 0], dofs: ['fixed', 'fixed', 'fixed', 'fixed', 'fixed', 'fixed'], springs: [0, 0, 0, 0, 0, 0], orient: 'project' },
      { id: 'bc-2', kind: 'point', at: [6, 0, 0], dofs: ['fixed', 'fixed', 'fixed', 'fixed', 'fixed', 'fixed'], springs: [0, 0, 0, 0, 0, 0], orient: 'project' },
      { id: 'bc-3', kind: 'point', at: [3, 5, 0], dofs: ['fixed', 'fixed', 'fixed', 'released', 'released', 'released'], springs: [0, 0, 0, 0, 0, 0], orient: 'project' },
      { id: 'bc-4', kind: 'line', line: [[0, 0, 0], [6, 0, 0]], dofs: ['fixed', 'fixed', 'fixed', 'released', 'released', 'released'], springs: [0, 0, 0, 0, 0, 0], orient: 'project' },
    ],
    loadCases: [
      { id: 'lc-dead', name: 'DEAD', number: 1, nature: 'Dead', category: 'dead' },
      { id: 'lc-live', name: 'LIVE', number: 2, nature: 'Live', category: 'live' },
      { id: 'lc-wind', name: 'WIND', number: 3, nature: 'Wind', category: 'wind' },
    ],
    loads: [
      { id: 'l1', case: 'lc-dead', kind: 'line', host: 'G', orient: 'project', points: [[0, 0, 4], [6, 0, 4]], forces: [[0, 0, -10], [0, 0, -10]], moments: [[0, 0, 0], [0, 0, 0]] },
      { id: 'l2', case: 'lc-dead', kind: 'point', orient: 'project', points: [[3, 5, 4]], forces: [[0, 0, -20]], moments: [[0, 0, 0]] },
      { id: 'l3', case: 'lc-live', kind: 'point', host: 'B', orient: 'project', points: [[3, 2.5, 4]], forces: [[0, 0, -15]], moments: [[0, 0, 0]] },
      { id: 'l4', case: 'lc-live', kind: 'line', host: 'G', orient: 'project', points: [[5, 0, 4], [1, 0, 4]], forces: [[0, 0, -6], [0, 0, -2]], moments: [[0, 0, 0], [0, 0, 0]] },
      { id: 'l5', case: 'lc-wind', kind: 'point', orient: 'workplane', plane: { ex: [0, 1, 0], ey: [-1, 0, 0], ez: [0, 0, 1] }, points: [[0, 0, 4]], forces: [[0, -5, 0]], moments: [[0, 0, 0]] },
      { id: 'l6', case: 'lc-wind', kind: 'line', host: 'C1', orient: 'host', points: [[0, 0, 0], [0, 0, 4]], forces: [[0, 3, 0], [0, 3, 0]], moments: [[0, 0, 0], [0, 0, 0]] },
      { id: 'l7', case: 'lc-live', kind: 'area', orient: 'project', points: [[0, 0, 4]], forces: [[0, 0, -3]], moments: [[0, 0, 0]], outline: [[0, 0, 4], [6, 0, 4], [6, 5, 4]] },
    ],
    combinations: [
      { id: 'co-uls', name: 'ULS', factors: [{ of: 'lc-dead', factor: 1.2 }, { of: 'lc-live', factor: 1.6 }] },
      { id: 'co-wind', name: 'ULS WIND', factors: [{ of: 'co-uls', factor: 1 }, { of: 'lc-wind', factor: 1 }] },
    ],
  };
}

function reactions(x: ExchangeModel): string[] {
  const { json } = toJSONModel(x);
  modelStore.clear(); resultsStore.clear();
  loadFixture(json, modelStore.fixtureApi() as never);
  modelStore.refreshCanonicalSections();
  const b = modelStore.solveCombinations3D(true, false, true);
  if (!b || typeof b === 'string') throw new Error(String(b));
  const coord = new Map([...modelStore.nodes.values()].map((n) => [n.id, `${n.x.toFixed(3)},${n.y.toFixed(3)},${(n.z ?? 0).toFixed(3)}`]));
  const names = new Map(modelStore.model.combinations.map((c) => [c.id, c.name]));
  return [...b.perCombo.entries()].flatMap(([id, r]) => r.reactions.map((q) => `${names.get(id)}@${coord.get(q.nodeId)} ${[q.fx, q.fy, q.fz, q.mx, q.my, q.mz].map((v) => (Math.round(v * 100) / 100 + 0).toFixed(2)).join(' ')}`)).sort();
}

describe('Revit analytical model in', () => {
  const read = readRevit(snapshot());
  const x = read.model;

  it('solves to the same reactions as the same frame written in STAAD', () => {
    expect(reactions(x)).toEqual(reactions(staad));
  });

  it('cuts the girder where the beam lands, keeping each end its release', () => {
    expect(x.members.map((m) => `${m.id} ${m.i}-${m.j}`).sort()).toEqual([
      'B @3000,0,4000-node-top-7', 'C1 node-base-1-@0,0,4000', 'C2 @6000,0,0-@6000,0,4000', 'C3 @3000,5000,0-node-top-7',
      'G#1 @0,0,4000-@3000,0,4000', 'G#2 @3000,0,4000-@6000,0,4000',
    ]);
    expect(x.members.find((m) => m.id === 'B')!.releaseI).toEqual({ my: true });
  });

  it('reads a vertical member turned a quarter as a roll of 90 degrees', () => {
    const turned = readRevit({ ...snapshot(), members: [{ ...snapshot().members[0], ey: [1, 0, 0], ez: [0, 1, 0] }] }).model;
    expect(turned.members[0].roll).toBe(90);
  });

  it('takes catalogue profiles by their exchange name or type name', () => {
    expect(x.sections.map((s) => s.catalogue).sort()).toEqual(['HEB 300', 'IPE 300', 'IPE 400']);
  });

  it('adds self-weight to the first dead case, and says so', () => {
    expect(x.loadCases.find((c) => c.id === 'lc-dead')!.selfWeight).toEqual({ axis: 'Z', factor: -1 });
    expect(read.report.findings.some((f) => f.code === 'revit.selfWeight')).toBe(true);
    const noDead = readRevit({ ...snapshot(), loadCases: snapshot().loadCases.filter((c) => c.category !== 'dead'), loads: [], combinations: [] }).model;
    expect(noDead.loadCases[0]).toMatchObject({ id: SELF_WEIGHT_CASE, type: 'D', selfWeight: { axis: 'Z', factor: -1 } });
  });

  it('expands a combination of combinations into its cases', () => {
    expect(x.combinations.find((c) => c.id === 'co-wind')!.factors).toEqual([
      { case: 'lc-dead', factor: 1.2 }, { case: 'lc-live', factor: 1.6 }, { case: 'lc-wind', factor: 1 },
    ]);
  });

  it('reports what it leaves out (line supports) and reads area loads over floors', () => {
    const codes = read.report.findings.filter((f) => f.level === 'skipped').map((f) => f.code).sort();
    expect(codes).toEqual(['revit.supportKind']);
    expect(x.loads.filter((l) => l.kind === 'area')).toEqual([{ kind: 'area', case: 'lc-live', outline: [[0, 0, 4], [6, 0, 4], [6, 5, 4]], f: [0, 0, -3] }]);
  });

  it('skips a member with no section it can read, and says which', () => {
    const s = snapshot();
    s.sections.push({ id: 'sec-odd', family: 'Custom', type: 'Odd' });
    s.members.push(member('X', [0, 5, 0], [0, 5, 4], 'sec-odd'));
    const r = readRevit(s);
    expect(r.model.members.some((m) => m.id === 'X')).toBe(false);
    expect(r.report.findings).toContainEqual(expect.objectContaining({ code: 'revit.noSection', at: 'X' }));
  });
});

describe('Revit changes out', () => {
  it('asks for the sections changed in Stabileo, whole members only', () => {
    const snap = snapshot();
    installLinked(readRevit(snap).model, { program: 'revit', document: snap.document.path });
    const link = findLink(modelStore.model, 'revit', snap.document.path)!.link;
    const ipe450 = modelStore.addSection({ name: 'IPE 450', a: 9.88e-3, iy: 3.374e-4, iz: 1.676e-5, j: 6.69e-7 } as never);
    modelStore.updateElementSection(link.members['B'], ipe450);
    modelStore.updateElementSection(link.members['G#1'], ipe450);
    const current = exchangeFromModel(modelStore.model, { includeSelfWeight: false }).model;
    const out = revitChanges({ snapshot: snap, current, link, sections: true });
    expect(out.changes.members).toEqual([{ id: 'B', section: { name: 'IPE 450', catalogue: 'IPE 450' } }]);
    expect(out.findings).toContainEqual(expect.objectContaining({ code: 'revitOut.piecesDiffer', at: 'G' }));
  });

  it('writes end actions: the start with every sign turned, the end as it is', () => {
    const e = { nStart: 10, nEnd: 10, vyStart: 2, vyEnd: -3, vzStart: 4, vzEnd: 5, mxStart: 0, mxEnd: 0, myStart: 6, myEnd: -7, mzStart: 1, mzEnd: 2 };
    expect(endActions(e)).toEqual({ start: { f: [-10, -2, -4], m: [0, -6, -1] }, end: { f: [10, -3, 5], m: [0, -7, 2] } });
  });

  it('sends forces of a member cut in pieces from its first start and its last end', () => {
    const snap = snapshot();
    installLinked(readRevit(snap).model, { program: 'revit', document: snap.document.path });
    const link = findLink(modelStore.model, 'revit', snap.document.path)!.link;
    const current = exchangeFromModel(modelStore.model, { includeSelfWeight: false }).model;
    const f = (k: number) => ({ nStart: k, nEnd: k, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0 });
    const byMember = new Map([[link.members['G#1'], f(1)], [link.members['G#2'], f(2)]]);
    const out = revitChanges({ snapshot: snap, current, link, sections: false, forces: { combination: 'ULS', byMember } });
    const g = out.changes.members.find((m) => m.id === 'G')!;
    expect(g.forces).toEqual({ start: { f: [-1, 0, 0], m: [0, 0, 0] }, end: { f: [2, 0, 0], m: [0, 0, 0] }, combination: 'ULS' });
  });
});
