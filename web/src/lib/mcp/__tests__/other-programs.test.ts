/** Models of other programs in and out, judged by their results: a file that opens and solves another structure is worse than one refused. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { copyFileSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session, STEEL } from './helpers';
import { caseInput } from '../case-input';

const FIXTURES = join(import.meta.dirname, '../../../../../connect/fixtures');
const WEIGHED = `STAAD SPACE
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
END DEFINE MATERIAL
MEMBER PROPERTY AMERICAN
1 TO 3 PRIS YD 0.3 ZD 0.3
CONSTANTS
MATERIAL STEEL ALL
MEMBER RELEASE
2 BOTH MX MY MZ
SUPPORTS
1 4 FIXED
LOAD 1 LOADTYPE Dead TITLE DEAD
SELFWEIGHT Y -1
LOAD 2 LOADTYPE Live TITLE LIVE
MEMBER LOAD
2 UNI GY -5
PERFORM ANALYSIS
FINISH
`;
let root: string;
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'mcp-interop-'))); process.env.STABILEO_MCP_DIR = root; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

const frame = {
  name: 'Portal',
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }, { id: 3, x: 6, y: 0, z: 4 }, { id: 4, x: 6, y: 0, z: 0 }, { id: 5, x: 0, y: 5, z: 4 }, { id: 6, x: 0, y: 5, z: 0 }],
  materials: [STEEL],
  sections: [{ id: 1, name: 'HEB 200' }, { id: 2, name: 'IPE 300' }],
  elements: [
    { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, materialId: 1, sectionId: 2, end_j: 'pinned' },
    { id: 3, type: 'frame', nodeI: 4, nodeJ: 3, materialId: 1, sectionId: 1 }, { id: 4, type: 'frame', nodeI: 2, nodeJ: 5, materialId: 1, sectionId: 2 },
    { id: 5, type: 'frame', nodeI: 6, nodeJ: 5, materialId: 1, sectionId: 1, roll_deg: 90 },
  ],
  supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 4, type: 'fixed3d' }, { nodeId: 6, type: 'fixed3d' }],
  load_cases: [{ id: 1, name: 'Dead', type: 'D' }, { id: 2, name: 'Live', type: 'L' }, { id: 3, name: 'Wind', type: 'W' }],
  combinations: [{ name: 'ULS', factors: { 1: 1.2, 2: 1.6, 3: 0.5 } }],
};
const loads = {
  add_member_loads: [{ members: [2], qz: -12, case: 2 }, { members: [4], qz: -8, case: 2 }, { members: [1], qx: 3, case: 3, frame: 'global' }],
  add_nodal_loads: [{ node: 3, fy: 9, mz: 4, case: 3 }],
};

async function built(s: ReturnType<typeof session>) {
  await s.call('create_model', frame);
  await s.call('edit_model', loads);
}
const numbers = (r: any) => [...r.cases, ...r.combinations].map((c: any) => ({ name: c.name, sum: c.reactions_sum_kN, moved: c.largest_displacement?.total_mm }));

describe('a model written for another program and read back gives the same results', () => {
  for (const [format, file] of [['sap2000', 'p.s2k'], ['etabs', 'p.e2k'], ['staad', 'p.std'], ['saf', 'p.xlsx'], ['ifc', 'p.ifc']] as const) {
    it(format, async () => {
      const s = session();
      await built(s);
      const ours = numbers(await s.call('solve', { self_weight: true }));
      const out = await s.call('export_model', { format, file });
      expect(out.not_carried.skipped, JSON.stringify(out.not_carried)).toBe(0);
      const back = await s.call('import_model', { file });
      expect(back.not_carried.skipped, JSON.stringify(back.not_carried)).toBe(0);
      expect(back.analysable).toBe('yes, as the project');
      const theirs = numbers(await s.call('solve'));
      expect(theirs.length).toBeGreaterThanOrEqual(ours.length);
      for (const a of ours) {
        const b = theirs.find((x) => x.name.toLowerCase() === a.name.toLowerCase())!;
        expect(b, `${a.name} in ${theirs.map((x) => x.name).join(', ')}`).toBeTruthy();
        for (const k of ['fx', 'fy', 'fz'] as const) expect(Math.abs(b.sum[k] - a.sum[k]), `${a.name} ${k}: ${a.sum[k]} against ${b.sum[k]}`).toBeLessThan(0.002 * Math.max(1, Math.abs(a.sum.fz)));
        expect(Math.abs(b.moved / a.moved - 1), `${a.name} moved ${a.moved} against ${b.moved}`).toBeLessThan(0.005);
      }
    }, 60_000);
  }
});

describe('files of other programs', () => {
  it('a SAP2000 and an ETABS file open and solve, their self-weight in the case they state', async () => {
    for (const f of ['stabileo-portal.s2k', 'stabileo-portal.e2k']) {
      copyFileSync(join(FIXTURES, f), join(root, f));
      const s = session();
      const m = await s.call('import_model', { file: f });
      expect(m.read_from).toBe(f.endsWith('s2k') ? 'SAP2000' : 'ETABS');
      expect(m.summary.members).toBe(10);
      const r = await s.call('solve');
      expect(r.self_weight.in_cases.join()).toMatch(/dead/i);
      const dead = r.cases.find((c: any) => /dead/i.test(c.name));
      expect(dead.reactions_sum_kN.fz).toBeGreaterThan(0);
      expect(dead.verification.status ?? dead.verification).toBe('certified');
    }
  });

  it('a file without self-weight is not given one', async () => {
    const s = session();
    const m = await s.call('import_model', { text: 'STAAD SPACE\nUNIT METER KN\nJOINT COORDINATES\n1 0 0 0; 2 5 0 0\nMEMBER INCIDENCES\n1 1 2\nDEFINE MATERIAL START\nISOTROPIC M\nE 2E8\nPOISSON 0.3\nDENSITY 77\nEND DEFINE MATERIAL\nMEMBER PROPERTY\n1 PRIS AX 0.01 IX 1e-5 IY 3e-5 IZ 4e-4\nCONSTANTS\nMATERIAL M ALL\nSUPPORTS\n1 FIXED\nLOAD 1 TITLE W\nMEMBER LOAD\n1 UNI GY -10\nPERFORM ANALYSIS\nFINISH\n' });
    expect(m.read_from).toBe('STAAD.Pro');
    const c = (await s.call('solve')).cases[0];
    expect(c.reactions_sum_kN.fz).toBeCloseTo(50, 6);
    expect(c.largest_displacement.uz_mm).toBeCloseTo(-(10 * 5 ** 4) / (8 * 2e8 * 4e-4) * 1000, 3);
  });

  it('what a file cannot be read for is said, and nothing is left in the session', async () => {
    const s = session();
    writeFileSync(join(root, 'x.s2k'), 'TABLE:  "PROGRAM CONTROL"\n   ProgramName=SAP2000   CurrUnits="KN, m, C"\n');
    expect(await s.refusal('import_model', { file: 'x.s2k' })).toMatch(/cannot be used|could not be read|no members/);
    writeFileSync(join(root, 'x.json'), '{"a":1}');
    expect(await s.refusal('import_model', { file: 'x.json' })).toMatch(/Revit.*Tekla/s);
    writeFileSync(join(root, 'x.xlsx'), 'not a workbook');
    expect(await s.refusal('import_model', { file: 'x.xlsx' })).toMatch(/could not be read|cannot be used/);
    expect((await s.call('list_models')).models).toHaveLength(0);
  });
});

describe('compare_results', () => {
  const s2kModel = 'TABLE:  "PROGRAM CONTROL"\n   ProgramName=SAP2000   Version=20.0.0   CurrUnits="KN, m, C"\n';
  it('sets SAP2000\'s own numbers beside Stabileo\'s, and names the one that is off', async () => {
    const s = session();
    await built(s);
    await s.call('export_model', { format: 'sap2000', file: 'p.s2k' });
    await s.call('import_model', { file: 'p.s2k' });
    const r = await s.call('solve');
    const live = r.cases.find((c: any) => /live/i.test(c.name));
    const results = (fz: number) => `${s2kModel}\nTABLE:  "BASE REACTIONS"\n   OutputCase="${live.name}"   CaseType=LinStatic   GlobalFX=${live.reactions_sum_kN.fx}   GlobalFY=${live.reactions_sum_kN.fy}   GlobalFZ=${fz}   GlobalMX=0   GlobalMY=0   GlobalMZ=0   GlobalX=0   GlobalY=0   GlobalZ=0\n`;
    writeFileSync(join(root, 'good.s2k'), results(112));
    const good = await s.call('compare_results', { results: 'good.s2k' });
    const base = good.families.find((f: any) => f.family === 'base');
    expect(good.program).toBe('SAP2000');
    expect(base.largest.find((d: any) => d.component === 'FZ')).toMatchObject({ theirs: 112, stabileo: 112 });
    writeFileSync(join(root, 'bad.s2k'), results(124));
    const bad = await s.call('compare_results', { results: 'bad.s2k' });
    expect(bad.verdict).toBe('differ');
    expect(bad.families[0].largest.find((d: any) => d.component === 'FZ').difference_pct).toBeCloseTo(12 / 1.24, 2);
  });

  it('refuses a model that came from nowhere, and a file with no results', async () => {
    const s = session();
    await built(s);
    writeFileSync(join(root, 'r.s2k'), s2kModel);
    expect(await s.refusal('compare_results', { results: 'r.s2k' })).toMatch(/did not come from a SAP2000 or ETABS file/);
    copyFileSync(join(FIXTURES, 'stabileo-portal.s2k'), join(root, 'p.s2k'));
    await s.call('import_model', { file: 'p.s2k' });
    expect(await s.refusal('compare_results', { results: 'r.s2k' })).toMatch(/no result table/);
  });
});

describe('the OpenSees script', () => {
  const python = process.env.STABILEO_OPENSEES_PYTHON;
  const solveThere = (file: string) => JSON.parse(execFileSync(python!, [join(root, file)], { encoding: 'utf8' }).replace(/^}\n[^]*$/m, '}'));

  it.runIf(python)('agrees with Stabileo on releases, partial and point loads, temperature, springs, a turned column and a truss', async () => {
    const s = session();
    await built(s);
    await s.call('edit_model', {
      add_nodes: [{ x: 6, y: 5, z: 4 }],
      add_members: [{ node_i: 3, node_j: 7, section: 'IPE 300' }, { node_i: 5, node_j: 7, section: 'IPE 300' }, { node_i: 4, node_j: 2, section: 'L 30x30x3', type: 'truss' }],
      set_releases: [{ members: [6], start: 'pinned', end: 'pinned' }],
      set_supports: [{ node: 4, type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: false, rx: false, ry: false, rz: true }, kz: 20000 }, { node: 7, type: 'custom3d', dofRestraints: { tx: false, ty: false, tz: true, rx: false, ry: false, rz: false } }],
      add_member_loads: [{ members: [2], qz: -4, qz_end: -15, from_m: 1, to_m: 4.5, case: 1 }, { members: [6], qz: -5, case: 1 }],
      add_member_point_loads: [{ members: [2], at_m: 4.1, fz: -30, case: 2 }, { members: [6], at_ratio: 0.3, fz: -11, case: 2 }],
      add_thermal_loads: [{ members: [2, 7], dt_c: 30, dt_gradient_c: 12, case: 3 }],
    });
    await s.call('export_model', { format: 'opensees', file: 'p.py' });
    const r = solveThere('p.py');
    expect(Object.keys(r.load_cases)).toEqual(['Dead', 'Live', 'Wind']);
    expect(r.load_cases.Dead.forces.largest_kN).toBeGreaterThan(10);
    expect(r.largest_relative_difference, JSON.stringify(r)).toBeLessThan(1e-5);
  }, 60_000);

  it.runIf(python)('agrees on a pin-jointed truss', async () => {
    const s = session();
    await s.call('generate_structure', { kind: 'truss', params: { kind: 'parallelChord', spanM: 18, depthM: 2, riseM: 0, panelsPerHalf: 3, webPattern: 'pratt', chordContinuity: 'truss', webContinuity: 'truss' } });
    await s.call('export_model', { format: 'opensees', file: 't.py' });
    expect(solveThere('t.py').largest_relative_difference).toBeLessThan(1e-5);
  }, 60_000);

  it.runIf(python)('agrees on loads a hair apart, a torsion released at both ends and a self-weight rule of its own', async () => {
    const s = session();
    writeFileSync(join(root, 'w.std'), WEIGHED);
    await s.call('import_model', { file: 'w.std', accept_simplifications: true });
    await s.call('edit_model', { add_member_point_loads: [{ members: [2], at_m: 2.5, fz: -20, case: 2 }, { members: [2], at_m: 2.50001, fz: -20, case: 2 }] });
    await s.call('export_model', { format: 'opensees', file: 'w.py' });
    expect(solveThere('w.py').largest_relative_difference).toBeLessThan(1e-6);
  }, 60_000);

  it.runIf(python)('says so when Stabileo has a reaction where OpenSees has none', async () => {
    const s = session();
    await built(s);
    await s.call('export_model', { format: 'opensees', file: 'q.py' });
    const check = "import importlib.util as u,sys;p=u.spec_from_file_location('q',sys.argv[1]);m=u.module_from_spec(p);p.loader.exec_module(m);"
      + "z={'displacements':{1:[0]*6},'reactions':{1:[0]*6}};o={'displacements':{'1':[0]*6},'reactions':{'1':[0,0,5,0,0,0]}};d=m.difference(o,z);print(d['forces']['relative'],d['moments']['relative'])";
    expect(execFileSync(python!, ['-c', check, join(root, 'q.py')], { encoding: 'utf8' }).trim()).toBe('1.0 0.0');
  }, 60_000);

  it('puts the self-weight of a file that states it in its own case and in no other', async () => {
    const s = session();
    writeFileSync(join(root, 'w.std'), WEIGHED);
    await s.call('import_model', { file: 'w.std', accept_simplifications: true });
    await s.call('solve', {});
    const down = (id: number | null) => caseInput(id, true).loads.length;
    expect(down(1)).toBe(3);
    expect(down(2)).toBe(1);
    expect(down(null)).toBe(0);
  });

  it('carries the solver\'s input and Stabileo\'s results of every case and combination', async () => {
    const s = session();
    await built(s);
    const out = await s.call('export_model', { format: 'opensees', file: 'p.py' });
    expect(out.compares).toEqual({ cases: 3, combinations: 1 });
    const script = readFileSync(join(root, 'p.py'), 'utf8');
    const line = script.split('\n').find((l) => l.startsWith('    2: ["Live"'))!;
    const [, , member] = JSON.parse(line.slice(line.indexOf('['), -1));
    const down = member.reduce((n: number, [, , f]: [number, number, number[]]) => n + f[2]!, 0);
    expect(down).toBeCloseTo(-(12 * 6 + 8 * 5), 9);
  });

  it('is refused when a part of the model would be left out', async () => {
    const s = session();
    await built(s);
    await s.call('edit_model', { add_settlements: [{ node: 1, dz: -0.01, case: 'Dead' }] });
    expect(await s.refusal('export_model', { format: 'opensees', file: 'q.py' })).toMatch(/support settlements/);
    await s.call('undo');
    await s.call('edit_model', { set_behaviour: [{ members: [4], behaviour: 'tensionOnly' }] });
    expect(await s.refusal('export_model', { format: 'opensees', file: 'q.py' })).toMatch(/one way only/);
  });
});
