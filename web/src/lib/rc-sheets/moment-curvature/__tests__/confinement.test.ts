import { describe, expect, it } from 'vitest';
import { columnInput, confinement as ofThePaper, defaults } from '../../../../components/research/mander1988/case';
import { beamSection, columnSection } from '../../drawing';
import type { ColumnAdopted } from '../../types';
import { confinementOf, crushingStrain, peakStrain } from '../confinement';

const ring = (o: Partial<ColumnAdopted> = {}): ColumnAdopted => ({ ring: 16, corner: 20, nx: 0, dx: 0, ny: 0, dy: 0, tieDia: 10, tieSpacing: 0.075, spiral: true, ...o });
const hoops = (spacing: number) => ({ spacing, fyh: 420, epsSu: 0.05 });

describe('what the hoops do to the core', () => {
  it('is, in a spiral and in hoops, what the Mander, Priestley and Park page computes for its round column', () => {
    for (const transverse of ['spiral', 'hoops'] as const) {
      const known = ofThePaper(columnInput({ ...defaults('circular'), transverse }));
      const c = confinementOf(columnSection(0.6, 0.6, 0.04, ring({ spiral: transverse === 'spiral' ? true : undefined })), 30, hoops(0.075))!;
      expect(c.ke).toBeCloseTo(known.ke, 3);
      expect(c.rhoS).toBeCloseTo(known.rhoS, 4);
      expect(c.pressures[0]).toBeCloseTo(known.pressures[0], 2);
      expect(c.fcc / known.fcc).toBeCloseTo(1, 3);
      expect(c.epsCC / known.epsCC).toBeCloseTo(1, 2);
    }
  });

  it('is that of its rectangular column with every bar held, its corner bars set in the bend of the hoop', () => {
    const known = ofThePaper(columnInput(defaults('rectangular')));
    const d = columnSection(0.4, 0.6, 0.04, { corner: 20, nx: 1, dx: 20, ny: 2, dy: 20, tieDia: 10, tieSpacing: 0.1 }), ties = d.crossties!;
    expect(ties.map((c) => c.across)).toEqual(['b', 'b']);
    const middle = { ...ties[0]!, across: 'h' as const, leg: [[0.2, 0.05], [0.2, 0.55]] as [[number, number], [number, number]] };
    const c = confinementOf({ ...d, crossties: [...ties, middle] }, 30, hoops(0.1))!;
    expect(confinementOf(d, 30, hoops(0.1))!.fcc).toBeLessThan(c.fcc);
    expect(c.rhoS).toBeCloseTo(known.rhoS, 4);
    for (const [ours, its] of [[c.ke, known.ke], [c.pressures[0], known.pressures[0]], [c.pressures[1], known.pressures[1]], [c.fcc, known.fcc]] as const) {
      expect(ours).toBeGreaterThan(its);
      expect(ours / its).toBeLessThan(1.01);
    }
  });

  it('falls as the hoops part, and is none where they stand a core apart', () => {
    const d = columnSection(0.6, 0.6, 0.04, ring());
    const at = [0.05, 0.1, 0.2].map((s) => confinementOf(d, 30, hoops(s))!);
    for (const k of ['ke', 'rhoS', 'fcc', 'epsCU'] as const) expect(at.map((c) => c[k])).toEqual([...at.map((c) => c[k])].sort((p, q) => q - p));
    expect(confinementOf(d, 30, hoops(1.2))).toBeNull();
    expect(confinementOf(d, 30, hoops(0))).toBeNull();
  });

  it('is less in a bar the crossties leave free', () => {
    const with_ = (crossties: boolean) => { const d = columnSection(0.4, 0.6, 0.04, { corner: 20, nx: 1, dx: 20, ny: 2, dy: 20, tieDia: 10, tieSpacing: 0.1 }); return confinementOf(crossties ? d : { ...d, crossties: [] }, 30, hoops(0.1))!; };
    expect(with_(false).ke).toBeLessThan(with_(true).ke * 0.8);
    expect(with_(false).fcc).toBeLessThan(with_(true).fcc);
  });

  it('counts the inner legs of a beam', () => {
    const beam = (legs: number) => confinementOf(beamSection(0.4, 0.6, 0.03, [{ count: 2, dia: 16 }], [{ count: 4, dia: 20 }], { dia: 10, spacing: 0.1, legs }), 30, hoops(0.1))!;
    expect(beam(4).rhoS).toBeGreaterThan(beam(2).rhoS);
    expect(beam(4).ke).toBeGreaterThan(beam(2).ke);
    expect(beam(2).pressures[0]).toBeLessThan(beam(2).pressures[1]);
  });

  it('reads the strains of the codes and of Priestley, Seible and Calvi', () => {
    expect(peakStrain(25)).toBe(0.002);
    expect(peakStrain(50) * 1000).toBeCloseTo(2.35, 2);
    expect(peakStrain(80) * 1000).toBeCloseTo(2.72, 2);
    expect(crushingStrain(0.01, 420, 0.1, 42)).toBeCloseTo(0.018, 9);
  });
});
