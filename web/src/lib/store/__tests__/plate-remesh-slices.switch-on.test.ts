import { it, expect, beforeAll, vi } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '..';
import { amendWithPlateMeshesAsync, physicalPlates, plateStatus, type PlateMeshPlan } from '../physical-plates';
import { ensurePhysicalModel } from '../plates-from-shells';
import { cutPlateCells, plateFigure } from '../plate-shape';

/** The work of a second's drawing on an idle machine: a slower or busier one draws for longer, as it meshes for longer. */
const DRAW_WORK = 45_000_000;

const page = vi.hoisted(() => ({ drawMs: 0, drawn: [] as number[], spins: 0, clock: null as null | { t: number; tick: number } }));

vi.mock('../mesh-progress.svelte', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../mesh-progress.svelte')>();
  return {
    ...actual,
    nextFrame: async () => {
      await actual.nextFrame();
      if (page.clock) page.clock.t += page.drawMs;
      else {
        const until = performance.now() + page.drawMs;
        const enough = page.spins + DRAW_WORK;
        while (performance.now() < until || page.spins < enough) page.spins++;
      }
      page.drawn.push(performance.now());
    },
  };
});

beforeAll(async () => { await wasmSolver.initSolver(); });

async function building(): Promise<number> {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  await modelStore.loadExample('pro-edificio-7p');
  ensurePhysicalModel();
  return physicalPlates().filter((p) => p.name.startsWith('L'))[1]!.id;
}

function cut(id: number, remesh?: (plan: PlateMeshPlan, then: () => void) => void) {
  const fig = plateFigure(id)!;
  const xs = fig.points.map((q) => q[0]!), ys = fig.points.map((q) => q[1]!);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const chosen = new Set(fig.cells.map((c, i) => [i, c.reduce((t, k) => t + fig.points[k]![0]!, 0) / c.length, c.reduce((t, k) => t + fig.points[k]![1]!, 0) / c.length] as const)
    .filter(([, x, y]) => (x - x0) / (x1 - x0) > 0.32 && (x - x0) / (x1 - x0) < 0.45 && (y - y0) / (y1 - y0) > 0.45 && (y - y0) / (y1 - y0) < 0.64).map(([i]) => i));
  expect(chosen.size).toBeGreaterThan(0);
  return cutPlateCells(id, fig, chosen, remesh);
}

function fingerprint(): string {
  const nodes = [...modelStore.nodes.values()].map((n) => `${n.id}:${n.x},${n.y},${n.z ?? 0}`).sort();
  const quads = [...modelStore.quads.values()].map((q) => `${q.id}:${q.nodes.join(',')}`).sort();
  const tris = [...modelStore.plates.values()].map((p) => `${p.id}:${p.nodes.join(',')}`).sort();
  const groups = [...modelStore.model.groups.values()].map((g) => JSON.stringify(g)).sort();
  const loads = modelStore.loads.map((l) => JSON.stringify({ ...l, data: { ...l.data, id: undefined } })).sort();
  return JSON.stringify({ nodes, quads, tris, groups, loads });
}

it('on the seven-storey building, a hole cut while the page takes longer to draw than a slice meshes in slices that do not grow with the drawing between them, to the same mesh as meshing at once', async () => {
  const id = await building();
  expect(cut(id)).toBeNull();
  const atOnce = fingerprint();

  expect(await building()).toBe(id);
  let job: { plan: PlateMeshPlan; then: () => void } | null = null;
  expect(cut(id, (plan, then) => { job = { plan, then }; })).toBeNull();
  expect(job).not.toBeNull();
  const { plan, then } = job!;

  const sliceMs = 120, tick = 5;
  page.drawMs = 1000;
  page.drawn = [];
  page.clock = { t: 0, tick };
  const clock = page.clock;
  const now = vi.spyOn(performance, 'now').mockImplementation(() => (clock.t += clock.tick));
  const sliceEnds: number[] = [];
  const done: number[] = [];
  let report;
  try {
    report = await amendWithPlateMeshesAsync([plan], (d) => { sliceEnds.push(performance.now()); done.push(d); }, sliceMs);
  } finally {
    now.mockRestore();
    page.clock = null;
    page.drawMs = 0;
  }
  expect(report?.refused).toEqual([]);
  modelStore.amendLastStep(then);

  expect(done[0]).toBe(0);
  expect(done.at(-1)).toBe(physicalPlates().length);
  const slices = sliceEnds.slice(1).map((end, k) => {
    const start = page.drawn.filter((t) => t > sliceEnds[k]! && t <= end).at(-1)!;
    return { drawing: start - sliceEnds[k]!, meshing: end - start };
  });
  expect(slices.length).toBeGreaterThan(1);
  for (const s of slices) {
    expect(s.drawing).toBeGreaterThanOrEqual(1000);
    expect(s.meshing).toBeLessThanOrEqual(sliceMs + 3 * tick);
  }
  expect(physicalPlates().every((p) => plateStatus(p.id) === 'current')).toBe(true);
  expect(fingerprint()).toBe(atOnce);
}, 240_000);

it('on the seven-storey building, through the default slice budget and the real clock, each slice meshes in less time than the page took to draw before it', async () => {
  const id = await building();
  expect(cut(id)).toBeNull();
  const atOnce = fingerprint();

  expect(await building()).toBe(id);
  let job: { plan: PlateMeshPlan; then: () => void } | null = null;
  expect(cut(id, (plan, then) => { job = { plan, then }; })).toBeNull();
  const { plan, then } = job!;

  page.drawMs = 1000;
  page.drawn = [];
  page.spins = 0;
  const sliceEnds: number[] = [];
  const done: number[] = [];
  let report;
  try {
    report = await amendWithPlateMeshesAsync([plan], (d) => { sliceEnds.push(performance.now()); done.push(d); });
  } finally {
    page.drawMs = 0;
  }
  expect(report?.refused).toEqual([]);
  modelStore.amendLastStep(then);

  expect(done[0]).toBe(0);
  expect(done.at(-1)).toBe(physicalPlates().length);
  const slices = sliceEnds.slice(1).map((end, k) => {
    const start = page.drawn.filter((t) => t > sliceEnds[k]! && t <= end).at(-1)!;
    return { drawing: start - sliceEnds[k]!, meshing: end - start };
  });
  expect(slices.length).toBeGreaterThan(1);
  expect(page.spins).toBeGreaterThan(0);
  for (const s of slices) expect(s.drawing).toBeGreaterThanOrEqual(1000);
  for (const s of slices) expect(s.meshing).toBeLessThan(s.drawing);
  expect(physicalPlates().every((p) => plateStatus(p.id) === 'current')).toBe(true);
  expect(fingerprint()).toBe(atOnce);
}, 240_000);
