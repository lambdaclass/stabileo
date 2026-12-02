import { describe, it, expect, afterEach } from 'vitest';
import { diagramColors, envelopeColors, shapeColors } from '../result-colors';
import { sceneBackground } from '../selection-helpers';
import { setInkTheme } from '../../theme/ink';
import type { Diagram3DKind } from '../../engine/diagrams-3d';

const KINDS: Diagram3DKind[] = ['momentZ', 'momentY', 'shearY', 'shearZ', 'axial', 'torsion'];

const lum = (n: number) => {
  const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const contrast = (a: number, b: number) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

function every(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of KINDS) { const c = diagramColors(k); out[`${k} fill`] = c.fill; out[`${k} line`] = c.line; }
  for (const side of ['pos', 'neg'] as const) { const c = envelopeColors(side); out[`envelope ${side} fill`] = c.fill; out[`envelope ${side} line`] = c.line; }
  for (const [k, v] of Object.entries(shapeColors())) out[k] = v;
  return out;
}

describe('result diagrams and mode shapes in 3D', () => {
  afterEach(() => setInkTheme(false));

  it('keep their colours in the dark theme', () => {
    expect(diagramColors('shearY')).toEqual({ fill: 0x32cd32, line: 0x90ee90, text: '#90EE90' });
    expect(envelopeColors('neg')).toEqual({ fill: 0xe15041, line: 0xed6456, text: '#ED6456' });
    expect(shapeColors()).toEqual({ mode: 0x7fd4cc, buckling: 0xd9a441, shell: 0x22d3a5, overlayFill: 0xff8c00, overlayLine: 0xffa500 });
  });

  it('clear 3:1 on the light scene ground', () => {
    setInkTheme(true);
    const ground = sceneBackground(true, 'editor');
    const low = Object.entries(every()).map(([k, v]) => `${k} ${contrast(v, ground).toFixed(2)}`).filter((s) => Number(s.split(' ').pop()) < 3);
    expect(low).toEqual([]);
  });
});
