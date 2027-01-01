import { afterEach, beforeEach, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { diagramSides, sidedDiagrams } from '../../store/diagram-sides.svelte';
import { proDxf } from '../../pro/dxf-export';
import { createFigure3DRenderer } from '../figure-3d';
import { createSvgContext } from '../svg-context';
import { DEFAULT_FIGURE_OPTIONS } from '../view-figure';

const upright = () => { diagramSides.towardLocal = false; for (const d of sidedDiagrams(true)) diagramSides.setInverted(d, false); };

beforeEach(() => {
  upright();
  modelStore.clear(); resultsStore.clear();
  uiStore.analysisMode = '3d'; uiStore.includeSelfWeight = false; uiStore.axisConvention3D = 'rightHand'; uiStore.unitSystem = 'SI';
  uiStore.cameraPosition3D = { x: 3, y: -10, z: 0 }; uiStore.cameraTarget3D = { x: 3, y: 0, z: 0 };
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(6, 0, 0), e = modelStore.addElement(a, b, 'frame');
  modelStore.addSupport(a, 'pinned3d');
  modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false } });
  modelStore.addDistributedLoad3D(e, 0, 0, -10, -10, undefined, undefined, modelStore.addLoadCase('Dead', 'D'));
  const r = modelStore.solve3D(false, false, false);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r);
});
afterEach(upright);

function figure(content: 'moment' | 'shear') {
  const s = createSvgContext(800, 600);
  createFigure3DRenderer().render(s.ctx, 800, 600, { content, options: { ...DEFAULT_FIGURE_OPTIONS, titles: false } }, { zoom: 100, panX: 100, panY: 300 });
  const body = s.body();
  const curve = [...body.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]!.match(/-?\d+(?:\.\d+)?/g)!.map(Number).filter((_, i) => i % 2 === 1)).sort((x, y) => y.length - x.length)[0]!;
  return { curve, texts: [...body.matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1]) };
}

it('a figure draws the inverted diagram on the other side, with the same numbers', () => {
  const moment = figure('moment'), shear = figure('shear');
  const axis = moment.curve[0]!, away = (c: number[]) => c.map((y) => y - axis);
  expect(Math.max(...away(moment.curve))).toBeGreaterThan(20);
  diagramSides.setInverted('momentY', true);
  const inverted = figure('moment');
  away(inverted.curve).forEach((y, i) => expect(y).toBeCloseTo(-away(moment.curve)[i]!, 1));
  expect(inverted.texts).toEqual(moment.texts);
  expect(figure('shear'), 'the shear stays').toEqual(shear);
});

function dxfHeights(kind: 'moment' | 'shear') {
  const text = proDxf({
    projection: 'space', units: 'm', set: 'screen', diagramFactor: 1,
    contents: { moment: kind === 'moment', shear: kind === 'shear' },
  } as unknown as Parameters<typeof proDxf>[0]);
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const zs: number[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) if (lines[i] === '30') zs.push(Number(lines[i + 1]));
  return { zs, texts: lines.filter((_, i) => i % 2 === 1 && lines[i - 1] === '1') };
}

it('a DXF draws the inverted diagram on the other side, with the same numbers', () => {
  const moment = dxfHeights('moment'), shear = dxfHeights('shear');
  expect(Math.min(...moment.zs)).toBeLessThan(-0.1);
  diagramSides.setInverted('momentY', true);
  const inverted = dxfHeights('moment');
  expect(Math.max(...inverted.zs)).toBeCloseTo(-Math.min(...moment.zs), 6);
  expect(inverted.texts).toEqual(moment.texts);
  expect(dxfHeights('shear')).toEqual(shear);
});
