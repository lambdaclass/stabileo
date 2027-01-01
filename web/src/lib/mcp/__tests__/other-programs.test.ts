/** Models of other programs in and out, judged by their results: a file that opens and solves another structure is worse than one refused. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { copyFileSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session } from './helpers';
import { built, WEIGHED } from './portal';
import { caseInput } from '../case-input';

const FIXTURES = join(import.meta.dirname, '../../../../../connect/fixtures');
let root: string;
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'mcp-interop-'))); process.env.STABILEO_MCP_DIR = root; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });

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

it('a STAAD.Pro member with a declared shear area deflects in bending and in shear, and SET SHEAR leaves the shear out', async () => {
  const s = session(), L = 2, P = 100, E = 2.5e7, nu = 0.25, I = 0.001, As = 0.02;
  const text = (set: string) => `STAAD SPACE\n${set}UNIT METER KN\nJOINT COORDINATES\n1 0 0 0; 2 ${L} 0 0\nMEMBER INCIDENCES\n1 1 2\nDEFINE MATERIAL START\nISOTROPIC C\nE ${E}\nPOISSON ${nu}\nDENSITY 0\nEND DEFINE MATERIAL\nMEMBER PROPERTY\n1 PRIS AX 0.08 IX 0.0007 IY 0.0003 IZ ${I} AY ${As} AZ ${As}\nCONSTANTS\nMATERIAL C ALL\nSUPPORTS\n1 FIXED\nLOAD 1 LOADTYPE Live TITLE P\nJOINT LOAD\n2 FY -${P}\nPERFORM ANALYSIS\nFINISH\n`;
  const tip = async (set: string) => {
    await s.call('import_model', { text: text(set), name: set || 'shear' });
    return -(await s.call('node_results', { nodes: [2], case: '1' })).result.displacements[0].uz_mm;
  };
  const bending = (P * L ** 3) / (3 * E * I) * 1000, shear = (P * L) / ((E / (2 * (1 + nu))) * As) * 1000;
  expect(shear / bending).toBeGreaterThan(0.09);
  expect((await tip('')) / (bending + shear)).toBeCloseTo(1, 5);
  expect((await tip('SET SHEAR\n')) / bending).toBeCloseTo(1, 5);
});
