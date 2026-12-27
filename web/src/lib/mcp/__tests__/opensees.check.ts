/** The exported script run by OpenSees itself. Needs openseespy: `STABILEO_OPENSEES_PYTHON=<python> npx vitest run --config vitest.opensees.config.ts`. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { session } from './helpers';
import { built, WEIGHED } from './portal';

const PYTHON = process.env.STABILEO_OPENSEES_PYTHON ?? 'python3';
let root: string;
beforeEach(() => { root = realpathSync(mkdtempSync(join(tmpdir(), 'mcp-opensees-'))); process.env.STABILEO_MCP_DIR = root; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });
const solveThere = (file: string) => JSON.parse(execFileSync(PYTHON, [join(root, file)], { encoding: 'utf8' }).replace(/^}\n[^]*$/m, '}'));

it('agrees with Stabileo on releases, partial and point loads, temperature, springs, a turned column and a truss', async () => {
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

it('agrees on a pin-jointed truss', async () => {
  const s = session();
  await s.call('generate_structure', { kind: 'truss', params: { kind: 'parallelChord', spanM: 18, depthM: 2, riseM: 0, panelsPerHalf: 3, webPattern: 'pratt', chordContinuity: 'truss', webContinuity: 'truss' } });
  await s.call('export_model', { format: 'opensees', file: 't.py' });
  expect(solveThere('t.py').largest_relative_difference).toBeLessThan(1e-5);
}, 60_000);

it('agrees on loads a hair apart, a torsion released at both ends and a self-weight rule of its own', async () => {
  const s = session();
  writeFileSync(join(root, 'w.std'), WEIGHED);
  await s.call('import_model', { file: 'w.std', accept_simplifications: true });
  await s.call('edit_model', { add_member_point_loads: [{ members: [2], at_m: 2.5, fz: -20, case: 2 }, { members: [2], at_m: 2.50001, fz: -20, case: 2 }] });
  await s.call('export_model', { format: 'opensees', file: 'w.py' });
  expect(solveThere('w.py').largest_relative_difference).toBeLessThan(1e-6);
}, 60_000);

it('says so when Stabileo has a reaction where OpenSees has none', async () => {
  const s = session();
  await built(s);
  await s.call('export_model', { format: 'opensees', file: 'q.py' });
  const check = "import importlib.util as u,sys;p=u.spec_from_file_location('q',sys.argv[1]);m=u.module_from_spec(p);p.loader.exec_module(m);"
    + "z={'displacements':{1:[0]*6},'reactions':{1:[0]*6}};o={'displacements':{'1':[0]*6},'reactions':{'1':[0,0,5,0,0,0]}};d=m.difference(o,z);print(d['forces']['relative'],d['moments']['relative'])";
  expect(execFileSync(PYTHON, ['-c', check, join(root, 'q.py')], { encoding: 'utf8' }).trim()).toBe('1.0 0.0');
}, 60_000);
