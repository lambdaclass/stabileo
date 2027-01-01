import { beforeEach, expect, it, vi } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { createFigure3DRenderer } from '../figure-3d';
import { createSvgContext } from '../svg-context';
import { DEFAULT_FIGURE_OPTIONS } from '../view-figure';

const seen = vi.hoisted(() => ({ calls: 0, bounded: false }));
vi.mock('../../engine/diagrams-3d', async (original) => {
  const own = await original<typeof import('../../engine/diagrams-3d')>();
  return {
    ...own,
    computeDiagram3D: (...args: Parameters<typeof own.computeDiagram3D>) => {
      seen.calls++;
      const d = own.computeDiagram3D(...args);
      return seen.bounded ? { ...d, maxAbsValue: Math.abs(d.maxAbsValue), extrema: 'bounded' as const } : d;
    },
  };
});

const MEMBERS = 40;

beforeEach(() => {
  seen.calls = 0; seen.bounded = false;
  modelStore.clear(); resultsStore.clear();
  uiStore.analysisMode = '3d'; uiStore.includeSelfWeight = false; uiStore.unitSystem = 'SI'; uiStore.axisConvention3D = 'rightHand';
  uiStore.cameraPosition3D = { x: 3, y: -10, z: 0 }; uiStore.cameraTarget3D = { x: 3, y: 0, z: 0 };
  const nodes = Array.from({ length: MEMBERS + 1 }, (_, i) => modelStore.addNode(i * 6, 0, 0));
  modelStore.addSupport(nodes[0]!, 'fixed3d');
  for (let i = 0; i < MEMBERS; i++) {
    const e = modelStore.addElement(nodes[i]!, nodes[i + 1]!, 'frame');
    modelStore.addSupport(nodes[i + 1]!, 'fixed3d');
    modelStore.addDistributedLoad3D(e, 0, 0, -20 - i, -20 - i);
  }
  const r = modelStore.solve3D(false, false, false);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r);
  seen.calls = 0;
});

function labels(): string[] {
  const s = createSvgContext(9000, 900);
  createFigure3DRenderer().render(s.ctx, 9000, 900, { content: 'moment', options: { ...DEFAULT_FIGURE_OPTIONS, titles: false } }, { zoom: 35, panX: 200, panY: 450 });
  return [...s.body().matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1]!).filter((t) => t.includes('My'));
}

it('writes the twelve largest moments of a figure with many members', () => {
  const written = labels();
  expect(written).toHaveLength(12);
  expect(written.some((t) => t.includes(((20 + MEMBERS - 1) * 36 / 12).toFixed(0)))).toBe(true);
});

it('writes every value that is only a bound: the curve drawn does not reach it', () => {
  seen.bounded = true;
  expect(labels()).toHaveLength(MEMBERS);
});

it('computes each diagram once', () => {
  labels();
  expect(seen.calls).toBe(MEMBERS);
});
