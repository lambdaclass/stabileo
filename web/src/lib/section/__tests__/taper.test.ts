import { beforeAll, describe, expect, it } from 'vitest';
import type { Section } from '../../store/model.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { steelProfileSectionFields } from './taper-fixtures';
import { asTemplate, platesOf, sectionAlong, sectionBetween, varyingPair } from '../taper';
import { builtShape } from '../built-shape';
import { ALL_PROFILES } from '../../data/steel-profiles';
import { FAMILY_CLASSIFICATION } from '../../data/section-catalog';
import { variableSectionPlan } from '../variable';
import { resolveSectionState } from '../state';

beforeAll(async () => { await initSolver(); });

const I = (h: number, b = 0.2, tw = 0.008, tf = 0.012) => builtShape('I-custom', { h, b, tw, tf })!;
const resolved = (s: Omit<Section, 'id'>, id: number) => { const out = { ...s, id } as Section; out.canonical = resolveSectionState(out); return out; };

describe('a section that varies along a line of members', () => {
  it('every rolled I, channel and tube of the catalogue has the template of its plates, close to it in area', () => {
    const off: string[] = [];
    for (const p of ALL_PROFILES) {
      const series = FAMILY_CLASSIFICATION[p.family]?.series, own = platesOf(p.name);
      // A cold-formed channel is a bent sheet of one thickness, with no flange and web plates.
      if (!own) { if (series === 'i-beam' || series === 'hollow' || (series === 'channel' && p.tf)) off.push(`${p.name} has none`); continue; }
      const s = own && builtShape(own.shapeType, own.params);
      const ratio = s ? s.a / (p.a * 1e-4) : 0;
      if (ratio < 0.8 || ratio > (series === 'hollow' ? 1.14 : 1.08)) off.push(`${p.name} ${ratio.toFixed(3)}`);
    }
    expect(off).toEqual([]);
  });

  it('a rolled I or H varies as the welded one of its own plates', () => {
    expect(platesOf('IPE 300')).toEqual({ shapeType: 'I-custom', params: { h: 0.3, b: 0.15, tw: 0.0071, tf: 0.0107 } });
    expect(platesOf('heb 200')).toMatchObject({ shapeType: 'I-custom', params: { h: 0.2, b: 0.2 } });
    expect(platesOf('UPN 200')).toMatchObject({ shapeType: 'U-custom', params: { h: 0.2, b: 0.075 } });
    for (const no of ['L 80x80x8', 'no such']) expect(platesOf(no), no).toBeNull();
    expect(asTemplate(steelProfileSectionFields('IPE 300'))).toEqual(platesOf('IPE 300'));
    expect(asTemplate({ name: 'A 100 cm²', a: 0.01, iz: 1e-5 } as never)).toBeNull();
  });

  it('two profiles of different families vary as plates; an I does not vary into a tube', () => {
    const [a, b] = varyingPair(steelProfileSectionFields('HEB 300'), steelProfileSectionFields('IPE 600'))!;
    expect(a.built!.params.h).toBe(0.3);
    expect(b.built!.params.h).toBe(0.6);
    expect(varyingPair(I(0.3), builtShape('hollow-rect', { b: 0.2, h: 0.4, t: 0.01 })!)).toBeNull();
    expect(varyingPair(I(0.3), { ...I(0.6), rotation: 90 })).toBeNull();
  });

  it('between two sections every plate runs straight from one to the other, and its area and inertia are its own', () => {
    const mid = sectionBetween(I(0.3, 0.15), I(0.7, 0.25), 0.25)!;
    expect(mid.built!.params).toMatchObject({ h: 0.4, b: 0.175 });
    expect(mid.a).toBeCloseTo(2 * 0.175 * 0.012 + (0.4 - 0.024) * 0.008, 9);
    const exact = I(0.4, 0.175);
    expect(mid.iy).toBeCloseTo(exact.iy!, 12);
    expect(sectionBetween(I(0.3), I(0.7), 0)).toEqual(I(0.3));
    expect(sectionBetween(I(0.3), I(0.7), 1)).toEqual(I(0.7));
    expect(sectionBetween(I(0.3), I(0.7), 0.3333, 0.001)!.built!.params.h).toBe(0.433);
  });

  it('is the section the solve reads at that point', () => {
    const plan = variableSectionPlan(resolved(I(0.3), 1), resolved(I(0.7), 2));
    if (!plan.ok) throw new Error(plan.problem);
    for (const t of [0.1, 0.37, 0.5, 0.93]) {
      const own = resolved(sectionBetween(I(0.3), I(0.7), t)!, 3), read = plan.at(t);
      expect(own.a / read.a).toBeCloseTo(1, 6);
      expect(own.iy! / read.iy!).toBeCloseTo(1, 6);
      expect(own.iz / read.iz).toBeCloseTo(1, 6);
    }
  });

  it('along several stations it goes through each of them', () => {
    const s = [{ at: 0, section: I(0.8) }, { at: 0.3, section: I(0.4) }, { at: 1, section: I(0.4) }];
    const h = (at: number) => sectionAlong(s, at)!.built!.params.h;
    expect([0, 0.15, 0.3, 0.6, 1].map(h)).toEqual([0.8, 0.6, 0.4, 0.4, 0.4]);
  });

  it('dimensions that make no section make none', () => {
    expect(builtShape('I-custom', { h: 0.02, b: 0.1, tw: 0.01, tf: 0.05 })).toBeNull();
  });
});
