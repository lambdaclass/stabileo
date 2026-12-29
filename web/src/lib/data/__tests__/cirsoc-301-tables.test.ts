/**
 * The Argentine catalogue against the CIRSOC 301-EL / 302-EL profile tables (INTI-CIRSOC, Troglia
 * and Godoy): every series under its IRAM-IAS designation, sizes and values transcribed from the
 * printed pages, not from the catalogue.
 */
import { describe, it, expect } from 'vitest';
import { profileByName, profileNamed, type ProfileFamily } from '../steel-profiles';
import { steelProfileSource } from '../../profiles/catalogue';
import { scopeQuery } from '../../profiles/catalogue-scope';
import { restoreSectionState } from '../../section/migration';
import type { Section } from '../../store/model.svelte';

const argentine = (family: ProfileFamily) =>
  steelProfileSource.list({ families: [family], ...scopeQuery('region:AR') }).map((e) => e.name);

const sizes = (prefix: string, list: string) => list.split(' ').map((s) => `${prefix} ${s}`);
const WIDE = '100 120 140 160 180 200 220 240 260 280 300 320 340 360 400 450 500 550 600 650 700 800 900 1000';

const TABLES: Record<string, string[]> = {
  IPN: sizes('IPN', '80 100 120 140 160 180 200 220 240 260 280 300 320 340 360 380 400 425 450 475 500 550 600'),
  IPB: sizes('IPB', WIDE),
  IPBL: sizes('IPBl', WIDE),
  IPBV: sizes('IPBv', WIDE.replace('300 320', '300 320/305 320')),
  IPE: sizes('IPE', '80 100 120 140 160 180 200 220 240 270 300 330 360 400 450 500 550 600'),
  UPN: sizes('UPN', '30x15 40x20 40 50x25 50 60 65 80 100 120 140 160 180 200 220 240 260 280 300 320 350 380 400'),
  T: sizes('T', '19x19x3.2 22x22x3.2 25x25x3.2 25x25x4.8 29x29x3.2 32x32x3.2 32x32x4.8 38x38x3.2 38x38x4.8 38x38x6.4 45x45x4.8 51x51x4.8 51x51x6.4'),
  L: sizes('L', [
    '16x16x3.2 19x19x3.2 22x22x3.2 25x25x3.2 25x25x4.8 25x25x6.4 32x32x3.2 32x32x4.8 32x32x6.4',
    '38x38x3.2 38x38x4.8 38x38x6.4 45x45x3.2 45x45x4.8 45x45x6.4 51x51x3.2 51x51x4.8 51x51x6.4 51x51x7.9 51x51x9.5',
    '57x57x3.2 57x57x4.8 57x57x6.4 64x64x4.8 64x64x6.4 64x64x7.9 64x64x9.5 76x76x6.4 76x76x7.9 76x76x9.5 76x76x12.7',
    '89x89x6.4 89x89x7.9 89x89x9.5 89x89x12.7 102x102x6.4 102x102x7.9 102x102x9.5 102x102x11.1 102x102x12.7',
    '127x127x9.5 127x127x11.1 127x127x12.7 152x152x9.5 152x152x11.1 152x152x12.7',
  ].join(' ')),
};

describe('the CIRSOC 301 profile tables, as the Argentine catalogue lists them', () => {
  it('lists every size of every table under its IRAM-IAS designation, and nothing the tables do not carry', () => {
    for (const [family, table] of Object.entries(TABLES)) {
      expect(new Set(argentine(family as ProfileFamily)), family).toEqual(new Set(table));
    }
  });

  it('leaves out the two rows whose outline cannot reproduce their own published properties', () => {
    expect(profileByName('UPN 30')).toBeNull();
    expect(profileByName('L 29x29x3.2')).toBeNull();
  });

  it('carries the tabulated area, mass and major-axis inertia of the series IRAM takes from DIN', () => {
    const rows: [string, number, number, number][] = [
      ['IPN 425', 132, 104, 36970], ['IPN 475', 163, 128, 56480],
      ['IPB 300', 149, 117, 25170], ['IPBl 200', 53.8, 42.3, 3690], ['IPBv 200', 131, 103, 10640],
      ['IPBv 320/305', 225, 177, 40950], ['IPE 300', 53.8, 42.2, 8360],
      ['UPN 30x15', 2.21, 1.74, 2.53], ['UPN 50x25', 4.92, 3.86, 16.8], ['UPN 60', 6.46, 5.07, 31.6],
    ];
    for (const [name, a, mass, ix] of rows) {
      const p = profileByName(name)!;
      expect(p.a / a, name).toBeCloseTo(1, 2);
      expect(p.weight / mass, name).toBeCloseTo(1, 2);
      expect(p.iy / ix, name).toBeCloseTo(1, 2);
    }
  });

  it('draws angles and tees with the radii the tables publish per size', () => {
    const angles: [string, number, number, number][] = [
      ['L 38x38x3.2', 2.37, 6, 3], ['L 76x76x9.5', 13.64, 10, 5], ['L 102x102x9.5', 18.63, 12, 6], ['L 152x152x11.1', 32.79, 16, 8],
    ];
    for (const [name, a, r, r1] of angles) expect(profileByName(name), name).toMatchObject({ a, r, r2: r1 });
    expect(profileByName('T 19x19x3.2')).toMatchObject({ a: 1.14, tw: 3.2, tf: 3.2, r: 3.2, r2: 1.5 });
    expect(profileByName('T 51x51x6.4')).toMatchObject({ a: 6.2, r: 6.4, r2: 3 });
  });

  it('finds an angle by the name it was catalogued under before, and renames it when a saved model opens', () => {
    expect(profileByName('L 101.6x101.6x9.5')?.name).toBe('L 102x102x9.5');
    expect(profileNamed('L 63.5x63.5x4.8')?.name).toBe('L 64x64x4.8');
    expect(profileByName('IPBI 200')?.name).toBe('IPBl 200');
    const saved = { id: 1, name: 'L 101.6x101.6x9.5', a: 18.63e-4, iy: 1.78e-6, iz: 1.78e-6, h: 0.1016, b: 0.1016 } as Section;
    expect(restoreSectionState(saved).section.name).toBe('L 102x102x9.5');
    expect(restoreSectionState({ ...saved, name: 'Viga propia' }).section.name).toBe('Viga propia');
  });
});
