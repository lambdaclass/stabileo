import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseCadDxf, coreBBox, suggestUnitFromExtent, typicalEntitySize } from '../parse';
import { readCadFile } from '../read-file';
import { suggestLayerMappings, extractArchPlan } from '../classify';
import { flatDocument, drawnLayers, drawnCounts } from '../flatten';
import { cadSegments } from '../../model/underlay';
import { cropDoc } from '../infer';
import type { CadDocument } from '../types';
import { writeDxf } from './dxf-writer-fixture';
import { HOUSE, inBlock, type P } from './fixtures/reference/truth';

async function doc(file: string): Promise<CadDocument> {
  const r = await readCadFile(new File([new Uint8Array(readFileSync(new URL(`./fixtures/reference/${file}`, import.meta.url)))], file));
  if (!r.ok) throw new Error(r.failure);
  return r.doc;
}

/** What the Modeler's CAD wizard extracts: the drawing with its blocks drawn through, column inserts kept as symbols. */
function wizardPlan(d: CadDocument) {
  const unit = d.suggestedUnit ?? 'm';
  const mappings = suggestLayerMappings(d, unit);
  const flat = flatDocument(d, new Set(mappings.filter((m) => m.role === 'column').map((m) => m.layer)));
  return { mappings, plan: extractArchPlan(flat, mappings, unit), flat };
}

const near = (a: { x: number; y: number }, b: P, tol = 0.02) => Math.hypot(a.x - b[0], a.y - b[1]) <= tol;

describe('the Modeler\'s CAD wizard reads through blocks', () => {
  it('extracts the same walls and columns from the house drawn inside one turned block as from the house drawn plainly', async () => {
    const plain = wizardPlan(await doc('house-AC1032.dwg'));
    const wrapped = wizardPlan(await doc('house-in-block-AC1032.dwg'));
    expect(plain.plan.walls.length).toBeGreaterThan(0);
    expect(wrapped.plan.walls).toHaveLength(plain.plan.walls.length);
    for (const w of plain.plan.walls) {
      const a = inBlock([w.a.x, w.a.y]), b = inBlock([w.b.x, w.b.y]);
      expect(wrapped.plan.walls.some((x) => (near(x.a, a) && near(x.b, b)) || (near(x.a, b) && near(x.b, a))), `wall ${JSON.stringify(w)}`).toBe(true);
    }
    expect(plain.plan.columns).toHaveLength(HOUSE.columns.length);
    expect(wrapped.plan.columns).toHaveLength(HOUSE.columns.length);
    for (const c of HOUSE.columns) expect(wrapped.plan.columns.some((x) => near(x.at, inBlock(c.at))), `column ${c.at}`).toBe(true);
  });

  it('suggests the roles of layers named only inside the block', async () => {
    const d = await doc('house-in-block-AC1032.dwg');
    const { mappings } = wizardPlan(d);
    expect(mappings.find((m) => m.layer === 'A-MUROS')?.role).toBe('wall');
    expect(mappings.find((m) => m.layer === 'S-COLUMNAS')?.role).toBe('column');
  });

  it('counts each layer\'s contents with blocks drawn through, and leaves a frozen layer out of the drawn ones', async () => {
    const d = await doc('house-in-block-AC1032.dwg');
    expect(d.layers.find((l) => l.name === 'A-MUROS')?.total).toBe(0);
    const counts = drawnCounts(d);
    expect(counts.get('A-MUROS')).toBe(HOUSE.wallFaceLines.model + HOUSE.wallFaceLines.core);
    expect(drawnLayers(d)).not.toContain(HOUSE.frozenLayer);
    expect(drawnLayers(d)).toContain('A-MUROS');
  });

  it('crops and reads a floor of a plan drawn in one block, where the block itself gave the extraction nothing', async () => {
    const d = await doc('house-in-block-AC1032.dwg');
    const { mappings, flat } = wizardPlan(d);
    const corners = [inBlock([0, 0]), inBlock([10, 0]), inBlock([10, 6]), inBlock([0, 6])];
    const win = { x0: Math.min(...corners.map((c) => c[0])) - 0.5, x1: Math.max(...corners.map((c) => c[0])) + 0.5, y0: Math.min(...corners.map((c) => c[1])) - 0.5, y1: Math.max(...corners.map((c) => c[1])) + 0.5 };
    const cropped = extractArchPlan(cropDoc(flat, win), mappings, 'm');
    expect(cropped.walls.length).toBeGreaterThan(0);
    expect(extractArchPlan(cropDoc(d, win), mappings, 'm').walls).toHaveLength(0);
  });

  it('sees the size of the plan inside a block for the unit check, with enough of its lines to judge', async () => {
    const d = await doc('house-in-block-AC1032.dwg');
    expect(typicalEntitySize(d)).toBeNull();
    const flat = flatDocument(d);
    expect(typicalEntitySize(flat)).not.toBeNull();
    expect(suggestUnitFromExtent(coreBBox(flat), 'm', typicalEntitySize(flat))).toBeNull();
    expect(suggestUnitFromExtent(coreBBox(flat), 'mm', typicalEntitySize(flat))?.suggested).toBe('m');
  });

  it('gives the extent of what it draws: a turned block by its lines and not by its box, and nothing of a frozen layer', async () => {
    const d = await doc('house-in-block-AC1032.dwg'), flat = flatDocument(d);
    const pts = flat.entities.flatMap((e) => (e.kind === 'line' ? [e.a, e.b] : e.kind === 'polyline' ? e.pts : e.kind === 'text' ? [e.at] : e.kind === 'insert' ? [] : [{ x: e.center.x - e.r, y: e.center.y - e.r }, { x: e.center.x + e.r, y: e.center.y + e.r }]));
    expect(flat.bbox!.minX).toBeCloseTo(Math.min(...pts.map((p) => p.x)), 6);
    expect(flat.bbox!.maxY).toBeCloseTo(Math.max(...pts.map((p) => p.y)), 6);
    expect(flat.bbox!.maxX - flat.bbox!.minX).toBeLessThanOrEqual(d.bbox!.maxX - d.bbox!.minX + 1e-9);
    expect(flatDocument(d)).toBe(flat);
  });

  it('draws a template of the plan in a block with its own layers, chosen and hidden like any other', async () => {
    const d = await doc('house-in-block-AC1032.dwg');
    const walls = cadSegments(d, 'm', new Set(['A-MUROS']));
    expect(walls.segments.length / 4).toBe(HOUSE.wallFaceLines.model + HOUSE.wallFaceLines.core);
    const shown = cadSegments(d, 'm', new Set(drawnLayers(d)));
    const frozenToo = cadSegments(d, 'm', new Set([...drawnLayers(d), HOUSE.frozenLayer]));
    expect(frozenToo.segments.length - shown.segments.length).toBe(4);
  });
});

describe('the parser keeps what blocks carry', () => {
  it('keeps the attributes of a model-space insert and of an array\'s copies, tag and value as written', () => {
    const d = parseCadDxf(writeDxf({
      blocks: [{ name: 'B', shapes: [{ t: 'line', layer: '0', a: [0, 0], b: [1, 0] }] }],
      entities: [{ t: 'insert', layer: 'L', block: 'B', at: [0, 0], attribs: [['TIPO', 'PUERTA'], ['ANCHO', '0.80']] }, { t: 'insert', layer: 'L', block: 'B', at: [5, 0], cols: 2, dc: 1 }],
    }), 'x.dxf');
    const inserts = d.entities.filter((e) => e.kind === 'insert');
    expect(inserts).toHaveLength(3);
    expect(inserts[0]).toMatchObject({ attributes: [{ tag: 'TIPO', value: 'PUERTA' }, { tag: 'ANCHO', value: '0.80' }] });
    expect(inserts[1]!.kind === 'insert' && inserts[1]!.attributes).toBeFalsy();
    expect(d.unsupported).toEqual({});
  });

  it('lists the external references a drawing inserts, never fetched, with how many times', () => {
    const d = parseCadDxf(writeDxf({
      blocks: [{ name: 'ESTRUCTURA', xref: '../estructura.dwg', shapes: [] }, { name: 'NUNCA', xref: 'x.dwg', shapes: [] }, { name: 'B', shapes: [{ t: 'insert', layer: '0', block: 'ESTRUCTURA', at: [0, 0] }] }],
      entities: [{ t: 'insert', layer: 'L', block: 'ESTRUCTURA', at: [0, 0] }, { t: 'insert', layer: 'L', block: 'B', at: [9, 9], cols: 2, dc: 1 }],
    }), 'x.dxf');
    expect(d.externalRefs).toEqual([{ name: 'ESTRUCTURA', path: '../estructura.dwg', inserts: 3 }]);
    expect(d.warnings).toContain('externalRef:ESTRUCTURA:3');
  });

  it('counts the inserts clipped with XCLIP, drawn whole', () => {
    const d = parseCadDxf(writeDxf({ blocks: [{ name: 'B', shapes: [{ t: 'line', layer: '0', a: [0, 0], b: [1, 0] }] }], entities: [{ t: 'insert', layer: 'L', block: 'B', at: [0, 0] }], clipFilters: 2 }), 'x.dxf');
    expect(d.warnings).toContain('clippedInserts:2');
  });

  it('adds a layer named only inside a block to the layer list', () => {
    const d = parseCadDxf(writeDxf({ blocks: [{ name: 'B', shapes: [{ t: 'line', layer: 'SOLO-EN-BLOQUE', a: [0, 0], b: [1, 0] }] }], entities: [{ t: 'insert', layer: 'L', block: 'B', at: [0, 0] }] }), 'x.dxf');
    expect(d.layers.map((l) => l.name)).toContain('SOLO-EN-BLOQUE');
  });
});
