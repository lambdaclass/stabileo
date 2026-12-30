/** Stirrups that hold a beam's compression bars, and the joint and minimum steel of chapter 18, against figures worked by hand. */
import { describe, expect, it } from 'vitest';
import { makeFmt } from '../format';
import { aciHeldSpacing, heldByDia, heldChecks, heldNeed, heldTie, type HeldRule } from '../held-bars';
import { jointBars, jointDepth, jointDiameters, throughColumn } from '../seismic';
import type { BeamAdopted } from '../types';

const fmt = makeFmt('.');
const rule: HeldRule = { spacingClause: 's', diaClause: 'd', tieDia: (x) => (x <= 16 ? 6 : x <= 25 ? 8 : 10), spacing: aciHeldSpacing };
const beam = (o: Partial<BeamAdopted> = {}): BeamAdopted => ({ bottom: [{ count: 4, dia: 25 }], top: [{ count: 2, dia: 12 }], stirrups: { legs: 2, dia: 6, spacing: 0.2 }, ...o });
const column = (half: number) => ({ kind: 'column', half });

describe('the stirrups round compression bars', () => {
  it('16 bar diameters, 48 stirrup diameters or the least side, whichever is least', () => {
    expect(aciHeldSpacing(12, 8, 0.3)).toBeCloseTo(0.192, 9);
    expect(aciHeldSpacing(25, 6, 0.4)).toBeCloseTo(0.288, 9);
    expect(aciHeldSpacing(25, 10, 0.2)).toBe(0.2);
  });

  it('are asked only by the faces the design counts on, the thinnest bar for the spacing and the thickest for the diameter', () => {
    expect(heldNeed(beam(), { top: false, bottom: false }, 0.2, rule)).toBeNull();
    expect(heldNeed(beam(), { top: true, bottom: false }, 0.3, rule)).toMatchObject({ spacing: expect.closeTo(0.192, 9), dia: 6 });
    expect(heldNeed(beam({ top: [{ count: 2, dia: 20 }, { count: 1, dia: 12 }] }), { top: true, bottom: false }, 0.3, rule)).toMatchObject({ thinnest: 12, thickest: 20, dia: 8 });
    const at = { start: { top: [{ count: 3, dia: 10 }], bottom: [] } } as unknown as BeamAdopted['at'];
    expect(heldNeed(beam({ at }), { top: true, bottom: false }, 0.3, rule)!.spacing).toBeCloseTo(0.16, 9);
  });

  it('fail by spacing or by diameter, and the list gives the next diameter that holds', () => {
    const a = beam({ top: [{ count: 2, dia: 20 }] }), need = heldNeed(a, { top: true, bottom: false }, 0.3, rule)!;
    expect(heldChecks(need, a, fmt).map((x) => x.ok)).toEqual([true, false]);
    expect(heldTie(need, a, { tieDiameters: [6, 8, 10] } as never)).toBe(8);
    const thicker = beam({ top: [{ count: 2, dia: 20 }], stirrups: { legs: 2, dia: 8, spacing: 0.35 } });
    expect(heldChecks(heldNeed(thicker, { top: true, bottom: false }, 0.5, rule), thicker, fmt).map((x) => x.ok)).toEqual([false, true]);
    expect(heldChecks(null, a, fmt)).toEqual([]);
  });

  it('a No. 3 stirrup, 9.5 mm, is the Ø10 asked', () => {
    const a = beam({ top: [{ count: 2, dia: 28 }], stirrups: { legs: 2, dia: 9.5, spacing: 0.15 } });
    expect(heldByDia(heldNeed(a, { top: true, bottom: false }, 0.3, rule), a)).toBe(true);
  });
});

describe('the depth of a joint (§18.8.2.3)', () => {
  const inner = { h: 0.5, ends: { start: column(0.2), end: column(0.15) }, line: { index: 1, spans: 3 } };

  it('is 20 diameters of Grade 420 bars and 26 of stronger ones', () => {
    expect([420, 500, 550].map(jointDiameters)).toEqual([20, 26, 26]);
    expect(jointDepth(inner, 16, 420)).toMatchObject({ has: 0.3, need: 0.32, text: '20·db' });
    expect(jointDepth(inner, 12, 550)).toMatchObject({ need: 0.312, text: '26·db' });
  });

  it('is no less than half the depth of the beam, at an end column too', () => {
    expect(jointDepth({ ...inner, h: 0.7, line: { index: 0, spans: 1 } }, 25, 420)).toEqual({ has: 0.3, need: 0.35, text: 'h/2' });
    expect(jointDepth({ h: 0.5 }, 25, 420)).toBeNull();
  });

  it('counts only the columns the line runs past', () => {
    expect(throughColumn(inner)).toBe(0.3);
    expect(throughColumn({ ...inner, line: { index: 2, spans: 3 } })).toBe(0.4);
    expect(throughColumn({ ...inner, line: { index: 0, spans: 1 } })).toBe(Infinity);
    expect(throughColumn({ ...inner, ends: { start: { kind: 'beam', half: 0.1 }, end: column(0.15) } })).toBe(0.3);
  });

  it('leaves out the bars too thick for it, and the thinnest beam bar where none fits', () => {
    const list = [6, 8, 10, 12, 16, 20, 25];
    expect(jointBars(list, [inner], 420)).toEqual([6, 8, 10, 12]);
    expect(jointBars(list, [inner], 550)).toEqual([6, 8, 10]);
    expect(jointBars(list, [{ ...inner, line: { index: 0, spans: 1 } }], 420)).toEqual(list);
    const narrow = jointBars(list, [{ ends: { start: column(0.05), end: column(0.05) }, line: { index: 1, spans: 3 } }], 420);
    expect(narrow.filter((x) => x >= 10).length).toBe(1);
  });
});
