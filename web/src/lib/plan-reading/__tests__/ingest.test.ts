import { describe, expect, it, vi } from 'vitest';

let inFlight = 0, most = 0;
vi.mock('../../ai/attachments.svelte', () => ({
  prepareImage: async (f: File) => {
    if (f.name.startsWith('huge')) throw new Error('tooLarge');
    return { name: f.name, width: 1000, height: 1000, mediaType: 'image/png', data: 'AA' };
  },
}));
vi.mock('../../ai/client', () => ({
  readPlanImage: async (_img: unknown, _hint: string, _l: string, _b: string) => {
    inFlight++; most = Math.max(most, inFlight);
    await new Promise((r) => setTimeout(r, 20));
    inFlight--;
    const n = ++calls;
    if (n === 2) throw new Error('overloaded');
    return { raw: { sheet_role: 'plan', sheet_name: `read ${n}`, walls: [], rooms: [], dimensions: [], uncertainties: [] }, meta: { inputTokens: 100, outputTokens: 10 } };
  },
}));
let calls = 0;

const { readPlanFiles } = await import('../ingest');
const png = (name: string) => new File(['x'], name, { type: 'image/png' });

describe('drawings into a reading', () => {
  it('reads at most three sheets at once, keeps their order, and a failed read or an unreadable file is a flagged sheet, not a failed step', async () => {
    const files = [png('a.png'), png('b.png'), png('huge.png'), png('c.png'), png('d.png'), png('e.png')];
    const steps: number[] = [];
    const out = await readPlanFiles(files, { locale: 'es', brief: '', useAi: true, onProgress: (p) => steps.push(p.done) });
    expect(most).toBe(3);
    expect(out.reading.sheets.map((s) => s.source.fileName)).toEqual(['a.png', 'b.png', 'huge.png', 'c.png', 'd.png', 'e.png']);
    expect(out.aiCalls).toBe(4);
    expect(out.tokens).toBe(440);
    expect(out.reading.sheets.filter((s) => s.flags.some((f) => f.text.startsWith('planRead.flag.readFailed|overloaded')))).toHaveLength(1);
    expect(out.reading.sheets[2]!.flags[0]!.text).toMatch(/^planRead\.flag\.unreadable/);
    expect(steps.at(-1)).toBe(5);
  });

  it('without the AI the sheets open empty, to draw on, and nothing is sent', async () => {
    calls = 0;
    const out = await readPlanFiles([png('a.png')], { locale: 'es', brief: 'casa', useAi: false });
    expect(calls).toBe(0);
    expect(out.reading.sheets[0]!.items).toEqual([]);
    expect(out.reading.brief).toBe('casa');
  });
});
