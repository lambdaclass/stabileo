import { describe, it, expect } from 'vitest';
import { searchPresets } from '../../data/material-presets';
import {
  inMaterialScope, materialCodes, materialRegions, metalScope, presetsByCategory, scopeCategory,
} from '../material-scope';

const all = searchPresets('', undefined, { pro: true });

describe('narrowing the materials by code or by country', () => {
  it('names each design code with the one material it governs', () => {
    const codes = materialCodes(true);
    expect(codes.find((c) => c.id === 'cirsoc-301:hot-rolled')?.category).toBe('acero');
    expect(codes.some((c) => c.category === 'hormigon')).toBe(true);
    expect(codes.some((c) => c.category === 'madera')).toBe(true);
    expect(new Set(codes.map((c) => c.id)).size).toBe(codes.length);
  });

  it('keeps Basic to its own regions and PRO to every one', () => {
    const basic = materialCodes(false);
    expect(basic.some((c) => c.id === 'cirsoc-301:hot-rolled')).toBe(true);
    expect(basic.some((c) => c.id.startsWith('aij-steel'))).toBe(false);
    expect(materialCodes(true).some((c) => c.id.startsWith('aij-steel'))).toBe(true);
  });

  it('a code reaches only the material it governs, in its own designations', () => {
    const cirsoc = all.filter((p) => inMaterialScope(p, 'code:cirsoc-301:hot-rolled'));
    expect(cirsoc.length).toBeGreaterThan(0);
    expect(cirsoc.every((p) => p.category === 'acero')).toBe(true);
    expect(cirsoc.some((p) => p.name === 'F-24')).toBe(true);
    const concrete = all.filter((p) => inMaterialScope(p, 'code:concrete:CIRSOC 201'));
    expect(concrete.length).toBeGreaterThan(0);
    expect(concrete.every((p) => p.category === 'hormigon' && p.standard === 'CIRSOC 201')).toBe(true);
  });

  it('a country reaches every material published there', () => {
    const jp = all.filter((p) => inMaterialScope(p, 'region:JP'));
    expect(jp.map((p) => p.name)).toContain('SS400');
    expect(jp.every((p) => p.region === 'JP')).toBe(true);
    expect(materialRegions(all)).toEqual(expect.arrayContaining(['AR', 'EU', 'US', 'JP', 'CN']));
  });

  it('pins the material control to the code and hands the grade database its query', () => {
    expect(scopeCategory('code:concrete:CIRSOC 201', true)).toBe('hormigon');
    expect(scopeCategory('region:AR', true)).toBeNull();
    expect(metalScope('code:as-4100:hot-rolled')).toEqual({ family: 'hot-rolled', designCodeId: 'as-4100' });
    expect(metalScope('region:AR')).toBeNull();
  });

  it('groups by kind of material in the catalogue order', () => {
    const groups = presetsByCategory(all);
    expect(groups.map((g) => g.category)).toEqual(['acero', 'conformado', 'inox', 'aluminio', 'hormigon', 'madera']);
  });
});
