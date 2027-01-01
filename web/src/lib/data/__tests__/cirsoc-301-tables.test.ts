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
const tubes = (family: string, list: string) =>
  list.split(' ').flatMap((g) => { const [size, walls] = g.split(':'); return walls.split(',').map((t) => `${family} ${size}x${t}`); });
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
  CHS: tubes('CHS', [
    '12.7:0.7,0.9,1.25,1.6 15.88:0.7,0.9,1.25,1.6 19.05:0.7,0.9,1.25,1.6,2 22.22:0.7,0.9,1.25,1.6,2',
    '25.4:0.7,0.9,1.25,1.6,2,2.5 31.75:0.9,1.25,1.6,2,2.5,3.2 38.1:0.9,1.25,1.6,2,2.5,3.2',
    '44.45:0.9,1.25,1.6,2,2.5,3.2 50.8:0.9,1.25,1.6,2,2.5,3.2 57.15:0.9,1.25,1.6,2,2.5,3.2 63.5:1.25,1.6,2,2.5,3.2,4',
    '76.2:1.6,2,2.5,3.2,4,4.76 88.9:2.5,3.2,4,4.76,5.5,6.35 101.6:2,2.5,3.2,4,4.76,6.35 127:2.5,3.2,4,4.75,6.35',
    '168.3:3.2,4,4.75,6.35,7.1 219.1:4,4.76,6.35,7.95,9.53,11.1,12.7 273:6.35,7.95,9.53,11.1,12.7',
    '323.8:6.35,7.95,9.53,11.1,12.7 355.6:6.35,7.95,9.53,11.1,12.7 406.4:6.35,7.95,9.53,11.1,12.7',
    '457.2:6.35,7.95,9.53,11.1,12.7 508:6.35,9.53,12.7,15.87 558.8:6.35,9.53,12.7 609.6:6.35,9.53,12.7,15.87',
    '762:7.92,9.53,12.7,15.87 914.4:7.92,9.53,12.7,15.87,19.05 1066.8:9.53,11.1,12.7,15.87,19.05',
    '1219.2:9.53,11.1,12.7,15.87,19.05 1320.8:9.53,11.1,12.7,15.87,19.05 1422.4:9.53,11.1,12.7,15.87,19.05',
    '1524:9.53,11.1,12.7,15.87,19.05 1828.8:12.7,15.87,19.05',
  ].join(' ')),
  SHS: tubes('SHS', [
    '15x15:0.7,0.9,1.25 20x20:0.9,1.25,1.6 25x25:0.9,1.25,1.6,2 30x30:0.9,1.25,1.6,2 40x40:1.25,1.6,2,2.5',
    '50x50:1.6,2,2.5,3.2 60x60:1.6,2,2.5,3.2,4 80x80:2,2.5,3.2,4,4.76 90x90:2.5,3.2,4,4.76,6.35',
    '100x100:3.2,4,4.76,6.35 110x110:3.2,4,4.76,6.35 120x120:4,5,6,8,10,12 140x140:4,5,6,8,10,12',
    '150x150:4,5,6,8,10,12 180x180:5,6,8,10,12 200x200:5,6,8,10,12 250x250:6,8,10,12 300x300:6,8,10,12',
    '350x350:6,8,10,12 400x400:8,10,12,14',
  ].join(' ')),
  RHS: tubes('RHS', [
    '20x10:0.7,0.9 25x15:0.9,1.25 30x20:0.9,1.25,1.6 40x20:0.9,1.25,1.6 40x30:1.25,1.6,2 50x30:1.25,1.6,2,2.5',
    '50x40:1.6,2,2.5 60x30:1.6,2,2.5 60x40:1.6,2,2.5,3.2 70x30:1.6,2,2.5 70x50:2.5,3.2,4 80x40:1.6,2,2.5,3.2,4',
    '80x60:2.5,3.2,4 100x40:2,2.5,3.2,4 100x60:3.2,4,4.75 100x80:4,4.75,6.35 120x40:2,2.5,3.2,4',
    '120x60:3.2,4,4.75,6.35 120x80:4,4.75,6.35 140x40:3.2,4,4.75,6.35 140x80:4,4.75,6.35 140x100:3.2,4,4.75,6.35',
    '150x50:3.2,4,4.75,6.35 150x70:3.2,4,4.75,6.35 180x100:3.2,4,4.75,6.35 200x100:4,5,6,8,10 250x100:5,6,8,10,12',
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

  it('carries the tabulated area, mass, inertias and torsion modulus of the tubes', () => {
    const rows: [string, number, number, number, number, number][] = [
      ['CHS 31.75x1.6', 1.52, 1.19, 1.73, 1.73, 3.45], ['CHS 219.1x6.35', 42.48, 33.35, 2410.18, 2410.18, 4820.36],
      ['CHS 1524x9.53', 453.42, 355.94, 1300016, 1300016, 2600031],
      ['RHS 50x30x1.25', 1.897, 1.489, 6.439, 2.928, 6.309], ['RHS 180x100x4.75', 25.116, 19.716, 1075.15, 432.52, 973.49],
    ];
    for (const [name, a, weight, iy, iz, j] of rows) expect(profileByName(name), name).toMatchObject({ a, weight, iy, iz, j });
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
