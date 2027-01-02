import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { criteriaOf } from '../criteria';
import type { CapPiles, FootingAdopted, FootingContext, FootingDemand, FootingRow } from '../footing-types';

const footingRow = rulesFor('cirsoc201-2025').footingRow, fmt = makeFmt('.');
const ctx: FootingContext = { fc: 30, fy: 420, cover: 0.055, sizing: 'full', diameters: [12, 16, 20, 25], columnBars: { count: 8, dia: 16, tension: false } };
const counted = { ...ctx, criteria: criteriaOf({ footingPileTensionShare: 70 }) };
const ground = [{ name: 'clay', thickness: 30, shaftFrictionKPa: 60, tipResistanceKPa: 2000 }];

const gravity = { combo: 'D + L', N: 3000, Mx: 0, My: 0, Vx: 0, Vy: 0 }, factored = { combo: '1.2D+1.6L', N: 4200, Mx: 0, My: 0, Vx: 0, Vy: 0 };
const inField: FootingDemand = {
  key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.5, h: 0.5 },
  service: gravity, lateralLeftOut: 0,
  combos: [factored],
  soil: { name: 'S', allowable: 150 }, piles: { diameter: 0.5, length: 12, capacity: 1300, source: 'presumed', efficiency: 0.7 },
};
const atLine: FootingDemand = {
  ...inField, service: { ...gravity, N: 1500 }, combos: [{ ...factored, N: 2100 }],
  piles: { ...inField.piles!, capacity: 0, source: 'layers', strata: ground }, edge: { anchor: [-1, 0], source: 'lines', balance: 'eccentric', partners: [] },
};

const bars = { bars: { count: 10, dia: 12 }, hoop: { dia: 8, spacing: 0.175 } }, tops = { x: { dia: 12, spacing: 0.2 }, y: { dia: 12, spacing: 0.2 } };
/** The caps the sheets proposed for these loads when a corner pile's two axes were added, by what their corner pile read then. */
const BEFORE: Record<string, { demand: FootingDemand; ctx: FootingContext; adopted: FootingAdopted & { piles: CapPiles }; pile: number; m3: number }> = {
  'four piles in 1.60 m': {
    demand: inField, ctx, pile: 0.5099, m3: 16.38,
    adopted: { B: 3.2, L: 3.2, h: 1.6, ex: 0, ey: 0, x: { dia: 25, spacing: 0.15, bands: { at: [-0.75, 0.75], width: 0.575, count: 5 } }, y: { dia: 25, spacing: 0.15, bands: { at: [-0.75, 0.75], width: 0.575, count: 5 } },
      dowels: { count: 8, dia: 16 }, piles: { diameter: 0.5, length: 12, at: [[-0.75, -0.75], [0.75, -0.75], [0.75, 0.75], [-0.75, 0.75]], ...bars }, tops },
  },
  'three piles in 1.55 m at a property line': {
    demand: atLine, ctx: counted, pile: 0.7291, m3: 13.14,
    adopted: { B: 2.65, L: 3.2, h: 1.55, ex: 1.075, ey: 0, x: { dia: 20, spacing: 0.1 }, y: { dia: 25, spacing: 0.15, bands: { at: [-0.825], width: 0.575, count: 6 } },
      dowels: { count: 8, dia: 16 }, piles: { diameter: 0.5, length: 12, at: [[-0.825, -0.75], [-0.825, 0.75], [0.474, 0]], ...bars }, tops },
  },
};

const failed = (r: FootingRow): string[] => r.verifications.filter((v) => !v.ok).map((v) => v.label);
const pile = (r: FootingRow): number => Math.max(...r.cap!.punching.filter((p) => p.at !== 'C1').map((p) => p.vu));

describe('a cap whose corner piles were read on both axes at once', () => {
  for (const [name, b] of Object.entries(BEFORE)) {
    it(`${name}: as adopted it still passes, its corner pile pushing 15 to 25 % less`, () => {
      const r = footingRow(b.demand, b.ctx, b.adopted, fmt), fresh = footingRow(b.demand, b.ctx, undefined, fmt);
      expect(failed(r)).toEqual(failed(fresh));
      expect(pile(r) / b.pile).toBeGreaterThan(0.75);
      expect(pile(r) / b.pile).toBeLessThan(0.85);
      expect([r.B, r.L, r.h]).toEqual([b.adopted.B, b.adopted.L, b.adopted.h]);
    });

    it(`${name}: from scratch it takes another pile, half the concrete, and every check of a cap in bending`, () => {
      const r = footingRow(b.demand, b.ctx, undefined, fmt), strength = ['footPunching', 'pilePunching', 'footShearX', 'footShearY', 'footFlexureX', 'footFlexureY', 'footAnchorX', 'footAnchorY', 'footMinX', 'footMinY', 'capTopX', 'capTopY', 'pileGroup', 'pileSection'];
      expect(r.cap!.piles).toHaveLength(b.adopted.piles.at.length + 1);
      expect(r.cap!.deep).toBe(false);
      expect(r.B * r.L * r.h).toBeLessThan(0.5 * b.m3);
      for (const k of strength) {
        const checks = r.verifications.filter((v) => v.label === `rcSheets.v.${k}`);
        expect(checks.length, k).toBeGreaterThan(0);
        expect(checks.every((v) => v.ok), k).toBe(true);
      }
    });
  }
});
