import { describe, it, expect, afterEach } from 'vitest';
import { diagramColors, envelopeColors, shapeColors } from '../result-colors';
import { sceneBackground } from '../selection-helpers';
import { setInkTheme } from '../../theme/ink';
import type { Diagram3DKind } from '../../engine/diagrams-3d';
import type { ElementForces3D } from '../../engine/types-3d';
import { modelStore } from '../../store/model.svelte';
import { createDiagramGroup3D } from '../diagram-render-3d';
import { disposeObject } from '../selection-helpers';
import type { Line, Mesh, MeshBasicMaterial, LineBasicMaterial } from 'three';

const KINDS: Diagram3DKind[] = ['momentZ', 'momentY', 'shearY', 'shearZ', 'axial', 'torsion'];

const lum = (n: number) => {
  const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const contrast = (a: number, b: number) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

function opaqueMarks(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of KINDS) out[`${k} line`] = diagramColors(k).line;
  for (const side of ['pos', 'neg'] as const) out[`envelope ${side} line`] = envelopeColors(side).line;
  for (const [k, v] of Object.entries(shapeColors())) if (k !== 'overlayFill') out[k] = v;
  return out;
}

const over = (c: number, alpha: number, ground: number) => [16, 8, 0]
  .map((sh) => Math.round(((c >> sh) & 255) * alpha + ((ground >> sh) & 255) * (1 - alpha)) << sh)
  .reduce((a, b) => a | b, 0);

function force(id: number): ElementForces3D {
  return {
    elementId: id, length: 5, nStart: 10, nEnd: 10, vyStart: 10, vyEnd: 10,
    vzStart: 10, vzEnd: 10, myStart: 10, myEnd: 10, mzStart: 10, mzEnd: 10, mxStart: 10, mxEnd: 10,
    releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false,
    releaseTStart: false, releaseTEnd: false,
    qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
  };
}

describe('result diagrams and mode shapes in 3D', () => {
  afterEach(() => setInkTheme(false));

  it('keep their colours in the dark theme', () => {
    expect(diagramColors('shearY')).toEqual({ fill: 0x32cd32, line: 0x90ee90, text: '#90EE90' });
    expect(envelopeColors('neg')).toEqual({ fill: 0xe15041, line: 0xed6456, text: '#ED6456' });
    expect(shapeColors()).toEqual({ mode: 0x7fd4cc, buckling: 0xd9a441, shell: 0x22d3a5, overlayFill: 0xff8c00, overlayLine: 0xffa500 });
  });

  it('draw curves, outlines and shapes opaque in colours that clear 3:1 on the light scene ground', () => {
    setInkTheme(true);
    const ground = sceneBackground(true, 'editor');
    const low = Object.entries(opaqueMarks()).map(([k, v]) => `${k} ${contrast(v, ground).toFixed(2)}`).filter((s) => Number(s.split(' ').pop()) < 3);
    expect(low).toEqual([]);
  });

  it.each(KINDS)('a %s diagram reads by its curve: every line clears 3:1 as drawn, and the fill is a translucent wash under it', (kind) => {
    setInkTheme(true);
    const ground = sceneBackground(true, 'editor');
    modelStore.clear();
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(5, 0, 0);
    const id = modelStore.addElement(a, b);
    const group = createDiagramGroup3D(modelStore.elements, modelStore.nodes, [force(id)], kind, 1, false);
    try {
      const lines = group.children.filter((c) => (c as Line).isLine) as Line[];
      const fills = group.children.filter((c) => c.userData.type === 'diagram3dMesh') as Mesh[];
      expect(lines.length).toBeGreaterThan(0);
      expect(fills.length).toBeGreaterThan(0);
      const drawn = (m: MeshBasicMaterial | LineBasicMaterial) => over(m.color.getHex(), m.transparent ? m.opacity : 1, ground);
      const low = lines.map((l) => contrast(drawn(l.material as LineBasicMaterial), ground)).filter((r) => r < 3);
      expect(low).toEqual([]);
      for (const f of fills) {
        const m = f.material as MeshBasicMaterial;
        expect(m.transparent && m.opacity <= 0.35, 'a fill legible on its own would need its own contrast check').toBe(true);
      }
    } finally { disposeObject(group); modelStore.clear(); }
  });
});
