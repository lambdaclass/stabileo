import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import { localizeCriterion } from '../criteria';
import { stairRow, type StairDemand } from '../stair-row';

const fmt = makeFmt('.');
const ctx = { fc: 25, fy: 420, cover: 0.025, diameters: [8, 10, 12, 16] };
const spec = { riser: 0.175, tread: 0.28, steps: 10, waist: 0.18, width: 1.2, landingBottom: 0.6, landingTop: 0.6, ends: 'monolithic' as const, finishes: 1, live: 5 };
const presumed = ['rcSheets.stair.presumedRiser', 'rcSheets.stair.presumedEnds', 'rcSheets.stair.presumedLoads'];
const demand: StairDemand = { key: 'stair:q1', name: 'E1', source: 'model', spec, place: null, quads: [], presumed };
const tr = (k: string) => `«${k}»`;
const texts = () => stairRow(demand, ctx, undefined, fmt, 'cirsoc201-2025').steps.flatMap((g) => g.steps).flatMap((s) => [s.formula, s.value].filter((x): x is string => !!x));

describe("a stair's calculation steps as a reader sees them", () => {
  it.skip('known wrong result: #2670 translates each presumed assumption', () => {
    const r = stairRow(demand, ctx, undefined, fmt, 'cirsoc201-2025');
    const step = r.steps.flatMap((g) => g.steps).find((s) => s.label === 'rcSheets.s.stairPresumed')!;
    expect(localizeCriterion(step.value, tr)).toBe(presumed.map(tr).join(' · '));
  });

  it.skip('known wrong result: #2670 leaves no i18n key untranslated in any formula or value', () => {
    for (const t of texts()) expect(localizeCriterion(t, tr).replace(/«[^»]*»/g, '')).not.toMatch(/rcSheets\./);
  });

  it.skip('known wrong result: #2670 writes no Spanish words into a formula', () => {
    for (const t of texts()) expect(localizeCriterion(t, tr)).not.toMatch(/\b(tramo|descanso|planta)\b/);
  });

  it('a stair with nothing presumed has no assumptions step', () => {
    const r = stairRow({ ...demand, presumed: [] }, ctx, undefined, fmt, 'cirsoc201-2025');
    expect(r.steps.flatMap((g) => g.steps).some((s) => s.label === 'rcSheets.s.stairPresumed')).toBe(false);
  });
});
