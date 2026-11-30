import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { FootingContext, FootingDemand, PileSpec } from '../footing-types';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const dicts = { es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>;
const fmt = makeFmt('.');
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const demand = (combos: FootingDemand['combos']): FootingDemand => ({
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: 2000, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos, soil: { name: 'S', allowable: 150 }, piles: spec,
});
const usual = { combo: '1.2D+1.6L', N: 2800, Mx: 0, My: 0, Vx: 0, Vy: 0 };
const adopted = rulesFor('cirsoc201-2025').footingRow(demand([usual]), ctx, undefined, fmt)!.adopted;
const uplift = (r: { verifications: Array<{ label: string; ok: boolean; demand?: string }> }) => r.verifications.filter((v) => v.label === 'rcSheets.u.capPileUplift').map((v) => [v.ok, v.demand]);

const pileBars = (r: { verifications: Array<{ label: string; ok: boolean; demand?: string }> }) => r.verifications.filter((v) => v.label === 'rcSheets.u.pileBarAnchor').map((v) => [v.ok, v.demand]);

describe.each(['cirsoc201-2025', 'aci318-19'] as const)('#2670 a %s pile cap with a pile pulled up', (code) => {
  it('names the pulled piles whose upward punching is not verified', () => {
    const r = rulesFor(code).footingRow(demand([usual, { combo: 'pull', N: 500, Mx: 0, My: 3000, Vx: 0, Vy: 0 }]), ctx, adopted, fmt)!;
    const pulled = r.cap!.piles.map((p, i) => [p, i] as const).filter(([p]) => p.x < 0).map(([, i]) => `P${i + 1}`);
    expect(r.cap!.tension.factored).toBeGreaterThan(0);
    expect(pulled.length).toBeGreaterThan(0);
    expect(uplift(r)).toEqual([[false, pulled.join(', ')]]);
  });

  it('a pile pull carried by its bars names their anchorage into the cap as not verified', () => {
    const r = rulesFor(code).footingRow(demand([usual, { combo: 'pull', N: 500, Mx: 0, My: 3000, Vx: 0, Vy: 0 }]), ctx, adopted, fmt)!;
    expect(r.verifications.some((v) => v.label === 'rcSheets.v.pileTension')).toBe(true);
    expect(pileBars(r)).toEqual([[false, `Tu = ${fmt(r.cap!.tension.factored, 1)} kN`]]);
    expect(r.status).toBe('fail');
  });

  it('a cap with every pile pressed carries no such line', () => {
    const r = rulesFor(code).footingRow(demand([usual]), ctx, adopted, fmt)!;
    expect(r.cap!.tension.factored).toBe(0);
    expect(uplift(r)).toEqual([]);
    expect(pileBars(r)).toEqual([]);
  });
});

it('every offered locale says a pulled pile\'s punching is not verified', () => {
  for (const [l, dict] of Object.entries(dicts)) expect(dict['rcSheets.u.capPileUplift'], l).toBeTruthy();
  for (const [l, dict] of Object.entries(dicts)) expect(dict['rcSheets.u.pileBarAnchor'], l).toBeTruthy();
});
