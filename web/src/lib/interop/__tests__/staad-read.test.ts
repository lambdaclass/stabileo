import { describe, it, expect } from 'vitest';
import { readStaad } from '../staad/read';
import { rollFromBeta, staadDefaultAxes, toStabileo, betaFromRoll } from '../staad/axes';
import { rollAxes, stabileoAxes, scale } from '../axes';
import type { Vec3 } from '../exchange';

const close = (a: Vec3, b: Vec3, tol = 1e-9) => a.every((v, k) => Math.abs(v - b[k]!) < tol);

describe('STAAD member axes', () => {
  const dirs: Vec3[] = [[1, 0, 0], [0, 0, 1], [1, 0, 1], [0, 1, 0], [0, -1, 0], [3, 4, 0], [1, 2, 3], [-2, 1, 0.5], [0, 0, -1]];
  for (const zUp of [false, true]) {
    for (const d of dirs) {
      for (const beta of [0, 30, 90, 180, 270, 352.8]) {
        it(`${zUp ? 'Z' : 'Y'} up, member along ${d.join(',')}, BETA ${beta}: STAAD y is Stabileo z and STAAD z is Stabileo −y`, () => {
          const len = Math.hypot(...d);
          const x: Vec3 = [d[0] / len, d[1] / len, d[2] / len];
          const st = staadDefaultAxes(x, zUp);
          const r = rollAxes(st.y, st.z, beta);
          const roll = rollFromBeta(x, beta, zUp);
          const s = stabileoAxes(toStabileo(x, zUp), roll);
          expect(close(s.ez, toStabileo(r.ey, zUp), 1e-6)).toBe(true);
          expect(close(s.ey, scale(toStabileo(r.ez, zUp), -1), 1e-6)).toBe(true);
          const back = betaFromRoll(toStabileo(x, zUp), roll, zUp);
          expect(((back - beta) % 360 + 540) % 360 - 180).toBeCloseTo(0, 6);
        });
      }
    }
  }

  it('Y up: a column has local z along +Z, a beam keeps local y up', () => {
    expect(close(staadDefaultAxes([0, 1, 0], false).z, [0, 0, 1])).toBe(true);
    expect(close(staadDefaultAxes([0, -1, 0], false).z, [0, 0, 1])).toBe(true);
    expect(staadDefaultAxes([1, 0, 0], false).y[1]).toBeGreaterThan(0.99);
  });
});

const FRAME = `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0; 2 0 4 0; 3 6 4 0; 4 6 0 0
MEMBER INCIDENCES
1 1 2; 2 2 3; 3 4 3
DEFINE MATERIAL START
ISOTROPIC STEEL
E 2.05e+08
POISSON 0.3
DENSITY 76.8195
TYPE STEEL
STRENGTH FY 250000 FU 400000
END DEFINE MATERIAL
MEMBER PROPERTY
1 3 PRIS YD 0.4 ZD 0.3
2 PRIS AX 0.01 IX 2e-6 IY 3e-5 IZ 4e-4
CONSTANTS
MATERIAL STEEL ALL
BETA 90 MEMB 1
MEMBER RELEASE
2 START MZ
SUPPORTS
1 FIXED
4 FIXED BUT MX MY MZ KFY 1000
LOAD 1 LOADTYPE Dead TITLE DEAD
SELFWEIGHT Y -1
MEMBER LOAD
2 UNI GY -10
2 CON Y -5 2
JOINT LOAD
2 FX 7 MZ 3
LOAD 2 LOADTYPE Live TITLE LIVE
MEMBER LOAD
2 LIN Y 0 0 -6
LOAD COMB 3 ULS
1 1.2 2 1.6
PERFORM ANALYSIS
FINISH
`;

describe('reading a STAAD input file', () => {
  const { model, report } = readStaad(FRAME, 'frame.std');

  it('turns Y up into Z up: x stays, Stabileo y is −STAAD Z, Stabileo z is STAAD Y', () => {
    expect(model.nodes.find((n) => n.id === '3')).toMatchObject({ x: 6, y: 0, z: 4 });
  });

  it('reads a defined material in kN/m² as MPa, its strengths included', () => {
    expect(model.materials).toHaveLength(1);
    expect(model.materials[0]).toMatchObject({ e: 205000, nu: 0.3, rho: 76.8195, fy: 250, fu: 400, kind: 'steel' });
  });

  it('keeps STAAD IZ as the strong-axis inertia: Stabileo iy', () => {
    const pris = model.sections.find((s) => s.a === 0.01)!;
    expect(pris).toMatchObject({ iy: 4e-4, iz: 3e-5, j: 2e-6 });
    const rect = model.sections.find((s) => s.shape === 'rect')!;
    expect(rect).toMatchObject({ h: 0.4, b: 0.3 });
    expect(rect.iy).toBeCloseTo((0.3 * 0.4 ** 3) / 12, 12);
  });

  it('a release about STAAD MZ frees Stabileo my', () => {
    expect(model.members.find((m) => m.id === '2')!.releaseI).toEqual({ my: true });
  });

  it('a spring in FY is a spring along Stabileo z, and the freed moments are free', () => {
    const s = model.supports.find((q) => q.node === '4')!;
    expect(s.fixed).toEqual({ tx: true, ty: true, tz: false, rx: false, ry: false, rz: false });
    expect(s.springs).toEqual({ tz: 1000 });
  });

  it('reads loads into Stabileo axes', () => {
    const uni = model.loads.find((l) => l.kind === 'memberLine' && l.frame === 'global')!;
    expect(uni).toMatchObject({ q1: [0, 0, -10], q2: [0, 0, -10] });
    const con = model.loads.find((l) => l.kind === 'memberPoint')!;
    expect(con).toMatchObject({ frame: 'local', p: [0, 0, -5], a: 2 });
    const joint = model.loads.find((l) => l.kind === 'nodal')!;
    expect(joint).toMatchObject({ f: [7, 0, 0], m: [0, -3, 0] });
    expect(model.loadCases[0]!.selfWeight).toEqual({ axis: 'Z', factor: -1 });
  });

  it('a LIN load with only its third value is a triangle peaking at midspan', () => {
    const tri = model.loads.filter((l) => l.case === 'L2');
    expect(tri).toHaveLength(2);
    expect(tri[0]).toMatchObject({ q1: [0, 0, 0], q2: [0, 0, -6], a: 0, b: 3 });
    expect(tri[1]).toMatchObject({ q1: [0, 0, -6], q2: [0, 0, 0], a: 3, b: 6 });
  });

  it('keeps the combination with the cases it names', () => {
    expect(model.combinations).toEqual([{ id: 'C3', name: 'ULS', factors: [{ case: 'L1', factor: 1.2 }, { case: 'L2', factor: 1.6 }] }]);
  });

  it('reports nothing it could not read in a file it fully understands', () => {
    expect(report.findings.filter((f) => f.level !== 'approximated')).toEqual([]);
  });
});

describe('STAAD physical members, reference loads and repeated loads', () => {
  const text = `STAAD SPACE
UNIT METER KN
JOINT COORDINATES
1 0 0 0 4 9 0 0
MEMBER INCIDENCES
1 1 2 3
DEFINE PMEMBER
1 TO 3 PMEMBER 1
PMEMBER PROPERTY EUROPEAN
1 TABLE ST IPE300
SUPPORTS
1 4 PINNED
DEFINE REFERENCE LOADS
LOAD R1 LOADTYPE Dead TITLE REF
MEMBER LOAD
2 UNI GY -2
END DEFINE REFERENCE LOADS
LOAD 1 LOADTYPE Dead TITLE D
PMEMBER LOAD
1 UNI GY -10 1.5 7.5
REFERENCE LOAD
R1 0.5
LOAD 2 LOADTYPE Live TITLE L
JOINT LOAD
2 FY -3
LOAD 3 TITLE 1.2D+1.6L
REPEAT LOAD
1 1.2 2 1.6
PERFORM ANALYSIS
FINISH
`;
  const { model, report } = readStaad(text);

  it('generates the joints and the members between the first and the last', () => {
    expect(model.nodes.map((n) => n.x)).toEqual([0, 3, 6, 9]);
    expect(model.members.map((m) => `${m.i}-${m.j}`)).toEqual(['1-2', '2-3', '3-4']);
  });

  it('gives every analytical member the physical member property, from the catalogue', () => {
    expect(new Set(model.members.map((m) => m.section)).size).toBe(1);
    expect(model.sections[0]!.catalogue).toBe('IPE 300');
  });

  it('splits a physical member load over the members it spans', () => {
    const own = model.loads.filter((l) => l.case === 'L1' && l.kind === 'memberLine' && Math.abs(l.q1[2] + 10) < 1e-9);
    expect(own.map((l) => [l.kind === 'memberLine' && l.member, l.kind === 'memberLine' && (l.a ?? 0), l.kind === 'memberLine' && (l.b ?? 3)])).toEqual([
      ['1', 1.5, 3], ['2', 0, 3], ['3', 0, 1.5],
    ]);
  });

  it('adds a reference load to the case with its factor', () => {
    const ref = model.loads.filter((l) => l.case === 'L1' && l.kind === 'memberLine' && Math.abs(l.q1[2] + 1) < 1e-9);
    expect(ref).toHaveLength(1);
  });

  it('turns a REPEAT LOAD into a combination of the cases it repeats', () => {
    expect(model.loadCases.map((c) => c.id)).toEqual(['L1', 'L2']);
    expect(model.combinations[0]).toMatchObject({ name: '1.2D+1.6L', factors: [{ case: 'L1', factor: 1.2 }, { case: 'L2', factor: 1.6 }] });
    expect(model.analysis?.combinations).toBe('solveEach');
    expect(report.findings.some((f) => f.code === 'staad.repeatLoad')).toBe(true);
  });
});

describe('what the reader cannot use is reported, with its line', () => {
  it('an unknown profile blocks, and says which and where', () => {
    const { report } = readStaad(`STAAD SPACE\nUNIT METER KN\nJOINT COORDINATES\n1 0 0 0; 2 1 0 0\nMEMBER INCIDENCES\n1 1 2\nMEMBER PROPERTY AMERICAN\n1 TABLE ST W99X999\nFINISH\n`);
    const unknown = report.findings.find((f) => f.code === 'staad.profileUnknown')!;
    expect(unknown).toMatchObject({ level: 'blocking', params: { name: 'W99X999' }, at: '8' });
  });

  it('a floor load whose ranges hold no floor is skipped and named, not dropped in silence', () => {
    const { report } = readStaad(`STAAD SPACE\nUNIT METER KN\nJOINT COORDINATES\n1 0 0 0; 2 1 0 0\nMEMBER INCIDENCES\n1 1 2\nMEMBER PROPERTY\n1 PRIS YD 0.3 ZD 0.2\nLOAD 1 TITLE D\nFLOOR LOAD\nYRANGE 0 1 FLOAD -2\nFINISH\n`);
    expect(report.findings.some((f) => f.code === 'staad.floorNotPlaced' && f.level === 'skipped')).toBe(true);
  });

  it('a floor load is an area load over its ranges, at the level of the joints it holds, in feet too', () => {
    const grid = `STAAD SPACE\nUNIT FEET KIP\nJOINT COORDINATES\n1 0 10 0; 2 20 10 0; 3 20 10 15; 4 0 10 15; 5 0 0 0\nMEMBER INCIDENCES\n1 1 2; 2 2 3; 3 3 4; 4 4 1; 5 5 1\nMEMBER PROPERTY\n1 TO 5 PRIS YD 1 ZD 1\nLOAD 1 TITLE D\nFLOOR LOAD\nYRANGE 9 11 FLOAD -0.1 XRANGE 0 20 ZRANGE 0 15 GY\nFINISH\n`;
    const x = readStaad(grid).model;
    const area = x.loads.find((l) => l.kind === 'area')!;
    expect(area.kind).toBe('area');
    if (area.kind !== 'area') return;
    const ft = 0.3048, ksf = 4.4482216152605 / ft ** 2;
    expect(area.f[2]).toBeCloseTo(-0.1 * ksf, 9);
    expect(area.outline.map((p) => p.map((c) => Math.round(c / ft * 1e6) / 1e6))).toEqual([[0, 0, 10], [20, 0, 10], [20, -15, 10], [0, -15, 10]]);
  });

  it('American angles, round HSS and pipes are found by STAAD\'s names', async () => {
    const { tableSection } = await import('../staad/properties');
    expect(tableSection('a', 'ST', 'L25254', 'american', 0).section?.catalogue).toBe('AISC L2-1/2x2-1/2x1/4');
    expect(tableSection('b', 'ST', 'HSSP6.625X0.188', 'american', 0).section?.catalogue).toBe('AISC HSS6.625x0.188');
    expect(tableSection('c', 'ST', 'PIPS30', 'american', 0).section?.catalogue).toBe('AISC Pipe3STD');
    expect(tableSection('d', 'ST', 'W14X90', 'american', 0).section?.catalogue).toBe('AISC W14x90');
    expect(tableSection('e', 'ST', 'HE300B', 'european', 0).section?.catalogue).toBe('HEB 300');
  });
});
