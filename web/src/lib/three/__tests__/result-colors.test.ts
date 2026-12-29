import { describe, it, expect, afterEach } from 'vitest';
import { Color, type Group, type Line, type Mesh, type MeshBasicMaterial, type LineBasicMaterial } from 'three';
import { diagramColors, envelopeColors, shapeColors } from '../result-colors';
import { sceneBackground, disposeObject } from '../selection-helpers';
import { createDiagramGroup3D, createEnvelopeDiagramGroup3D, tintOverlayDiagram } from '../diagram-render-3d';
import { createDeformedLines } from '../deformed-shape-3d';
import { DeformedShells } from '../deformed-shells';
import { setInkTheme } from '../../theme/ink';
import type { Diagram3DKind } from '../../engine/diagrams-3d';
import type { Displacement3D, ElementForces3D } from '../../engine/types-3d';
import { modelStore } from '../../store/model.svelte';

const KINDS: Diagram3DKind[] = ['momentZ', 'momentY', 'shearY', 'shearZ', 'axial', 'torsion'];

const lum = (n: number) => {
  const lin = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const contrast = (a: number, b: number) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const over = (c: number, alpha: number, ground: number) => [16, 8, 0]
  .map((sh) => Math.round(((c >> sh) & 255) * alpha + ((ground >> sh) & 255) * (1 - alpha)) << sh)
  .reduce((a, b) => a | b, 0);

const alpha = (m: MeshBasicMaterial | LineBasicMaterial) => (m.transparent ? m.opacity : 1);

function opaqueMarks(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of KINDS) out[`${k} line`] = diagramColors(k).line;
  for (const side of ['pos', 'neg'] as const) out[`envelope ${side} line`] = envelopeColors(side).line;
  for (const [k, v] of Object.entries(shapeColors())) if (k !== 'overlayFill') out[k] = v;
  return out;
}

function force(id: number): ElementForces3D {
  return {
    elementId: id, length: 5, nStart: 10, nEnd: 10, vyStart: 10, vyEnd: 10,
    vzStart: 10, vzEnd: 10, myStart: 10, myEnd: 10, mzStart: 10, mzEnd: 10, mxStart: 10, mxEnd: 10,
    releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false,
    releaseTStart: false, releaseTEnd: false,
    qYI: 0, qYJ: 0, qZI: 0, qZJ: 0, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
  };
}

function oneMember(): number {
  modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(5, 0, 0);
  return modelStore.addElement(a, b);
}

/** Every line in the group, drawn at its opacity, against the bare ground and over each fill composited on it. */
function lowCurves(group: Group, ground: number): string[] {
  const lines = group.children.filter((c) => (c as Line).isLine) as Line[];
  const fills = group.children.filter((c) => (c as Mesh).isMesh && ((c as Mesh).material as MeshBasicMaterial).transparent) as Mesh[];
  const grounds = [['ground', ground] as const, ...fills.map((f) => {
    const m = f.material as MeshBasicMaterial;
    return [`${f.userData.type} ${f.userData.curve ?? ''}`.trim(), over(m.color.getHex(), m.opacity, ground)] as const;
  })];
  const low: string[] = [];
  for (const l of lines) {
    const m = l.material as LineBasicMaterial;
    for (const [name, g] of grounds) {
      const r = contrast(over(m.color.getHex(), alpha(m), g), g);
      if (r < 3) low.push(`${l.userData.type ?? 'line'} on ${name} ${r.toFixed(2)}`);
    }
  }
  return low;
}

function washes(group: Group, type: string): MeshBasicMaterial[] {
  const fills = group.children.filter((c) => c.userData.type === type) as Mesh[];
  for (const f of fills) {
    const m = f.material as MeshBasicMaterial;
    expect(m.transparent, `${type} is a translucent wash`).toBe(true);
    expect(m.opacity, `${type} is drawn`).toBeGreaterThan(0);
    expect(m.opacity, `${type} legible on its own would need its own contrast check`).toBeLessThanOrEqual(0.35);
  }
  return fills.map((f) => f.material as MeshBasicMaterial);
}

describe('result diagrams and mode shapes in 3D', () => {
  afterEach(() => { setInkTheme(false); modelStore.clear(); });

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

  it.each(KINDS)('a %s diagram reads by its curve, over the ground and over its own fill', (kind) => {
    setInkTheme(true);
    const ground = sceneBackground(true, 'editor');
    const id = oneMember();
    const group = createDiagramGroup3D(modelStore.elements, modelStore.nodes, [force(id)], kind, 1, false);
    try {
      const colours = diagramColors(kind);
      const fills = washes(group, 'diagram3dMesh');
      expect(fills.length).toBeGreaterThan(0);
      for (const m of fills) expect(m.color.getHex()).toBe(colours.fill);
      const curves = group.children.filter((c) => c.userData.type === 'diagram3dLine') as Line[];
      expect(curves.length).toBeGreaterThan(0);
      for (const c of curves) expect((c.material as LineBasicMaterial).color.getHex()).toBe(colours.line);
      expect(lowCurves(group, ground)).toEqual([]);
    } finally { disposeObject(group); }
  });

  it.each(KINDS)('a %s envelope draws both sides, each curve readable over the ground and over its own fill', (kind) => {
    setInkTheme(true);
    const ground = sceneBackground(true, 'editor');
    const id = oneMember();
    const envelope = { kind, globalMax: 10, elements: [{ elementId: id, tPositions: [0, 0.5, 1], posValues: [4, 10, 4], negValues: [-3, -8, -3] }] };
    const group = createEnvelopeDiagramGroup3D(modelStore.elements, modelStore.nodes, envelope, kind, 1, false);
    try {
      washes(group, 'diagram3dEnvelopeMesh');
      for (const side of ['pos', 'neg'] as const) {
        const fills = group.children.filter((c) => c.userData.type === 'diagram3dEnvelopeMesh' && c.userData.curve === side) as Mesh[];
        const curves = group.children.filter((c) => c.userData.type === 'diagram3dEnvelopeLine' && c.userData.curve === side) as Line[];
        expect(fills.length, side).toBeGreaterThan(0);
        expect(curves.length, side).toBeGreaterThan(0);
        for (const f of fills) expect((f.material as MeshBasicMaterial).color.getHex(), side).toBe(envelopeColors(side).fill);
        for (const c of curves) expect((c.material as LineBasicMaterial).color.getHex(), side).toBe(envelopeColors(side).line);
      }
      expect(lowCurves(group, ground)).toEqual([]);
    } finally { disposeObject(group); }
  });

  it.each(KINDS)('a %s comparison overlay takes the overlay tint, its curve readable over the ground and over its own fill', (kind) => {
    setInkTheme(true);
    const ground = sceneBackground(true, 'editor');
    const id = oneMember();
    const group = tintOverlayDiagram(createDiagramGroup3D(modelStore.elements, modelStore.nodes, [force(id)], kind, 1, false));
    try {
      const { overlayFill, overlayLine } = shapeColors();
      const fills = washes(group, 'diagram3dMesh');
      expect(fills.length).toBeGreaterThan(0);
      for (const m of fills) expect(m.color.getHex()).toBe(overlayFill);
      const curves = group.children.filter((c) => c.userData.type === 'diagram3dLine') as Line[];
      expect(curves.length).toBeGreaterThan(0);
      for (const c of curves) expect((c.material as LineBasicMaterial).color.getHex()).toBe(overlayLine);
      expect(lowCurves(group, ground)).toEqual([]);
    } finally { disposeObject(group); }
  });

  it.each(['mode', 'buckling'] as const)('a %s shape reads on the light scene ground as drawn', (shape) => {
    setInkTheme(true);
    const ground = sceneBackground(true, 'editor');
    const id = oneMember();
    const [a, b] = [...modelStore.nodes.keys()];
    const disp: Displacement3D[] = [a, b].map((nodeId, i) => ({ nodeId, ux: 0, uy: i * 0.1, uz: 0, rx: 0, ry: 0, rz: 0 }));
    const group = createDeformedLines(modelStore.elements, modelStore.nodes, disp, [], 1);
    const colour = shapeColors()[shape];
    group.userData.material.color.setHex(colour);
    const at = (id: number) => { const n = modelStore.nodes.get(id)!; return { x: n.x, y: n.y, z: n.z ?? 0 }; };
    const shells = new DeformedShells([{ key: 'p1', nodes: [a!, b!, a!], corners: [at(a!), at(b!), at(a!)], thickness: 0.2, color: () => new Color(colour) }], disp, { look: 'surface', curved: false, edgeColor: colour }, { value: 1 }).group;
    try {
      expect(id).toBeGreaterThan(0);
      for (const g of [group, shells]) {
        const lines = g.children.filter((c) => (c as Line).isLine) as Line[];
        expect(lines.length).toBeGreaterThan(0);
        for (const l of lines) expect((l.material as LineBasicMaterial).color.getHex()).toBe(colour);
        expect(lowCurves(g, ground)).toEqual([]);
      }
    } finally { disposeObject(group); disposeObject(shells); }
  });
});
