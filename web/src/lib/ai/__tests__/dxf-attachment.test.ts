import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import '../../store/index';
import { templateContext, templatePicture, readDxfForAi, dxfAttachment } from '../dxf-attachment';
import { AttachmentTray, isDxfFile, type AiImage } from '../attachments.svelte';
import type { Underlay } from '../../model/underlay';

const square = (cx: number, cy: number, s: number) => [
  cx - s, cy - s, cx + s, cy - s, cx + s, cy - s, cx + s, cy + s, cx + s, cy + s, cx - s, cy + s, cx - s, cy + s, cx - s, cy - s,
];

function underlay(): Underlay {
  const segments = [
    0, 0, 12, 0, 12, 0, 12, 8, 12, 8, 0, 8, 0, 8, 0, 0, 6, 0, 6, 8,
    ...square(0, 0, 0.15), ...square(12, 8, 0.15),
    2, 1, 2.2, 1,
    9, 6, 11, 6,
  ];
  const segLayer = [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2, 3];
  return { id: 'u', name: 'plan', z: 0, segments, segLayer, layers: ['Muro1', 'COL', 'FURNITURE', 'STAIR'], dx: 100, dy: 50, rotationDeg: 0, visible: true, unit: 'm' };
}

const dxf = (entities: string) => `0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities}0\nENDSEC\n0\nEOF\n`;
const line = (layer: string, x1: number, y1: number, x2: number, y2: number) => `0\nLINE\n8\n${layer}\n10\n${x1}\n20\n${y1}\n30\n0\n11\n${x2}\n21\n${y2}\n31\n0\n`;

describe('a DXF given to Stabileo AI', () => {
  beforeEach(() => modelStore.clear());

  it('boxes a stair layer of a hundred thousand segments, as a hatched one has', () => {
    const n = 100_000, segments: number[] = [], segLayer: number[] = [];
    for (let i = 0; i < n; i++) { segments.push(i / n, 2, i / n, 3); segLayer.push(0); }
    const u: Underlay = { id: 'u', name: 'plan', z: 0, segments, segLayer, layers: ['STAIR'], dx: 0, dy: 0, rotationDeg: 0, visible: true, unit: 'm' };
    expect(templateContext('plan.dxf', 'm', u)).toMatch(/0\.00,2\.00 → 1\.00,3\.00/);
  });

  it('finds the columns of a hatched column layer of twenty thousand segments', () => {
    const segments: number[] = [], segLayer: number[] = [];
    for (let c = 0; c < 200; c++) {
      const x = (c % 20) * 5, y = Math.floor(c / 20) * 5;
      segments.push(...square(x, y, 0.15));
      for (let k = 1; k < 100; k++) segments.push(x - 0.15, y - 0.15 + k * 0.003, x + 0.15, y - 0.15 + k * 0.003);
    }
    for (let i = 0; i < segments.length / 4; i++) segLayer.push(0);
    const u: Underlay = { id: 'u', name: 'plan', z: 0, segments, segLayer, layers: ['COL'], dx: 0, dy: 0, rotationDeg: 0, visible: true, unit: 'm' };
    const line = templateContext('plan.dxf', 'm', u).split('\n').find((l) => l.startsWith('Columns drawn'))!;
    expect(line.match(/ 0\.30×0\.30/g)).toHaveLength(200);
    expect(line).toContain('95.00,45.00 0.30×0.30');
  });

  it('frames the plan, not a stray entity far from it, with a bounded grid', () => {
    const u = underlay();
    const walls: number[] = [];
    for (let k = 0; k <= 24; k++) walls.push(0, k / 3, 12, k / 3);
    u.segments = [...walls, ...u.segments, 1e9, 1e9, 1e9 + 1, 1e9];
    u.segLayer = [...walls.map(() => 0).slice(0, walls.length / 4), ...u.segLayer!, 0];
    const pic = templatePicture(u, 1600)!;
    expect(pic.width).toBeLessThan(1700);
    expect(pic.lines.filter((l) => l[4] !== 'plan').length).toBeLessThan(200);
    expect(pic.lines.filter((l) => l[4] === 'plan').every((l) => l.slice(0, 4).every((v) => Math.abs(v as number) < 1e4))).toBe(true);
    expect(pic.labels.map((l) => l.text)).toEqual(expect.arrayContaining(['100', '105', '110']));
    expect(templateContext('plan.dxf', 'm', u)).toContain('Extent of the drawing: x 99.85 to 112.15');
  });

  it('tells the model the frame, the layers, the drawn columns, the stair and the wall lines in metres, longest first', () => {
    const c = templateContext('plan.dxf', 'mm', underlay());
    expect(c).toMatch(/^\[DXF template "plan\.dxf" is loaded/);
    expect(c).toContain('the file declared mm; its size says m');
    expect(c).toContain('Extent of the drawing: x 99.85 to 112.15, y 49.85 to 58.15 m.');
    expect(c).toMatch(/Layers \(segments\): COL 8, Muro1 5, /);
    expect(c).toContain('Columns drawn on a column layer (centre x,y; b×h): 100.00,50.00 0.30×0.30; 112.00,58.00 0.30×0.30.');
    expect(c).toContain('Stair drawn within 109.00,56.00 → 111.00,56.00.');
    const walls = c.split('\n').filter((l) => l.startsWith('Muro1 '));
    expect(walls[0]).toBe('Muro1 100.00,50.00,112.00,50.00');
    expect(walls).toHaveLength(5);
    expect(c).not.toContain('FURNITURE 102');
  });

  it('pictures the template on a metre grid, labelled every 5 m', () => {
    const pic = templatePicture(underlay(), 1600)!;
    expect(pic.width).toBe(1600);
    expect(pic.lines.filter((l) => l[4] === 'plan')).toHaveLength(15);
    expect(pic.labels.map((l) => l.text)).toEqual(expect.arrayContaining(['100', '105', '110', '50', '55']));
  });

  it('lays a drawing in mm-declared metres at the origin, as the template, and keeps the template when read', async () => {
    const walls = [line('Muro', 1000, 2000, 1012, 2000), line('Muro', 1012, 2000, 1012, 2008), line('Muro', 1012, 2008, 1000, 2008), line('Muro', 1000, 2008, 1000, 2000)];
    const furniture = Array.from({ length: 30 }, (_, i) => line('Muro', 1001 + (i % 10), 2001 + Math.floor(i / 10), 1001.6 + (i % 10), 2001 + Math.floor(i / 10)));
    const r = await readDxfForAi(dxf([...walls, ...furniture].join('')), 'block.dxf');
    expect('dxf' in r).toBe(true);
    if (!('dxf' in r)) return;
    expect(r.dxf.unit).toBe('m');
    expect(r.dxf.extent.x1 - r.dxf.extent.x0).toBeCloseTo(12, 6);
    expect(Math.abs(r.dxf.extent.x0)).toBeLessThan(1.5);
    expect(modelStore.underlays).toHaveLength(1);
    expect(r.dxf.context).toContain('the file declared mm; its size says m');
  });

  it('takes the template out again when the drawing cannot be pictured', async () => {
    const walls = [line('Muro', 0, 0, 12, 0), line('Muro', 12, 0, 12, 8), line('Muro', 12, 8, 0, 8), line('Muro', 0, 8, 0, 0)];
    await expect(dxfAttachment(new File([dxf(walls.join(''))], 'plan.dxf'))).rejects.toMatchObject({ reason: 'unreadable' });
    expect(modelStore.underlays).toHaveLength(0);
  });

  it('refuses a file that is not a drawing', async () => {
    expect(await readDxfForAi('not a dxf at all', 'x.dxf')).toEqual({ refused: expect.any(String) });
  });

  it('the tray takes a DXF only where drawings are taken, and its picture carries the context', async () => {
    const file = new File(['0\nEOF\n'], 'plan.DXF');
    expect(isDxfFile(file)).toBe(true);
    const tray = new AttachmentTray();
    await tray.add([file]);
    expect(tray.items).toHaveLength(0);
    expect(tray.refusal).toBe('type');
    const picture: AiImage = { mediaType: 'image/jpeg', data: 'AAAA', name: 'plan.DXF', width: 10, height: 10, context: '[DXF template …]' };
    tray.dxfReader = async () => picture;
    await tray.add([file]);
    expect(tray.items).toEqual([picture]);
    expect(tray.take()[0]!.context).toBe('[DXF template …]');
  });
});
