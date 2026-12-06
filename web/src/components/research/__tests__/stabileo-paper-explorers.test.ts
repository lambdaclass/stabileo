import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { render } from 'svelte/server';
import type { Component } from 'svelte';
import { publicI18n, setLocale } from '../../../lib/i18n/store.svelte';
import { PAPER_LOCALES } from '../stabileo-papers/types';
import FirstYieldExplorer from '../stabileo-papers/FirstYieldExplorer.svelte';
import LegendreExplorer from '../stabileo-papers/LegendreExplorer.svelte';
import DavisSoilExplorer from '../stabileo-papers/DavisSoilExplorer.svelte';
import RockingPhaseExplorer from '../stabileo-papers/RockingPhaseExplorer.svelte';
import FrictionPendulumExplorer from '../stabileo-papers/FrictionPendulumExplorer.svelte';
import StonePierExplorer from '../stabileo-papers/StonePierExplorer.svelte';
import NoPreviewExplorer from '../stabileo-papers/NoPreviewExplorer.svelte';
import SeismicSeparationExplorer from '../stabileo-papers/SeismicSeparationExplorer.svelte';
import PoundingExplorer from '../stabileo-papers/PoundingExplorer.svelte';
import { linearFloor, rockingReadout, rockingStrings, singleImpact, witnessBound } from '../stabileo-papers/rocking-phase-explorer';
import { MU_STAR, frictionReadout, frictionStrings, minimumEnergy } from '../stabileo-papers/friction-pendulum-explorer';
import { MU_DROP, exactCollapse, levelOne, pierReadout, pierStrings } from '../stabileo-papers/stone-pier-explorer';
import { DELAY_POINTS, FRONTIER, PAIR_AT_QUARTER, THREE_PULSES, delayEffort, noPreviewStrings } from '../stabileo-papers/no-preview-explorer';
import { detuning, midpointTone, separationReadout, separationStrings, srssCrossing, worstSeparation } from '../stabileo-papers/seismic-separation-explorer';
import { POUNDING_RECORDS, POUNDING_STATS, poundingReadout, poundingStrings, poundingTrace } from '../stabileo-papers/pounding-explorer';
import { CHRISTCHURCH } from '../stabileo-papers/pounding-trace';
import { backbone, firstYield, firstYieldStrings, shiftedBranch } from '../stabileo-papers/first-yield-explorer';
import { LEGENDRE_HEIGHTS, LEGENDRE_RESULTS, LEVERAGE, legendreReadout, legendreStrings } from '../stabileo-papers/legendre-explorer';
import { ASSOCIATIVE_LOAD, DAVIS_CASES, DIP_DEG, FRICTION_DEG, TRUE_LOAD, UNSAFE_FROM_DEG, davisLoad, davisReadout, davisStrings } from '../stabileo-papers/davis-soil-explorer';

const original = publicI18n.locale;
afterEach(() => setLocale(original));

const dir = new URL('../stabileo-papers/', import.meta.url);
const html = (C: Component<never>, props: Record<string, unknown> = {}) =>
  render(C as Component<Record<string, unknown>>, { props }).body.replace(/<!--[\s\S]*?-->/g, '').replace(/ svelte-[a-z0-9]+/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

describe('paper 01: first yield sets the collapse clock', () => {
  it('draws the backbone, the shifted branch and the collapse point from the normalized restoring force', () => {
    const s = { theta: 0.2, alpha: 0, offset: 0.35 };
    expect(backbone(0.5, s)).toBeCloseTo(0.4, 12);
    expect(backbone(1, s)).toBeCloseTo(0.8, 12);
    expect(backbone(5, s)).toBeCloseTo(0, 12);
    expect(shiftedBranch(s.offset / 0.8, s)).toBeCloseTo(0, 12);
    const r = firstYield(s);
    expect(r).toMatchObject({ softening: true, exponent: 0.8 });
    expect(r.collapse).toBeCloseTo(5, 12);
    expect(r.forward).toBeCloseTo((1 - 0.35 / 4) ** 2, 12);
    expect(r.reverse).toBeCloseTo((1 + 0.35 / 4) ** 2, 12);
    expect(firstYield({ theta: 0.2, alpha: 0.2, offset: 0.35 })).toMatchObject({ softening: false, collapse: null, forward: null });
  });

  it('renders the live readouts for the default state and for a new state in every language', () => {
    for (const locale of PAPER_LOCALES) {
      setLocale(locale);
      const t = firstYieldStrings[locale];
      const body = html(FirstYieldExplorer);
      expect(body).toContain(t.clock);
      expect(body).toContain(locale === 'en' ? '5.00×' : '5,00×');
      expect(body).toContain(locale === 'en' ? '1 − θ = 0.80' : '1 − θ = 0,80');
      expect(body).toMatch(/<input id="fy-theta" type="range" min="0.05" max="0.45" step="0.01"[^>]*value="0.2"/);
      const hardened = html(FirstYieldExplorer, { theta: 0.3, alpha: 0.4 });
      expect(hardened).toContain(t.transition);
      expect(hardened).toContain(t.noCollapse);
      expect(hardened).not.toContain(t.clock);
    }
  });
});

describe('paper 04: Legendre shear envelopes', () => {
  it('reaches 1×, 4× and 8× at the roof, and every story histogram counts the 149 records', () => {
    expect(LEVERAGE.map((f) => f(1))).toEqual([1, 4, 8]);
    expect(LEVERAGE[1](1 / Math.sqrt(5))).toBeCloseTo(0, 12);
    for (const n of LEGENDRE_HEIGHTS) for (const r of Object.values(LEGENDRE_RESULTS[n])) expect(r.storyHist.reduce((a, b) => a + b, 0)).toBe(149);
    for (const n of LEGENDRE_HEIGHTS) for (const r of Object.values(LEGENDRE_RESULTS[n])) expect(r.storyHist).toHaveLength(n);
  });

  it('quotes the audited 8-story and height results', () => {
    expect(legendreReadout(8, 'elf')).toMatchObject({ top: 108, steel: 44.84 });
    expect(legendreReadout(8, 'elf').upperShare).toBeCloseTo(73.15, 2);
    expect(legendreReadout(8, 'iso')).toMatchObject({ top: 0, steel: -1.3, intensity: 24.4 });
    expect(legendreReadout(8, 'iso').upperShare).toBeCloseTo(3.36, 2);
    expect(legendreReadout(4, 'upper').top).toBe(12);
    for (const n of [8, 12, 20] as const) expect(legendreReadout(n, 'upper').top).toBe(0);
  });

  it('renders the selected design and height', () => {
    for (const locale of PAPER_LOCALES) {
      setLocale(locale);
      const t = legendreStrings[locale];
      const body = html(LegendreExplorer);
      expect(body).toContain('<dd>0/149</dd>');
      expect(body).toContain(locale === 'en' ? '<dd>3.4%</dd>' : '<dd>3,4%</dd>');
      expect(body).toContain(locale === 'en' ? '<dd>+24.4%</dd>' : '<dd>+24,4%</dd>');
      expect(body).toContain(locale === 'en' ? '<dd>−1.3%</dd>' : '<dd>−1,3%</dd>');
      expect(body).toMatch(new RegExp(`aria-pressed="true"[^>]*>${t.designs.iso.replace(/[()]/g, '\\$&')}</button>`));
      const elf = html(LegendreExplorer, { design: 'elf' });
      expect(elf).toContain('<dd>108/149</dd>');
      expect(elf).toContain(locale === 'en' ? '<dd>73.2%</dd>' : '<dd>73,2%</dd>');
      expect(html(LegendreExplorer, { design: 'upper', height: 4 })).toContain('<dd>12/149</dd>');
    }
  });
});

describe('paper 11: Davis’s reduction on the dipping-toe assembly', () => {
  it('matches the certified fractions and the audited gaps', () => {
    expect(FRICTION_DEG).toBeCloseTo(36.87, 2);
    expect(DIP_DEG).toBeCloseTo(22.62, 2);
    expect(davisLoad(0)).toBeCloseTo(617 / 342, 12);
    expect(davisLoad(DAVIS_CASES[1])).toBeCloseTo(5021 / 2226, 12);
    expect(davisLoad(DIP_DEG)).toBeCloseTo(1499 / 624, 12);
    expect(davisLoad(FRICTION_DEG)).toBeCloseTo(ASSOCIATIVE_LOAD, 12);
    expect(UNSAFE_FROM_DEG).toBeCloseTo(9.164, 3);
    expect(davisReadout(DAVIS_CASES[1]).davisGap).toBeCloseTo(9.14, 2);
    expect(davisReadout(DIP_DEG).davisGap).toBeCloseTo(16.24, 2);
    expect(davisReadout(0)).toMatchObject({ real: TRUE_LOAD, unsafe: false });
    expect(davisReadout(0).associativeGap).toBeCloseTo(24.29, 2);
    expect(davisReadout(30)).toMatchObject({ real: ASSOCIATIVE_LOAD, belowDip: false });
  });

  it('renders the unsafe and the safe side', () => {
    for (const locale of PAPER_LOCALES) {
      setLocale(locale);
      const t = davisStrings[locale];
      const body = html(DavisSoilExplorer);
      expect(body).toContain(t.unsafe);
      expect(body).toContain(locale === 'en' ? '+9.14%' : '+9,14%');
      expect(html(DavisSoilExplorer, { psi: DIP_DEG })).toContain(locale === 'en' ? '+16.24%' : '+16,24%');
      const safe = html(DavisSoilExplorer, { psi: 0 });
      expect(safe).toContain(t.safe);
      expect(safe).toContain(locale === 'en' ? '−12.71%' : '−12,71%');
    }
  });
});

const n = (locale: string, text: string) => (locale === 'en' ? text : text.replaceAll('.', ','));

describe('paper 06: rocking overturning', () => {
  it('is exactly 2 up to r = 1/2 and drops below 2 through a single impact above it', () => {
    expect(rockingReadout(0.3)).toMatchObject({ overturning: true, impact: 2, bracket: null });
    expect(witnessBound(0.5)).toBe(2);
    expect(witnessBound(0.9)).toBeCloseTo(2 - (15 / 98) * 0.64, 12);
    for (const [r, value] of [[0.6, 1.94116], [0.75, 1.76397], [0.9, 1.58652], [0.95, 1.53248]] as const) expect(singleImpact(r)).toBeCloseTo(value, 4);
    for (const [r, value] of [[0.6, 1.66089], [0.8, 0.85663], [0.95, 0.20472]] as const) expect(linearFloor(r)).toBeCloseTo(value, 4);
    for (const r of [0.6, 0.75, 0.95]) {
      const v = rockingReadout(r);
      expect(v.bracket!.r).toBe(r);
      expect(v.floor).toBeLessThanOrEqual(v.bracket!.low);
      expect(v.bracket!.high).toBeLessThanOrEqual(v.impact);
      expect(v.impact).toBeLessThan(v.witness);
    }
  });

  it('renders both regimes', () => {
    for (const locale of PAPER_LOCALES) {
      setLocale(locale);
      const t = rockingStrings[locale];
      const body = html(RockingPhaseExplorer);
      expect(body).toContain(t.breaks);
      expect(body).toContain(n(locale, '[1.86472; 1.90764]'));
      const flat = html(RockingPhaseExplorer, { r: 0.4 });
      expect(flat).toContain(t.monotone);
      expect(flat).toContain('<dd>2</dd>');
    }
  });
});

describe('paper 07: friction-pendulum isolator', () => {
  it('reproduces the paper’s exact minimum and the cascade of reversals', () => {
    for (const [mu, energy, k] of [[0.5, 2.4027552, 0], [0.35, 1.7462649, 1], [0.25, 1.2369246, 1], [0.18, 0.8982588, 2], [0.1, 0.5034455, 4], [0.05, 0.2531819, 9], [0.02, 0.1016243, 24]] as const) {
      expect(minimumEnergy(mu).energy, `${mu}`).toBeCloseTo(energy, 6);
      expect(minimumEnergy(mu).reversals, `${mu}`).toBe(k);
    }
    expect(frictionReadout(MU_STAR)).toMatchObject({ monotone: true, reversals: 0 });
    expect(frictionReadout(MU_STAR).energy).toBeCloseTo(1.874792, 5);
    expect(frictionReadout(0.02).energy / ((16 * 0.02) / Math.PI)).toBeGreaterThan(0.99);
    expect(frictionReadout(0.02).ratio).toBeGreaterThan(1.99);
  });

  it('renders the cascade and the monotone regime', () => {
    for (const locale of PAPER_LOCALES) {
      setLocale(locale);
      const t = frictionStrings[locale];
      const body = html(FrictionPendulumExplorer);
      expect(body).toContain(t.cascade);
      expect(body).toContain(n(locale, '<dd>1.0009</dd>'));
      expect(body).toContain('<dd>2</dd>');
      expect(html(FrictionPendulumExplorer, { mu: 0.5 })).toContain(t.monotone);
    }
  });
});

describe('paper 10: the two-block stone pier', () => {
  it('follows the exact branches and drops the Level-1 bound by 0.3685 at 1/√2', () => {
    expect(exactCollapse(0.6)).toBeCloseTo(29 / 11, 12);
    expect(exactCollapse(1)).toBe(6);
    expect(exactCollapse(1.2)).toBe(7);
    expect(levelOne(0.6)).toBe(exactCollapse(0.6));
    expect(levelOne(MU_DROP) - levelOne(MU_DROP + 1e-12)).toBeCloseTo(0.36853, 4);
    expect(levelOne(1)).toBeCloseTo(4.75, 12);
    const v = pierReadout(0.71);
    expect(v.split).toBe(true);
    expect(v.gap).toBeGreaterThan(0.3685);
    expect(pierReadout(0.6)).toMatchObject({ split: false, gap: 0, hanging: null });
  });

  it('renders the unloading joint only above 1/√2', () => {
    for (const locale of PAPER_LOCALES) {
      setLocale(locale);
      const t = pierStrings[locale];
      const body = html(StonePierExplorer);
      expect(body).toContain(t.broken);
      expect(body).toContain(t.split);
      const below = html(StonePierExplorer, { mu: 0.6 });
      expect(below).toContain(t.safe);
      expect(below).not.toContain(t.split);
      expect(below).toContain(n(locale, '<dd>2.6364</dd>'));
    }
  });
});

describe('paper 16: the price of no preview', () => {
  it('certifies +19.80% at D = 0.25 m and doubles the delay constant for the continuum', () => {
    expect(FRONTIER[0.25][0]).toBeCloseTo(1.595885, 6);
    expect(THREE_PULSES / PAIR_AT_QUARTER - 1).toBeGreaterThan(0.198);
    expect(delayEffort('continuum', 0.001) / delayEffort('pair', 0.001)).toBeCloseTo(2, 12);
    for (const p of DELAY_POINTS.slice(2)) expect(Math.abs(delayEffort('pair', p.delta) - (p.pair[0] + p.pair[1]) / 2) / delayEffort('pair', p.delta)).toBeLessThan(0.1);
    for (const s of Object.values(FRONTIER)) expect(s.at(-1)).toBe(1);
  });

  it('renders the three panels for the chosen state', () => {
    for (const locale of PAPER_LOCALES) {
      setLocale(locale);
      const t = noPreviewStrings[locale];
      const body = html(NoPreviewExplorer);
      expect(body).toContain(t.threeNote);
      expect(body).toContain(n(locale, '≥ 1.9119'));
      expect(body).toContain(n(locale, '[8.58; 8.65]'));
      expect(body).toContain(n(locale, '33.2 m/s²'));
      const later = html(NoPreviewExplorer, { stroke: 0.34, preview: 0.2, family: 'continuum', held: 5 });
      expect(later).not.toContain(t.threeNote);
      expect(later).toContain(n(locale, '<dd>1.2184</dd>'));
      expect(later).toContain(n(locale, '[1.53; 1.56]'));
      expect(later).toContain(n(locale, '66.3 m/s²'));
    }
  });
});

describe('paper 17: seismic separation', () => {
  it('crosses SRSS at δ = 1 for equal radii, at √2 × DDC, and never exceeds ABS', () => {
    expect(worstSeparation(1, 1)).toBeCloseTo(Math.SQRT2, 12);
    expect(srssCrossing(1)).toBe(1);
    expect(srssCrossing(0.5)).toBe(1.25);
    expect(worstSeparation(1.25, 0.5)).toBeCloseTo(Math.sqrt(1.25), 10);
    expect(worstSeparation(0.5, 0.5)).toBeCloseTo(0.5, 12);
    expect(worstSeparation(2, 0.5)).toBeCloseTo(1.319704, 6);
    for (const d of [0.25, 0.5, 2, 3]) {
      expect(worstSeparation(d, 1)).toBeCloseTo((2 * d) / Math.sqrt(1 + d * d), 12);
      expect(worstSeparation(d, 1)).toBeCloseTo(Math.SQRT2 * ((Math.SQRT2 * d) / Math.sqrt(1 + d * d)), 12);
      expect(midpointTone(d)).toBeLessThanOrEqual(worstSeparation(d, 1));
      for (const rho of [0.3, 0.7, 1]) expect(worstSeparation(d, rho)).toBeLessThanOrEqual(1 + rho + 1e-12);
    }
    expect(detuning(1.2, 0.05)).toBeCloseTo(1.818, 3);
  });

  it('renders below and above SRSS', () => {
    for (const locale of PAPER_LOCALES) {
      setLocale(locale);
      const t = separationStrings[locale];
      expect(html(SeismicSeparationExplorer)).toContain(t.below);
      expect(html(SeismicSeparationExplorer)).toContain(t.equal);
      const wide = html(SeismicSeparationExplorer, { periodRatio: 1.2 });
      expect(wide).toContain(t.above);
      expect(wide).toContain(n(locale, '<dd>1.82</dd>'));
      expect(separationReadout(1.2, 0.05, 1).exceeds).toBe(true);
      expect(html(SeismicSeparationExplorer, { rho: 0.5 })).not.toContain(t.equal);
    }
  });
});

describe('paper 19: inelastic pounding', () => {
  it('quotes the audited exceedances and moves the elastic twins in lockstep', () => {
    expect(Object.values(POUNDING_STATS).map((s) => s.exceed)).toEqual([83, 67, 91, 94]);
    expect(((83 / POUNDING_RECORDS) * 100).toFixed(1)).toBe('55.7');
    expect(((94 / POUNDING_RECORDS) * 100).toFixed(1)).toBe('63.1');
    expect(poundingReadout('scpt', 'twin')).toMatchObject({ exceed: 0, share: 0 });
    const twin = poundingTrace('epp', 'twin');
    expect(twin.first.every((u, i) => u === twin.second[i])).toBe(true);
    const epp = poundingTrace('epp', 'yielding');
    const peak = Math.max(...epp.first.map((u, i) => Math.abs(u - epp.second[i])));
    expect(peak / epp.srss).toBeCloseTo(CHRISTCHURCH.peakEpp, 1);
    expect(CHRISTCHURCH.elastic).toHaveLength(450);
  });

  it('renders the selected building and model', () => {
    for (const locale of PAPER_LOCALES) {
      setLocale(locale);
      const t = poundingStrings[locale];
      const body = html(PoundingExplorer);
      expect(body).toContain(t.breaks);
      expect(body).toContain(`83/149 · ${n(locale, '55.7')}%`);
      expect(body).toMatch(/0 \/ 2[,.]?384 \+ 1[,.]?043/);
      const twin = html(PoundingExplorer, { which: 'twin' });
      expect(twin).toContain(t.lockstep);
      expect(twin).toContain(`0/149 · ${n(locale, '0.0')}%`);
      expect(html(PoundingExplorer, { model: 'scpt' })).toContain(`94/149 · ${n(locale, '63.1')}%`);
    }
  });
});

it('keeps every explorer out of the shared page and the content index, so each stays in its own lazy chunk', () => {
  const files = readdirSync(dir);
  const explorers = files.filter((f) => /Explorer\.svelte$/.test(f));
  expect(explorers).toHaveLength(14);
  for (const shared of ['StabileoPaperPage.svelte', 'papers.ts']) {
    const source = readFileSync(new URL(shared, dir), 'utf8');
    expect(source).not.toMatch(/Explorer|explorer-kit|-explorer'/);
  }
  for (const explorer of explorers) {
    const importers = files.filter((f) => f !== explorer && readFileSync(new URL(f, dir), 'utf8').includes(`'./${explorer}'`));
    expect(importers, explorer).toHaveLength(1);
  }
});
