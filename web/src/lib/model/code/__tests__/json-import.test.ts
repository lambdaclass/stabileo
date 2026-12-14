import { describe, it, expect } from 'vitest';
import { importJson, looksLikeJson } from '../json-import';
import { codeToModel, modelToCode } from '../format';
import type { ModelSnapshot } from '../../../store/history.svelte';

const base = {
  name: 'Galpón',
  nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 6, y: 0, z: 0 }]],
  elements: [[7, { id: 7, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  materials: [[1, { id: 1, name: 'S275', e: 200000, nu: 0.3, rho: 78.5 }]],
  sections: [[1, { id: 1, name: 'IPN 300', a: 0.0069, iz: 9.8e-5 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
  loadCases: [{ id: 1, type: 'D', name: 'D' }],
  combinations: [],
  loads: [],
  nextId: { node: 3, element: 8, material: 2, section: 2, support: 2, load: 1, loadCase: 2, combination: 1 },
} as unknown as ModelSnapshot;

describe('JSON pasted into the code editor', () => {
  it('is told apart from model code, BOM or not', () => {
    expect(looksLikeJson('﻿  {"loads": []}')).toBe(true);
    expect(looksLikeJson('stabileo-model 1\nnode 1 0 0 0')).toBe(false);
  });

  it('a few blocks of a .ded replace only those families of the open model, and read back as code', () => {
    const blocks = JSON.stringify({
      loadCases: [{ id: 1, type: 'D', name: 'Cargas permanentes (D)' }, { id: 4, type: 'W', name: 'Viento (Wx)' }],
      combinations: [{ id: 1, name: '1.4 D', factors: [{ caseId: 1, factor: 1.4 }] }],
      loads: [{ type: 'distributed3d', data: { id: 1, elementId: 7, qZI: -0.198, qZJ: -0.198, frame: 'projected', caseId: 1 } }],
      nextId: { load: 2 },
    }, null, 2);
    const r = importJson(blocks, base);
    if (!r.ok) throw new Error('not read');
    expect(r.whole).toBe(false);
    expect(r.fields).toEqual(['loadCases', 'combinations', 'loads']);
    const back = codeToModel(modelToCode(r.snapshot));
    expect(back.errors).toEqual([]);
    expect(back.snapshot!.nodes).toHaveLength(2);
    expect(back.snapshot!.loadCases).toHaveLength(2);
    expect((back.snapshot!.loads as unknown as Array<{ data: { frame: string } }>)[0]!.data.frame).toBe('projected');
  });

  it('a whole project file is the model it carries, and plain entity objects are accepted', () => {
    const file = JSON.stringify({ version: '2.0', name: 'Otro', snapshot: {
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 3 }],
      elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2 }],
    } });
    const r = importJson(file, base);
    if (!r.ok) throw new Error('not read');
    expect(r.whole).toBe(true);
    const back = codeToModel(modelToCode(r.snapshot));
    expect(back.errors).toEqual([]);
    expect(back.snapshot!.elements).toMatchObject([[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2 }]]);
    expect(back.snapshot!.loadCases).toEqual([]);
  });

  it('a project file whose snapshot holds only a few blocks merges them, it does not replace the model', () => {
    const r = importJson(JSON.stringify({ version: '2.0', snapshot: { loadCases: [{ id: 3, type: 'L', name: 'L' }] } }), base);
    if (!r.ok) throw new Error('not read');
    expect(r.whole).toBe(false);
    expect((r.snapshot.nodes as unknown[]).length).toBe(2);
    expect(r.snapshot.loadCases).toEqual([{ id: 3, type: 'L', name: 'L' }]);
  });

  it('says where a broken JSON breaks, and when it carries nothing of a model', () => {
    const r = importJson('{\n  "loads": [\n    { "type": "nodal3d", }\n  ]\n}', base);
    expect(r.ok).toBe(false);
    if (r.ok || r.reason !== 'invalid') throw new Error('expected invalid');
    expect(r.line).toBe(3);
    expect(importJson('{"foo": 1}', base)).toEqual({ ok: false, reason: 'empty' });
  });
});
