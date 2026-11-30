import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE, rulesFor } from '../codes';
import { analyseGroup } from '../footing-group';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { winklerStrip } from '../footing-winkler';
import { groupDemand } from '../footing-choice';
import type { FootingAdopted, FootingContext, FootingDemand, FootingGroup } from '../footing-types';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const LABEL = 'rcSheets.u.footWinklerContact';
const fmt = (v: number, d = 2) => v.toFixed(d);
const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
const column = (n: number, x: number, U: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 },
  service: { combo: 'D + L', N: 600, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 840, Mx: 0, My: 0, Vx: 0, Vy: 0 }, { combo: 'W', N: U, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 200, subgrade: 80000 },
});
const mesh = { dia: 12, spacing: 0.15 };
const a: FootingAdopted = { B: 10, L: 1.2, h: 0.4, ex: 4, ey: 0, x: mesh, y: mesh, tops: { x: mesh }, columns: {} };
const group = (U: number): FootingGroup => ({ kind: 'strip', members: [column(1, 0, U), column(2, 4, U), column(3, 8, U)], axis: 'x', reason: 'overlap' });

describe('#2670 a strip on springs whose contact does not settle', () => {
  it.skip('known wrong result: #2670: a strip lifted off along its whole length is not settled; one pressed down is', () => {
    const base = { S: 8, b: 1, EI: 2e5, ks: 30000, ends: 1, preload: 10 };
    expect(winklerStrip({ ...base, loads: [{ s: 4, P: -500, M: 0 }] }).settled).toBe(false);
    expect(winklerStrip({ ...base, loads: [{ s: 4, P: 400, M: 0 }] }).settled).toBe(true);
  });

  it.skip('known wrong result: #2670: a group strip with a combination that lifts it off is not settled and its row fails on that line', () => {
    const s = analyseGroup(group(-400), ctx, a, code).strips[0]!;
    expect(s.winkler!.settled).toBe(false);
    for (const c of ['cirsoc201-2025', 'aci318-19'] as const) {
      const r = rulesFor(c).footingRow(groupDemand(group(-400)), ctx, a, fmt);
      expect(r.verifications.filter((v) => v.label === LABEL).map((v) => v.ok)).toEqual([false]);
      expect(r.status).toBe('fail');
    }
  });

  it.skip('known wrong result: #2670: the same strip pressed down in every combination is settled and has no such line (negative)', () => {
    expect(analyseGroup(group(1000), ctx, a, code).strips[0]!.winkler!.settled).toBe(true);
    const r = rulesFor('cirsoc201-2025').footingRow(groupDemand(group(1000)), ctx, a, fmt);
    expect(r.verifications.some((v) => v.label === LABEL)).toBe(false);
  });

  it.skip('known wrong result: #2670: the line reads in every offered locale', () => {
    for (const [l, dict] of Object.entries({ es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>)) expect(dict[LABEL], l).toMatch(/\S/);
  });
});
