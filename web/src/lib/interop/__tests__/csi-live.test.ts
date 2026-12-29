import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readSnapshot, outgoingFor } from '../connect/flows';
import { isCsiSnapshot, snapshotTables, type CsiChanges, type CsiSnapshot } from '../csi/snapshot';
import { installLinked } from '../update';
import { modelStore } from '../../store';
import { checkExchange } from '../exchange-check';
import { stabileoAxes, sub, unit } from '../axes';
import type { Vec3 } from '../exchange';
import { findLink } from '../link';
import { polygonArea } from '../panels';
import { catalogueProfile, catalogueSection } from '../sections';

const snapshot = JSON.parse(readFileSync(join(import.meta.dirname, '../../../../../connect/fixtures/csi-etabs.json'), 'utf8')) as CsiSnapshot;
const read = () => readSnapshot({ format: 'csi', data: structuredClone(snapshot) }, 'etabs', 'C:\\models\\tower.EDB');

describe('a running ETABS, as Stabileo Connect reads it', () => {
  it('is a snapshot of SAP2000 tables with ETABS labels', async () => {
    expect(isCsiSnapshot(snapshot)).toBe(true);
    const x = (await read()).model;
    expect(checkExchange(x)).toEqual([]);
    expect([...new Set(x.members.map((m) => m.id.replace(/#\d+$/, '')))].sort()).toEqual(['B1@Story1', 'C1@Story1', 'C2@Story1', 'C3@Story1']);
    expect(x.members.filter((m) => m.id.startsWith('B1@Story1#')).length).toBeGreaterThan(1);
    expect(x.sections.find((s) => s.id === 'W1')!.catalogue).toBe('AISC W14x90');
    const b1 = x.sections.find((s) => s.id === 'B1')!;
    expect(b1.iy).toBeCloseTo(0.35 * 3.125e-3, 12);
    expect(x.materials.find((m) => m.id === 'A992Fy50')!.e).toBeCloseTo(199947.979, 6);
  });

  it('turns the column ETABS rotates 90° so its local 2 points along +Y', async () => {
    const x = (await read()).model;
    const at = (id: string): Vec3 => { const n = x.nodes.find((q) => q.id === id)!; return [n.x, n.y, n.z]; };
    const c2 = x.members.find((m) => m.id === 'C2@Story1')!;
    const ez = stabileoAxes(unit(sub(at(c2.j), at(c2.i))), c2.roll ?? 0).ez;
    expect(ez.map((v) => Math.round(v * 1e9) / 1e9 + 0)).toEqual([0, 1, 0]);
  });

  it('brings loads, the slab floor meshed with its pressure, the wall, and nested combinations', async () => {
    const r = await read();
    const x = r.model;
    const at = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
    const area = (id: string) => { const pts = x.shells.find((s) => s.id === id)!.nodes.map((n) => at.get(n)!); return polygonArea(pts); };
    const slab = x.loads.filter((l) => l.kind === 'shellPressure' && l.shell.startsWith('F1@Story1#'));
    expect(slab.length).toBeGreaterThan(4);
    expect(slab.reduce((s, l) => s + (l.kind === 'shellPressure' ? l.q * area(l.shell) : 0), 0)).toBeCloseTo(2.5 * 30, 6);
    expect(slab.every((l) => l.kind === 'shellPressure' && l.frame === 'global' && l.dir?.[2] === -1)).toBe(true);
    expect(x.loads.some((l) => l.kind === 'area')).toBe(false);
    const wall = x.loads.filter((l) => l.kind === 'shellPressure' && l.shell.startsWith('W1@Story1'));
    expect(wall.length).toBeGreaterThan(0);
    expect(wall.reduce((s, l) => s + (l.kind === 'shellPressure' ? l.q * area(l.shell) : 0), 0)).toBeCloseTo(0.8 * 15, 6);
    const point = x.loads.find((l) => l.kind === 'memberPoint')!;
    expect(point.kind === 'memberPoint' && point.member.startsWith('B1@Story1')).toBe(true);
    expect(point).toMatchObject({ p: [0, 0, -20] });
    expect(x.combinations.find((c) => c.name === 'ULS-W')!.factors).toEqual([{ case: 'Dead', factor: 1.2 }, { case: 'Live', factor: 1.6 }, { case: 'Wind', factor: 0.5 }]);
    expect(x.supports.find((s) => s.node === '3@Base')!.springs).toEqual({ tz: 5000 });
    expect(r.report.findings.map((f) => f.code)).toContain('interop.panelsMeshed');
    expect(r.report.findings.map((f) => f.code)).not.toContain('etabs.floorAsLoads');
  });

  it('leaves out rows that are not objects of text, and refuses what is not a snapshot', async () => {
    const bad = structuredClone(snapshot) as unknown as { tables: Record<string, unknown> };
    bad.tables['JOINT COORDINATES'] = [...(bad.tables['JOINT COORDINATES'] as unknown[]), null, 7, ['x'], { Joint: { nested: 1 } }];
    bad.tables['FRAME LOADS - POINT'] = 'oops';
    expect(snapshotTables(bad as unknown as CsiSnapshot).get('JOINT COORDINATES')).toHaveLength(8);
    await expect(readSnapshot({ format: 'csi', data: { schema: 'stabileo.revit' } }, 'etabs', 'x')).rejects.toThrow(/not a SAP2000 or ETABS/);
  });

  it('sends back the sections changed in Stabileo, by catalogue name with the dimensions to define them', async () => {
    const incoming = await read();
    modelStore.clear();
    installLinked(incoming.model, { program: 'etabs', document: 'C:\\models\\tower.EDB' });
    const p = catalogueProfile('IPE 400')!;
    const s = catalogueSection('x', p);
    const ipe = modelStore.addSection({ name: 'IPE 400', a: s.a, iy: s.iy, iz: s.iz, j: s.j, b: s.b, h: s.h, tw: s.tw, tf: s.tf, shape: 'I', profileName: 'IPE 400' } as never);
    const linkGroup = findLink(modelStore.model, 'etabs', 'C:\\models\\tower.EDB')!;
    for (const [id, stb] of Object.entries(linkGroup.link.members)) if (id.startsWith('B1@Story1')) modelStore.updateElementSection(stb, ipe);
    const out = await outgoingFor(incoming, { sections: true });
    const changes = out.changes.data as CsiChanges;
    expect(out.changes.format).toBe('csi');
    expect(changes.sections).toHaveLength(1);
    expect(changes.sections[0]).toMatchObject({ frame: 'B1@Story1', name: 'IPE400', shape: 'I/Wide Flange', material: '4000Psi' });
    expect(changes.sections[0]!.t3).toBeCloseTo(0.4, 9);
    expect((await outgoingFor(incoming, { sections: false })).count).toBe(0);
  });

  it('sends a section the program defines but no frame uses by its name there', async () => {
    const changed = structuredClone(snapshot);
    for (const r of changed.tables['FRAME SECTION ASSIGNMENTS']!) if (r.Frame === 'B1@Story1') r.AnalSect = 'W1';
    const first = await read();
    modelStore.clear();
    installLinked(first.model, { program: 'etabs', document: 'C:\\models\\tower.EDB' });
    const incoming = await readSnapshot({ format: 'csi', data: changed }, 'etabs', 'C:\\models\\tower.EDB');
    expect(incoming.model.sections.map((s) => s.id)).not.toContain('B1');
    const changes = (await outgoingFor(incoming, { sections: true })).changes.data as CsiChanges;
    expect(changes.sections).toEqual([expect.objectContaining({ frame: 'B1@Story1', name: 'B1', shape: 'General' })]);
  });
});
