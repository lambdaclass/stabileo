import type { Diagram3DKind } from '../engine/diagrams-3d';
import { ink3, inkIsLight } from '../theme/ink';
import { sceneBackground } from './selection-helpers';

export interface DiagramColors { fill: number; line: number; text: string }

export const MAX_FILL_OPACITY = 0.35;
export const SHELL_SHAPE_OPACITY = 0.9;

const lum = (n: number) => {
  const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const contrast = (a: number, b: number) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const over = (c: number, alpha: number, ground: number) => [16, 8, 0]
  .map((sh) => Math.round(((c >> sh) & 255) * alpha + ((ground >> sh) & 255) * (1 - alpha)) << sh)
  .reduce((a, b) => a | b, 0);
const scaled = (c: number, k: number) => [16, 8, 0].map((sh) => Math.floor(((c >> sh) & 255) * k) << sh).reduce((a, b) => a | b, 0);

function readable(hex: number, under: number, opacity = 1): number {
  let c = hex;
  if (!inkIsLight()) return c;
  while (c > 0 && contrast(over(c, opacity, under), under) < 3.05) c = scaled(c, 0.96);
  return c;
}

function curveOverFill(fill: number, line: number, text: string): DiagramColors {
  return { fill, line: readable(line, over(fill, MAX_FILL_OPACITY, sceneBackground(true, 'editor'))), text };
}

export function diagramColors(kind: Diagram3DKind): DiagramColors {
  const byKind: Record<Diagram3DKind, () => DiagramColors> = {
    momentZ: () => curveOverFill(ink3(0x4169E1), ink3(0x6495ED), '#6495ED'),
    momentY: () => curveOverFill(ink3(0x20B2AA), ink3(0x48D1CC), '#48D1CC'),
    shearY: () => curveOverFill(ink3(0x32CD32), ink3(0x90EE90), '#90EE90'),
    shearZ: () => curveOverFill(ink3(0x3CB371), ink3(0x66CDAA), '#66CDAA'),
    axial: () => curveOverFill(ink3(0xBA55D3), ink3(0xDDA0DD), '#DDA0DD'),
    torsion: () => curveOverFill(ink3(0xFF8C00), ink3(0xFFA500), '#FFA500'),
  };
  return byKind[kind]();
}

export function envelopeColors(side: 'pos' | 'neg'): DiagramColors {
  return side === 'pos'
    ? curveOverFill(ink3(0x4169E1), ink3(0x6495ED), '#6495ED')
    : curveOverFill(ink3(0xE15041), ink3(0xED6456), '#ED6456');
}

export function shapeColors() {
  const overlay = curveOverFill(ink3(0xFF8C00), ink3(0xFFA500), '');
  return {
    mode: readable(ink3(0x7fd4cc), sceneBackground(true, 'editor'), SHELL_SHAPE_OPACITY),
    buckling: readable(ink3(0xd9a441), sceneBackground(true, 'editor'), SHELL_SHAPE_OPACITY),
    shell: readable(ink3(0x22d3a5), sceneBackground(true, 'editor'), SHELL_SHAPE_OPACITY),
    overlayFill: overlay.fill,
    overlayLine: overlay.line,
  };
}
