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
const footingRow = rulesFor('cirsoc201-2025').footingRow;
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const demand: FootingDemand = {
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: { combo: 'D + L', N: 2000, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: '1.2D+1.6L', N: 2800, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 }, piles: spec,
};

describe('#2670 an un-strapped pile cap does not pass a cap-to-cap tie it never designs', () => {
  it('the tie line fails as not verified, with the tie force and no capacity', () => {
    const r = footingRow(demand, ctx, undefined, fmt)!;
    expect(r.cap!.tie).not.toBeNull();
    const lines = r.verifications.filter((v) => v.label.includes('capTie') && !v.label.includes('capTieOnPiles'));
    expect(lines.map((v) => [v.label, v.ok, v.capacity])).toEqual([['rcSheets.u.capTie', false, '—']]);
    expect(lines[0]!.demand).toMatch(/^T = /);
    expect(r.status).not.toBe('ok');
  });

  it('a cap strapped to its partner carries no cap-to-cap tie line and still holds its strap lines', () => {
    const strapped: FootingDemand = { ...demand, edge: { anchor: [1, 0], source: 'lines', balance: 'strap', partners: [{ axis: 'x', key: 'footing:n2', nodeId: 2, name: 'C2', L: 5, column: { b: 0.5, h: 0.5 }, permanent: 5000 }] } };
    const r = footingRow(strapped, ctx, undefined, fmt)!;
    expect(r.cap!.tie).toBeNull();
    expect(r.verifications.filter((v) => v.label.includes('capTie'))).toEqual([]);
  });

  it('every offered locale says the cap-to-cap tie is not verified', () => {
    for (const [l, dict] of Object.entries(dicts)) expect(dict['rcSheets.u.capTie'], l).toBeTruthy();
    for (const [l, dict] of Object.entries(dicts)) expect(dict['rcSheets.v.capTie'], l).toBeUndefined();
  });
});
