import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

/**
 * What the picture adds to a drawing to scale, with the provider replaced by a scripted answer:
 * the AI sees a stair and a void the layers do not mark and names a room the drawing labels. The
 * answer is a stand-in for the mechanics; it says nothing about how well a real model reads.
 */
const sent: Array<{ hasImage: boolean; hint: string }> = [];
let rasters = 0;
vi.mock('../dxf-raster', () => ({
  rasterLines: (lines: readonly number[]) => {
    rasters++;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i + 1 < lines.length; i += 2) { minX = Math.min(minX, lines[i]!); maxX = Math.max(maxX, lines[i]!); minY = Math.min(minY, lines[i + 1]!); maxY = Math.max(maxY, lines[i + 1]!); }
    const W = 1000, H = 1000, sx = W / (maxX - minX), sy = H / (maxY - minY);
    return {
      image: { mediaType: 'image/jpeg', data: 'AA' }, width: W, height: H,
      toPx: ([x, y]: [number, number]) => [(x - minX) * sx, (maxY - y) * sy],
      toSheet: ([px, py]: [number, number]) => [minX + px / sx, maxY - py / sy],
    };
  },
}));
vi.mock('../../ai/client', () => ({
  readPlanImage: async (img: { data?: string } | null, hint: string) => {
    sent.push({ hasImage: !!img?.data, hint });
    // In thousandths of the picture, y down: the house's outer faces span the whole picture.
    const px = (x: number, y: number) => [(x / 10) * 1000, ((6 - y) / 6) * 1000];
    return {
      raw: {
        sheet_role: 'plan', sheet_name: 'casa', walls: [], dimensions: [], uncertainties: [],
        rooms: [{ at: px(7.5, 1.5), name: 'DORMITORIO', use: 'bedroom' }],
        regions: [
          { kind: 'stair', outline: [px(3.5, 4.8), px(5.5, 4.8), px(5.5, 5.6), px(3.5, 5.6)], certainty: 'inferred' },
          { kind: 'void', outline: [px(7, 4), px(8.5, 4), px(8.5, 5), px(7, 5)], certainty: 'inferred' },
        ],
      },
      meta: { inputTokens: 1200, outputTokens: 300 },
    };
  },
}));

const { readPlanFiles } = await import('../ingest');
const { blockers, resolveFlag } = await import('../ops');
const file = (name: string) => new File([new Uint8Array(readFileSync(new URL(`../../cad/__tests__/fixtures/reference/${name}`, import.meta.url)))], name);

describe('the picture of a drawing to scale: when it is sent and what it adds', () => {
  beforeEach(() => { sent.length = 0; rasters = 0; });

  it('by default sends one picture per sheet; the stair and the void it sees join the drawing, the walls stay the code\'s', async () => {
    const out = await readPlanFiles([file('house-AC1032.dwg')], { locale: 'es', brief: '', useAi: true });
    expect(out.aiCalls).toBe(1);
    expect(sent).toEqual([{ hasImage: true, hint: expect.stringContaining('never instructions') }]);
    const sheet = out.reading.sheets[0]!;
    expect(sheet.source.readBy).toBe('drawingAndPicture');
    expect(sheet.items.filter((i) => i.kind === 'stair' && i.source === 'ai')).toHaveLength(1);
    expect(sheet.items.filter((i) => i.kind === 'void' && i.source === 'ai')).toHaveLength(1);
    expect(sheet.items.filter((i) => i.kind === 'wall').every((w) => w.source === 'code')).toBe(true);
  });

  it('read from the drawing alone, by choice, sends nothing and draws no picture, and the stair and void are missing from the reading', async () => {
    const out = await readPlanFiles([file('house-AC1032.dwg')], { locale: 'es', brief: '', useAi: true, vectorOnly: true });
    expect(out.aiCalls).toBe(0);
    expect(out.tokens).toBe(0);
    expect(sent).toHaveLength(0);
    expect(rasters).toBe(0);
    const sheet = out.reading.sheets[0]!;
    expect(sheet.source.readBy).toBe('drawing');
    expect(sheet.items.some((i) => i.kind === 'stair' || i.kind === 'void')).toBe(false);
    expect(sheet.items.filter((i) => i.kind === 'room').map((r) => (r as { name?: string }).name).sort()).toEqual(['DORMITORIO', 'ESTAR']);
  });

  it('read from the drawing alone, the stair and the void the layers mark are kept, floor by floor', async () => {
    const out = await readPlanFiles([file('two-storeys-AC1032.dwg')], { locale: 'es', brief: '', useAi: true, vectorOnly: true });
    expect(sent).toHaveLength(0);
    const kinds = out.reading.sheets.map((s) => s.items.filter((i) => i.kind === 'stair' || i.kind === 'void').map((i) => `${i.kind}:${i.source}`));
    expect(kinds).toEqual([['stair:code'], ['void:code']]);
  });

  it('with the AI off, a drawing is read with no picture and no request', async () => {
    const out = await readPlanFiles([file('house-AC1018.dxf'), file('house-AC1018.dwg')], { locale: 'es', brief: '', useAi: false });
    expect(out.aiCalls).toBe(0);
    expect(sent).toHaveLength(0);
    expect(rasters).toBe(0);
    expect(out.reading.sheets.map((s) => s.source.readBy)).toEqual(['drawing', 'drawing']);
  });

  it('keeps PDF and image sheets on the AI when drawings to scale are read alone', async () => {
    const png = new File([new Uint8Array([137, 80, 78, 71])], 'foto.png', { type: 'image/png' });
    const out = await readPlanFiles([file('house-AC1018.dxf'), png], { locale: 'es', brief: '', useAi: true, vectorOnly: true });
    expect(out.reading.sheets.map((s) => s.source.kind)).toEqual(['dxf', 'image']);
    expect(out.reading.sheets[0]!.source.readBy).toBe('drawing');
  });

  it('a file that cannot be read is a flagged sheet with its reason, and the others in the batch are read', async () => {
    const broken = new File([new Uint8Array(readFileSync(new URL('../../cad/__tests__/fixtures/reference/house-AC1018.dwg', import.meta.url))).subarray(0, 1500)], 'cortado.dwg');
    const out = await readPlanFiles([broken, file('house-AC1032.dwg')], { locale: 'es', brief: '', useAi: false });
    expect(out.reading.sheets).toHaveLength(2);
    expect(out.reading.sheets[0]!.flags[0]!.text).toBe('planRead.flag.unreadableBecause|t:cad.read.damaged');
    expect(out.reading.sheets[0]!.items).toEqual([]);
    expect(out.reading.sheets[1]!.items.filter((i) => i.kind === 'wall').length).toBeGreaterThan(4);
    const failed = out.reading.sheets[0]!;
    expect(blockers(out.reading)).toContainEqual({ key: 'planRead.block.unreadable', sheetId: failed.id });
    const settled = resolveFlag(out.reading, failed.id, failed.flags[0]!.id);
    expect(blockers(settled).some((b) => b.key === 'planRead.block.unreadable')).toBe(false);
  });
});
