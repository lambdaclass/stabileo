import { describe, it, expect, beforeEach } from 'vitest';
import { readStaad } from '../staad/read';
import { writeStaad } from '../staad/write';
import { toJSONModel } from '../to-json-model';
import { exchangeFromModel } from '../from-model';
import { modelStore, resultsStore } from '../../store';
import { loadFixture } from '../../templates/load-fixture';
import type { ExchangeModel } from '../exchange';

const E = 2e8, IY = 3e-5, IZ = 4e-4, L = 5, W = 10;

const cantilever = (body: string) => `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 ${body}
MEMBER INCIDENCES
1 1 2
DEFINE MATERIAL START
ISOTROPIC M
E ${E}
POISSON 0.3
DENSITY 0
END DEFINE MATERIAL
MEMBER PROPERTY
1 PRIS AX 0.01 IX 1e-5 IY ${IY} IZ ${IZ}
CONSTANTS
MATERIAL M ALL
`;

function solveTip(text: string): { ux: number; uy: number; uz: number } {
  const { model, report } = readStaad(text);
  expect(report.findings.filter((f) => f.level === 'blocking')).toEqual([]);
  const { json } = toJSONModel(model);
  modelStore.clear(); resultsStore.clear();
  loadFixture(json, modelStore.fixtureApi() as never);
  const bundle = modelStore.solveCombinations3D(false, false, true);
  if (!bundle || typeof bundle === 'string') throw new Error(String(bundle));
  const res = [...bundle.perCase.values()][0]!;
  const tip = res.displacements.find((d) => d.nodeId === 2)!;
  return { ux: tip.ux, uy: tip.uy, uz: tip.uz };
}

describe('a STAAD model solves in Stabileo with STAAD\'s stiffness about the axis STAAD bends it', () => {
  beforeEach(() => { modelStore.clear(); resultsStore.clear(); });
  const tip = (i: number) => (W * L ** 4) / (8 * E / 1000 * 1000 * i);

  it('a beam along X under GY bends about STAAD z, with IZ', () => {
    const d = solveTip(`${cantilever(`${L} 0 0`)}SUPPORTS\n1 FIXED\nLOAD 1 TITLE W\nMEMBER LOAD\n1 UNI GY -${W}\nPERFORM ANALYSIS\nFINISH\n`);
    expect(d.uz).toBeCloseTo(-tip(IZ), 6);
  });

  it('a column along Y under GX bends about STAAD z with BETA 0, and about STAAD y with BETA 90', () => {
    const at0 = solveTip(`${cantilever(`0 ${L} 0`)}SUPPORTS\n1 FIXED\nLOAD 1 TITLE W\nMEMBER LOAD\n1 UNI GX ${W}\nPERFORM ANALYSIS\nFINISH\n`);
    expect(at0.ux).toBeCloseTo(tip(IZ), 6);
    const at90 = solveTip(`${cantilever(`0 ${L} 0`)}BETA 90 MEMB 1\nSUPPORTS\n1 FIXED\nLOAD 1 TITLE W\nMEMBER LOAD\n1 UNI GX ${W}\nPERFORM ANALYSIS\nFINISH\n`);
    expect(at90.ux).toBeCloseTo(tip(IY), 6);
  });

  it('a local load along STAAD y on a beam acts along its strong axis', () => {
    const d = solveTip(`${cantilever(`${L} 0 0`)}SUPPORTS\n1 FIXED\nLOAD 1 TITLE W\nMEMBER LOAD\n1 UNI Y -${W}\nPERFORM ANALYSIS\nFINISH\n`);
    expect(d.uz).toBeCloseTo(-tip(IZ), 6);
  });
});

const FRAME = `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 0 4 0; 3 6 4 0; 4 6 0 0; 5 6 4 5; 6 6 0 5
MEMBER INCIDENCES
1 1 2; 2 2 3; 3 4 3; 4 3 5; 5 6 5
DEFINE MATERIAL START
ISOTROPIC STEEL
E 2.05e+08
POISSON 0.3
DENSITY 76.8195
TYPE STEEL
STRENGTH FY 250000 FU 400000
END DEFINE MATERIAL
MEMBER PROPERTY EUROPEAN
1 3 5 TABLE ST HE300B
2 4 TABLE ST IPE300
CONSTANTS
MATERIAL STEEL ALL
BETA 90 MEMB 1 3
BETA 30 MEMB 4
MEMBER RELEASE
2 START MZ
4 END MY MZ
SUPPORTS
1 FIXED
4 PINNED
6 FIXED BUT MX MY MZ KFY 1000
LOAD 1 LOADTYPE Dead TITLE DEAD
SELFWEIGHT Y -1
MEMBER LOAD
2 UNI GY -10
2 CON Y -5 2
4 TRAP GY -2 -4 1 4
JOINT LOAD
2 FX 7 MZ 3
LOAD 2 LOADTYPE Wind TITLE WIND
MEMBER LOAD
1 UNI GX 3
LOAD COMB 3 ULS
1 1.2 2 1.6
PERFORM ANALYSIS
FINISH
`;

function comparable(x: ExchangeModel) {
  const nodes = new Map(x.nodes.map((n) => [n.id, n]));
  const r = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
  return {
    nodes: x.nodes.map((n) => [r(n.x), r(n.y), r(n.z)]).sort(),
    members: x.members.map((m) => {
      const s = x.sections.find((q) => q.id === m.section)!;
      const a = nodes.get(m.i)!, b = nodes.get(m.j)!;
      return [r(a.x), r(a.z), r(b.x), r(b.z), r(m.roll ?? 0), r(s.a), r(s.iy), r(s.iz), m.kind, JSON.stringify(m.releaseI ?? {}), JSON.stringify(m.releaseJ ?? {})];
    }).sort(),
    supports: x.supports.map((s) => JSON.stringify([s.fixed, s.springs ?? {}])).sort(),
    loads: x.loads.map((l) => JSON.stringify({ ...l, case: undefined, member: undefined, node: undefined }, (_k, v) => (typeof v === 'number' ? r(v) : v))).sort(),
    cases: x.loadCases.map((c) => [c.name, c.type, JSON.stringify(c.selfWeight ?? null)]),
    combinations: x.combinations.map((c) => [c.name, c.factors.map((f) => f.factor)]),
    materials: x.materials.map((m) => [r(m.e), m.nu, r(m.rho), m.fy, m.fu, m.kind]),
  };
}

describe('STAAD out and back in', () => {
  it('writing what was read and reading it again gives the same model', () => {
    const first = readStaad(FRAME).model;
    const { text } = writeStaad(first);
    const again = readStaad(text);
    expect(again.report.findings.filter((f) => f.level !== 'approximated')).toEqual([]);
    expect(comparable(again.model)).toEqual(comparable(first));
  });

  it('a model on screen goes out to STAAD and comes back the same', () => {
    const first = readStaad(FRAME).model;
    const { json } = toJSONModel(first);
    modelStore.clear();
    loadFixture(json, modelStore.fixtureApi() as never);
    const out = exchangeFromModel(modelStore.model, { includeSelfWeight: false });
    expect(out.report.findings).toEqual([]);
    const back = readStaad(writeStaad(out.model).text).model;
    expect(comparable(back)).toEqual(comparable(first));
  });

  it('writes catalogue profiles by STAAD\'s table names and anything else as PRIS', () => {
    const { text } = writeStaad(readStaad(FRAME).model);
    expect(text).toContain('MEMBER PROPERTY EUROPEAN');
    expect(text).toMatch(/TABLE ST HE300B/);
    expect(text).toMatch(/TABLE ST IPE300/);
  });
});
