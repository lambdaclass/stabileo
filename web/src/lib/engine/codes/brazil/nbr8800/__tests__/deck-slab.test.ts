import { describe, expect, it } from 'vitest';
import type { DeckProfile } from '../../../../design/slabs/precast-floors';
import { concreteModulus } from '../../../../../data/non-metal-grades';
import { bondStrength, crackedInertia, deckSlabMoment, nbrDeckSlabRows, ribShear } from '../deck-slab';

const deck: DeckProfile = { name: 'MF-75', hr: 0.075, t: 0.0008, as: 0.0011, ycg: 0.0375, fy: 280, ribWidth: 0.137, ribSpacing: 0.274, weight: 0.09, phiMnDeck: 6 };
const full: DeckProfile = { ...deck, i: 1.1e-6, bond: { m: 150, k: 0.04 }, mesh: 0.75e-4 };
const run = (d: DeckProfile, span = 2.5, live = 3) => nbrDeckSlabRows(d, 0.13, 20, span, { superDead: 1, live });
const pick = (rows: ReturnType<typeof run>, key: string) => rows.find((r) => r.titleKey === `check.deck.${key}`)!;
const conc = (0.055 + 0.0375) * 25;

describe('NBR 8800:2024 Annex N', () => {
  it('the composite moment, with the axis in the concrete', () => {
    const N = 11 * 28 / 1.1, a = N / (0.85 * 2 / 1.4 * 100), dF = 13 - 3.75, m = deckSlabMoment(deck, 0.13, 20)!;
    expect(m.a * 100).toBeCloseTo(a, 9);
    expect(m.Mrd).toBeCloseTo(N * (dF - a / 2) / 100, 6);
    expect(deckSlabMoment({ ...deck, as: 0.004, fy: 350 }, 0.13, 20)).toBeNull();
  });

  it('the pour: concrete as a variable action, the worse of the uniform and the line load', () => {
    const at = (L: number) => (1.25 * 0.09 + 1.3 * conc) * L ** 2 / 8 + 1.3 * Math.max(L ** 2 / 8, 2.2 * L / 4);
    expect(pick(run(full, 2.5), 'construction').demand).toBeCloseTo(at(2.5), 3);
    expect(2.5 ** 2 / 8).toBeLessThan(2.2 * 2.5 / 4);
  });

  it('a deck that sags past LF/250 carries the concrete that ponds in it', () => {
    const soft = { ...full, i: 0.5e-6 }, L = 3, d0 = 5 * (conc + 0.09) * L ** 4 / (384 * 2e8 * 0.5e-6), extra = 25 * 0.7 * d0;
    expect(d0).toBeGreaterThan(L / 250);
    expect(pick(run(soft, L), 'formDeflection').demand).toBeCloseTo(1e3 * 5 * (conc + extra + 0.09) * L ** 4 / (384 * 2e8 * 0.5e-6), 3);
    expect(pick(run(full, 1.5), 'formDeflection')).toMatchObject({ demand: expect.closeTo(1e3 * 5 * (conc + 0.09) * 1.5 ** 4 / (384 * 2e8 * 1.1e-6), 3), capacity: expect.closeTo(1500 / 180, 3) });
    expect(pick(run(full, 4), 'formDeflection').capacity).toBe(20);
  });

  it('the bond by m and k and the shear of the ribs', () => {
    expect(bondStrength(deck, { m: 150, k: 0.04 }, 0.0925, 2.5)).toBeCloseTo(1000 * 92.5 / 1.25 * (150 * 1100 / (1000 * 625) + 0.04) / 1e3, 6);
    const av = 137 * 92.5, tau = 0.25 * 0.21 * 20 ** (2 / 3) / 1.4;
    expect(ribShear(deck, 0.0925, 20)).toBeCloseTo(1000 * tau * 1.2 * av / 274 / 1e3, 6);
    const w = 1.35 * (conc + 0.09 + 1) + 1.5 * 3;
    expect(pick(run(full), 'bond').demand).toBeCloseTo(w * 2.5 / 2, 3);
  });

  it('the cracked inertia balances the first moments of the section', () => {
    const n = 2e5 / concreteModulus('BR', 20), dF = 0.0925, x = (-n * 0.0011 + Math.sqrt((n * 0.0011) ** 2 + 2 * n * 0.0011 * dF));
    expect(x * x / 2).toBeCloseTo(n * 0.0011 * (dF - x), 12);
    expect(crackedInertia(deck, dF, n)).toBeCloseTo(x ** 3 / (3 * n) + 0.0011 * (dF - x) ** 2, 12);
    expect(crackedInertia(deck, dF, 3 * n)).toBeLessThan(crackedInertia(deck, dF, n));
  });

  it('what the maker did not give stays open, and thin concrete fails', () => {
    const rows = run(deck);
    for (const key of ['formDeflection', 'bond', 'mesh']) expect(pick(rows, key)).toMatchObject({ status: 'notVerified', ratio: null });
    expect(run(full).filter((r) => r.ratio === null)).toEqual([]);
    expect(pick(nbrDeckSlabRows(full, 0.12, 20, 2.5, { superDead: 1, live: 3 }), 'cover').status).toBe('fail');
  });
});
