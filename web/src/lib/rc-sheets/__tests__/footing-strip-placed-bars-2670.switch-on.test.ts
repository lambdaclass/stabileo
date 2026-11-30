import { describe, expect, it } from 'vitest';
import { rulesFor } from '../codes';
import { groupDemand } from '../footing-choice';
import type { SheetCode } from '../types';
import type { FootingAdopted, FootingContext, FootingDemand, GroupStrip } from '../footing-types';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const fmt = (v: number, d = 2) => v.toFixed(d);
const LABEL = 'rcSheets.u.footStripPlaced';
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const column = (n: number, x: number, y: number, N: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 },
});
const mat = (N: number) => groupDemand({ kind: 'mat', reason: 'project', members: [column(1, 0, 0, N), column(2, 3.1, 0, N), column(3, 0, 2.3, N), column(4, 3.1, 2.3, N), column(5, 0, 5.9, N), column(6, 3.1, 5.9, N)] });
const strips = (r: { group?: unknown }) => (r.group as { strips: GroupStrip[] }).strips;
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19'];

describe.each(CODES)('#2670 %s a mat strip credited a share of the mesh per metre rather than the bars inside it', (code) => {
  const R = rulesFor(code);
  const base = R.footingRow(mat(800), ctx, undefined, fmt);
  const a = { ...base.adopted, x: { dia: 16, spacing: 0.3 }, y: { dia: 16, spacing: 0.3 } } as FootingAdopted;
  const s0 = strips(R.footingRow(mat(800), ctx, a, fmt)).find((s) => s.dir === 'x' && s.columns.join() === 'C3,C4')!;

  it.skip('known wrong result: #2670: the middle strip holds fewer bars than its share: the bars inside it give less moment', () => {
    expect(s0.placed.phiMnBottom).toBeLessThan(s0.phiMnBottom - 1);
  });

  it.skip('known wrong result: #2670: a bottom moment between the two passes the strip line and is named not verified', () => {
    const N = (800 * (s0.placed.phiMnBottom + s0.phiMnBottom)) / 2 / s0.mBottom;
    const r = R.footingRow(mat(N), ctx, a, fmt);
    const name = 'X: C3–C4';
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.footStripBottom' && v.clause!.endsWith(name))!.ok).toBe(true);
    expect(r.verifications.filter((v) => v.label === LABEL).map((v) => [v.ok, v.clause])).toEqual([[false, `§13.3.4.1 · ${name}`]]);
    expect(r.status).toBe('fail');
  });

  it('the proposed mat has no such line (negative)', () => {
    expect(base.verifications.some((v) => v.label === LABEL)).toBe(false);
  });
});

it.skip('known wrong result: #2670: the strip-steel line reads in every offered locale', () => {
  for (const [l, dict] of Object.entries({ es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>)) expect(dict[LABEL], l).toMatch(/\S/);
});
