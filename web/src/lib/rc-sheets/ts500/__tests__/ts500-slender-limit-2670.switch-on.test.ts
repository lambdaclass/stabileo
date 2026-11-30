import { describe, it, expect } from 'vitest';
import type { ColumnDemand } from '../../column-row';
import { makeFmt } from '../../format';
import { rulesFor } from '../../codes';
import es from '../../../i18n/locales/es';
import en from '../../../i18n/locales/en';
import pt from '../../../i18n/locales/pt';
import de from '../../../i18n/locales/de';
import fr from '../../../i18n/locales/fr';
import tr from '../../../i18n/locales/tr';
import hu from '../../../i18n/locales/hu';
import zh from '../../../i18n/locales/zh';

const dicts = { es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>;
const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, tieDia: 8, diameters: [12, 14, 16, 20, 25] };
const KEY = 'rcSheets.ts500.u.slenderLimit';

const column = (lambda: number): ColumnDemand => ({
  key: 'column:1:0', name: 'C1', b: 0.4, h: 0.4, length: lambda * 0.12 + 0.4, lu: lambda * 0.12, psiTop: 20, psiBot: 20,
  cases: [{ combo: 'U', pu: 600, mxTop: 40, mxBot: -40, myTop: 10, myBot: -10, vx: 10, vy: 10 }],
});

const refusal = (lambda: number) => rulesFor('ts500-2000').columnRow(column(lambda), ctx, undefined, f).verifications.filter((v) => v.label === KEY);

describe('#2670 TS 500 non-sway exemption above ℓk/i = 40 is not certified from 34 − 12·M1/M2 alone', () => {
  it.skip('known wrong result: #2670: ℓk/i = 43 at M1/M2 = −1 (limit 46, above the 40 that CIRSOC 201 §6.2.5.1(c) caps it at) is refused, not passed unmagnified', () => {
    const r = rulesFor('ts500-2000').columnRow(column(43), ctx, undefined, f);
    const lines = r.verifications.filter((v) => v.label === KEY);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.ok).toBe(false);
    expect(lines[0]!.demand).toBe('ℓk/i = 43.0');
    expect(lines[0]!.capacity).toBe('34 − 12·M1/M2 = 46.0 > 40');
    expect(r.verifications.every((v) => v.ok)).toBe(false);
  });

  it('ℓk/i = 39 stays exempt and ℓk/i = 47 is magnified: neither is refused', () => {
    expect(refusal(39)).toEqual([]);
    expect(refusal(47)).toEqual([]);
  });

  it.skip('known wrong result: #2670: every offered locale has the refusal text', () => {
    for (const [code, d] of Object.entries(dicts)) expect(d[KEY], code).toMatch(/TS 500/);
  });
});
