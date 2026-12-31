import { describe, expect, it, vi } from 'vitest';
import { rcSheetNotices, type RcNoticeInput } from '../sheet-notices';
import type { LeftOut } from '../coverage';
import { inSentence, t, tp, tpn } from '../../i18n';

const input = (over: Partial<RcNoticeInput> = {}): RcNoticeInput => ({
  words: { t, tp, tpn, inSentence: (l) => inSentence(l, 'en'), locale: 'en' }, covers: [], applyCovers: () => {}, seismic: null, seismicTexts: '', setSeismic: () => {}, left: [], ...over,
});
const flight = (n: number, level: string) => ({ reason: 'layout', kind: 'slab', name: `Flight ${n} · ${level}`, level, members: 2 }) as unknown as LeftOut;
const twist = (name: string, tu: number) => ({ reason: 'torsion', name, level: 'L1', members: 1, tu, limit: 2 }) as unknown as LeftOut;
const by = (i: RcNoticeInput, id: string) => rcSheetNotices(i).find((n) => n.id === id);

describe('what the concrete sheets say beside their rows', () => {
  it('with nothing to say, only that they are in testing', () => {
    expect(rcSheetNotices(input()).map((n) => n.id)).toEqual(['testing']);
  });

  it('members out for one reason make one line, with every name and storey once, and all of them count', () => {
    const left = ['GF', 'L1', 'L2'].flatMap((l) => [flight(1, l), flight(2, l)]), n = by(input({ left }), 'leftOut')!;
    expect(n.text).toBe(tpn('rcSheets.leftOut.summary', 12));
    expect(n.lines).toHaveLength(1);
    expect(n.lines![0]!.text).toContain('Flight 1 and Flight 2 (GF, L1, L2)');
    expect(n.lines![0]!.data).toEqual({ 'data-reason': 'layout' });
    expect(n.note).toBe(t('rcSheets.leftOut.note'));
  });

  it('columns in torsion keep a line each, with their own moment', () => {
    const n = by(input({ left: [twist('C1', 5), twist('C2', 7)] }), 'torsion')!;
    expect(n.lines!.map((l) => /C\d.*?(\d\.\d)/.exec(l.text)?.[1])).toEqual(['5.0', '7.0']);
  });

  it('the seismic advice and the covers carry their action', () => {
    const set = vi.fn(), apply = vi.fn();
    by(input({ seismic: 'recommend', setSeismic: set }), 'seismic')!.action!.run();
    by(input({ seismic: 'withoutLoads', setSeismic: set }), 'seismic')!.action!.run();
    expect(set.mock.calls).toEqual([[true], [false]]);
    const cover = { kind: 'beam', cover: 25, minimum: 27, target: 30, origin: 'stored', rule: { kind: 'stirrup' } } as const, n = by(input({ covers: [cover], applyCovers: apply }), 'covers')!;
    expect(n.lines![0]!.data).toEqual({ 'data-kind': 'beam', 'data-origin': 'stored', 'data-target': '30' });
    n.action!.run();
    expect(apply).toHaveBeenCalledOnce();
  });

  it('names the seismic rules each code designs with', () => {
    for (const seismicTexts of ['', '21', '103'] as const) for (const seismic of ['recommend', 'withoutLoads'] as const) {
      expect(by(input({ seismic, seismicTexts }), 'seismic')!.text).toBe(t(`rcSheets.seismicAdvice.${seismic}${seismicTexts}`));
    }
    expect(by(input({ seismic: 'recommend', seismicTexts: '103' }), 'seismic')!.text).toContain('INPRES-CIRSOC 103');
  });

  it('rows read from one result, and walls with no mesh, say so', () => {
    expect(by(input({ basis: 'single' }), 'basis')!.tone).toBe('warning');
    expect(by(input({ wallsNoMesh: 21 }), 'wallsNoMesh')!.text).toMatch(/^21 walls/);
    expect(by(input({ wallsNoMesh: 0 }), 'wallsNoMesh')).toBeUndefined();
  });
});
