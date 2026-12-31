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
    if (interruptedFrom !== null && calls >= interruptedFrom) throw failure();
    const n = ++calls;
    if (n === 2) throw new Error('overloaded');
    return { raw: { sheet_role: 'plan', sheet_name: `read ${n}`, walls: [], rooms: [], dimensions: [], uncertainties: [] }, meta: { inputTokens: 100, outputTokens: 10 } };
  },
}));
let calls = 0;
let interruptedFrom: number | null = null;
let failure = (): Error => new AiServiceError('interrupted', 503);

const { AiProviderError, AiServiceError } = await import('../../ai/providers/types');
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

  it('an interruption of the service with nothing read keeps the files for another try', async () => {
    calls = 0; interruptedFrom = 0;
    await expect(readPlanFiles([png('a.png'), png('b.png')], { locale: 'es', brief: '', useAi: true })).rejects.toMatchObject({ name: 'AiServiceError', status: 503 });
    interruptedFrom = null;
  });

  it.each([
    ['an answer cut by the provider after it had started', () => new AiProviderError('unavailable'), true],
    ['a connection lost on the way', () => new AiProviderError('connection'), true],
    ['an answer that never ended', () => new AiProviderError('truncated'), true],
    ['another request of the account still running', () => new AiServiceError('busy', 409), true],
    ['a refusal to read that drawing', () => new AiProviderError('refusal'), false],
    ['a drawing the provider does not take', () => new AiProviderError('badRequest', 400), false],
  ])('%s, with nothing read, keeps the files only if another try may read them', async (_what, cause, kept) => {
    calls = 0; interruptedFrom = 0; failure = cause;
    const out = await readPlanFiles([png('a.png')], { locale: 'es', brief: '', useAi: true }).catch((e: unknown) => e);
    interruptedFrom = null; failure = () => new AiServiceError('interrupted', 503);
    if (kept) expect(out).toMatchObject({ message: cause().message });
    else expect(out).toMatchObject({ aiCalls: 0, reading: { sheets: [{ flags: [{}] }] } });
  });

  it('an interruption after a sheet was read, and paid, keeps that sheet and flags the others', async () => {
    calls = 0; interruptedFrom = 1;
    const out = await readPlanFiles([png('a.png'), png('b.png')], { locale: 'es', brief: '', useAi: true });
    interruptedFrom = null;
    expect(out.aiCalls).toBe(1);
    expect(out.reading.sheets.filter((s) => s.flags.some((f) => f.text.startsWith('planRead.flag.readFailed|interrupted')))).toHaveLength(1);
  });
});
