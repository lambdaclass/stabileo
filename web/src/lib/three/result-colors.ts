import type { Diagram3DKind } from '../engine/diagrams-3d';
import { ink3 } from '../theme/ink';

export interface DiagramColors { fill: number; line: number; text: string }

export function diagramColors(kind: Diagram3DKind): DiagramColors {
  const byKind: Record<Diagram3DKind, DiagramColors> = {
    momentZ: { fill: ink3(0x4169E1), line: ink3(0x6495ED), text: '#6495ED' },
    momentY: { fill: ink3(0x20B2AA), line: ink3(0x48D1CC), text: '#48D1CC' },
    shearY: { fill: ink3(0x32CD32), line: ink3(0x90EE90), text: '#90EE90' },
    shearZ: { fill: ink3(0x3CB371), line: ink3(0x66CDAA), text: '#66CDAA' },
    axial: { fill: ink3(0xBA55D3), line: ink3(0xDDA0DD), text: '#DDA0DD' },
    torsion: { fill: ink3(0xFF8C00), line: ink3(0xFFA500), text: '#FFA500' },
  };
  return byKind[kind];
}

export function envelopeColors(side: 'pos' | 'neg'): DiagramColors {
  return side === 'pos'
    ? { fill: ink3(0x4169E1), line: ink3(0x6495ED), text: '#6495ED' }
    : { fill: ink3(0xE15041), line: ink3(0xED6456), text: '#ED6456' };
}

export function shapeColors() {
  return {
    mode: ink3(0x7fd4cc),
    buckling: ink3(0xd9a441),
    shell: ink3(0x22d3a5),
    overlayFill: ink3(0xFF8C00),
    overlayLine: ink3(0xFFA500),
  };
}
