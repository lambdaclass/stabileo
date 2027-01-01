/** Round columns by INPRES-CIRSOC 103 Parte II, and where a column laps under each edition. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as wasmSolver from '../../../engine/wasm-solver';
import { DUCTILITIES_103, EDITIONS_103, type Settings103 } from '../../../codes/inpres103/basis';
import type { ColumnRow } from '../../column-row';
import { columnTieLayout, lapFit } from '../../column-ties';
import { rulesFor } from '../../codes';
import type { ColumnAdopted } from '../../types';
import { context, failed, fmt, lineOf, roundDemand } from '../../round/__tests__/fixture';
import { columnActions103 } from '../frame-actions';
import { INTI, corner } from './tower';

beforeAll(async () => { await wasmSolver.initSolver(); });

const CODE = 'cirsoc201-2025', row = rulesFor(CODE).columnRow;
const settings = (o: Partial<Settings103> = {}): Settings103 => ({ edition: '2021', ductility: 'full', mechanism: 'beams', t1: 1.1, ...o });
const storey = (k: number, s: Settings103, spiral = false) => {
  const capacity = columnActions103(corner(INTI, s)).actions.get(`C${k}`)!;
  return context({ mat: { fc: 30, fy: 420 }, cover: 0.03, seismic: { overstrength: 1.25, inpres: s }, capacity, diameters: [16, 20, 25, 32], tieDiameters: [8, 10, 12, 16], minTieSpacing: 0.05, ...(spiral ? { spiral: true as const } : {}) });
};
const demand = (lu = 3.7) => roundDemand(1, [{ pu: 5000, mxTop: 60, mxBot: -300, vx: 180 }, { pu: 2200, mxTop: 80, mxBot: -310, vx: 190 }], { length: lu + 0.8, lu, joints: { bottom: 0, top: 0.8 } });
const ring = (o: Partial<ColumnAdopted> = {}): ColumnAdopted => ({ corner: 25, nx: 0, dx: 25, ny: 0, dy: 25, ring: 16, tieDia: 12, tieSpacing: 0.1, ...o });
const said = (r: ColumnRow, label: string, side: 'demand' | 'capacity') => Number(lineOf(r, label)![side]!.match(/[\d.]+/)![0]);

describe('round columns', () => {
  it.each(EDITIONS_103.flatMap((e) => DUCTILITIES_103.flatMap((d) => [false, true].map((s) => [e, d, s] as const))))('%s, %s ductility, spiral %s: the proposal answers every check of its edition', (edition, ductility, spiral) => {
    const r = row(demand(), storey(1, settings({ edition, ductility }), spiral), undefined, fmt);
    expect(failed(r)).toEqual([]);
    expect(r.steps.some((g) => g.title === 'rcSheets.g.seismic103')).toBe(true);
    expect(r.verifications.filter((v) => v.clause?.includes('§18.'))).toEqual([]);
    expect(r.adopted.tieSpacing).toBeLessThanOrEqual(r.confinement!.so + 1e-9);
    expect(lineOf(r, 'rcSheets.inpres.v.vertical')).toBeUndefined();
  });

  it('asks the ring for the volume that keeps its bars from buckling, against its own', () => {
    // Core to the hoop's axis 1000 − 60 − 12 = 928 mm. 16 Ø25 = 7854 mm²: ρs ≥ 7854/(110·928·25) = 0.308 %, over the 0.0084 the confinement leaves at this force.
    // Ø12 at 10 cm: 4·113.1·928/(100·940²) = 0.475 %.
    const v = lineOf(row(demand(), storey(1, settings()), ring(), fmt), 'rcSheets.round.v.confinement')!;
    expect(v.ok).toBe(true);
    expect(v.ratio!).toBeCloseTo(0.3078 / 0.4751, 2);
    expect(lineOf(row(demand(), storey(1, settings()), ring({ tieDia: 8, tieSpacing: 0.15 }), fmt), 'rcSheets.round.v.confinement')!.ok).toBe(false);
  });

  it('carries π/2·Ab·fyt·d″/s with its hoops', () => {
    const at = (tieSpacing: number) => { const r = row(demand(), storey(1, settings()), ring({ tieSpacing }), fmt), v = lineOf(r, 'rcSheets.v.seisColVe')!; return { ve: said(r, 'rcSheets.v.seisColVe', 'demand'), vn: Number(v.capacity!.match(/[\d.]+/)![0]) }; };
    // The same push governs at 15 and at 12.5 cm: π/2·1.131e-4·420e3·0.928·(1/0.125 − 1/0.15) = 92.3 kN more.
    const [loose, tight] = [at(0.15), at(0.125)];
    expect(tight.ve).toBeCloseTo(loose.ve, 6);
    expect(tight.vn - loose.vn).toBeCloseTo(92.3, 0);
  });

  it('hinges at both ends of the first storey in 2005 and with limited ductility', () => {
    const of = (o: Partial<Settings103>) => row(demand(), storey(1, settings(o)), ring({ tieSpacing: 0.05 }), fmt);
    const step = (r: ColumnRow, label: string) => Number(r.steps.flatMap((g) => g.steps).find((x) => x.label === label)!.value!.split(' ')[0]);
    const ve = (r: ColumnRow) => step(r, 'rcSheets.e060.s.capacityShear'), moc = (r: ColumnRow) => step(r, 'rcSheets.inpres.s.columnOverstrength');
    const now = of({});
    expect(ve(now)).toBeLessThan((1.3 * moc(now)) / 3.7);
    for (const both of [of({ edition: '2005' }), of({ ductility: 'limited' })]) expect(ve(both)).toBeCloseTo((2 * moc(both)) / 3.7, 1);
  });
});

describe('where a column laps (2.3.11.1)', () => {
  const lapped = (k: number, length: number, lu = 3.7) => ({ ...row(demand(lu), storey(k, settings()), ring({ tieSpacing: 0.075 }), fmt), lap: { length, tension: true } }) as unknown as ColumnRow;

  it('centred in the storey where its mechanism hinges it, and from the floor elsewhere', () => {
    const hinged = columnTieLayout(lapped(1, 1.4), CODE).lap!, plain = columnTieLayout(lapped(2, 1.4), CODE).lap!;
    expect([hinged.from, hinged.to, hinged.fits]).toEqual([expect.closeTo(1.15, 9), expect.closeTo(2.55, 9), true]);
    expect([plain.from, plain.fits]).toEqual([0, true]);
  });

  it('clear of both hinges, though it takes more than the middle half', () => {
    // Hinges of max(1·h; 0.20·Hc) = 1.20 m at each end of 6 m leave 3.6 m.
    const fits = (length: number) => { const v = lapFit(lapped(1, length, 6), CODE, fmt)!; return [v.ok, v.clause, v.capacity]; };
    expect(fits(3.4)).toEqual([true, '2.3.11', '≤ 360 cm']);
    expect(fits(3.7)).toEqual([false, '2.3.11', '≤ 360 cm']);
  });
});
