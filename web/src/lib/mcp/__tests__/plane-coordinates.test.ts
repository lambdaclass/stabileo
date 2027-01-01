/** Coordinates are read as written, z up: a plan at z = 0 stays a plan, and a project drawn in the plane stands up on the way in. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import { serializeProject } from '../../store/file';
import { session, STEEL } from './helpers';

let root: string;
beforeEach(() => { root = mkdtempSync(join(tmpdir(), 'mcp-plane-')); process.env.STABILEO_MCP_DIR = root; });
afterEach(() => { rmSync(root, { recursive: true, force: true }); delete process.env.STABILEO_MCP_DIR; });
const at = () => [...modelStore.nodes.values()].map((n) => [n.x, n.y, n.z ?? 0]);

const PLAN = [[0, 0], [4, 0], [4, 3], [0, 3]] as const;
const grid = {
  nodes: PLAN.map(([x, y], i) => ({ id: i + 1, x, y, z: 0 })), materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }], supports: [],
  elements: [[1, 2], [2, 3], [3, 4], [4, 1]].map(([nodeI, nodeJ], i) => ({ id: i + 1, type: 'frame', nodeI, nodeJ, sectionId: 1, materialId: 1 })),
};

it('a plan at z = 0 written without supports keeps its coordinates through every edit, undo and solve', async () => {
  const { call } = session();
  await call('create_model', grid);
  await call('edit_model', { add_nodes: [{ x: 2, y: 1, z: 0 }] });
  const plan = PLAN.map(([x, y]) => [x, y, 0]);
  expect(at()).toEqual([...plan, [2, 1, 0]]);
  await call('undo', {});
  await call('edit_model', { set_supports: [1, 2, 3, 4].map((node) => ({ node, type: 'fixed3d' })), add_member_loads: [{ members: [1], qz: -10, case: 1 }] });
  expect(at()).toEqual(plan);
  const s = await call('solve', { self_weight: false });
  expect(s.cases[0].reactions_sum_kN.fz).toBeCloseTo(40, 6);
});

it('a project drawn in the plane comes in standing, z up, and solves as it did', async () => {
  uiStore.analysisMode = '3d';
  modelStore.clear();
  const [a, b, c] = [modelStore.addNode(0, 0), modelStore.addNode(0, 3), modelStore.addNode(4, 3)];
  modelStore.addElement(a, b, 'frame'); const beam = modelStore.addElement(b, c, 'frame');
  modelStore.addSupport(a, 'fixed');
  modelStore.addDistributedLoad(beam, -5, -5);
  writeFileSync(join(root, 'plane.ded'), serializeProject());
  const { call } = session();
  await call('import_model', { file: 'plane.ded' });
  expect(at()).toEqual([[0, 0, 0], [0, 0, 3], [4, 0, 3]]);
  const s = await call('solve', { self_weight: false });
  expect(s.cases[0].reactions_sum_kN.fz).toBeCloseTo(20, 6);
  const n = await call('node_results', { nodes: [1], case: 1 });
  expect(Math.abs(n.result.reactions[0].my_kNm)).toBeCloseTo(40, 6);
  await call('edit_model', { add_nodes: [{ x: 4, y: 2, z: 3 }] });
  expect(at().at(-1)).toEqual([4, 2, 3]);
});
