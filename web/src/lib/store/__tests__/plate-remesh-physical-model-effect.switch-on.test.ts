import { it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '..';
import { physicalPlates, plateStatus } from '../physical-plates';
import { ensurePhysicalModel, ensurePhysicalModelEffect } from '../plates-from-shells';
import { setPlateSideSagitta } from '../plate-shape';
import { remeshInBackground } from '../mesh-apply';
import { meshProgress } from '../mesh-progress.svelte';

beforeAll(async () => { await wasmSolver.initSolver(); });

async function building(): Promise<number> {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  await modelStore.loadExample('pro-edificio-7p');
  ensurePhysicalModel();
  return physicalPlates().filter((p) => p.name.startsWith('L'))[1]!.id;
}

function fingerprint(): string {
  const nodes = [...modelStore.nodes.values()].map((n) => `${n.id}:${n.x},${n.y},${n.z ?? 0}`).sort();
  const quads = [...modelStore.quads.values()].map((q) => `${q.id}:${q.nodes.join(',')}`).sort();
  const tris = [...modelStore.plates.values()].map((p) => `${p.id}:${p.nodes.join(',')}`).sort();
  const elements = [...modelStore.elements.values()].map((e) => `${e.id}:${e.nodeI},${e.nodeJ}`).sort();
  const groups = [...modelStore.model.groups.values()].map((g) => JSON.stringify(g)).sort();
  return JSON.stringify({ nodes, quads, tris, elements, groups });
}

async function remeshReadingThePhysicalModel(read: () => void) {
  const id = await building();
  expect(setPlateSideSagitta(id, 0, 0.8)).toBeNull();
  ensurePhysicalModel();
  const atOnce = fingerprint();

  expect(await building()).toBe(id);
  expect(setPlateSideSagitta(id, 0, 0.8, remeshInBackground)).toBeNull();
  const applied: number[] = [];
  let total = 0;
  while (meshProgress.now) {
    const now = meshProgress.now;
    if (now.phase === 'meshing' && now.total > 1 && now.done > 0 && now.done < now.total && applied.at(-1) !== now.done) {
      applied.push(now.done);
      total = now.total;
      read();
      expect(meshProgress.now?.done).toBe(now.done);
    }
    await new Promise((r) => setTimeout(r, 0));
  }
  expect(total).toBeGreaterThan(10);
  expect(applied.length).toBeGreaterThan(1);
  expect(plateStatus(id)).toBe('current');
  expect(physicalPlates().filter((p) => plateStatus(p.id) === 'stale').map((p) => p.name)).toEqual([]);
  expect(fingerprint()).toBe(atOnce);
}

it.skip('known wrong result: reading the physical model off the model between the slices of the curve on the seven-storey building leaves the remesh to its slices, and it lands as meshing at once does', async () => {
  await remeshReadingThePhysicalModel(() => { ensurePhysicalModel(); });
}, 600_000);

it.skip('known wrong result: the effect that reads the physical model waits while the remesh runs, and it lands as meshing at once does', async () => {
  await remeshReadingThePhysicalModel(() => { ensurePhysicalModelEffect(); });
}, 600_000);
