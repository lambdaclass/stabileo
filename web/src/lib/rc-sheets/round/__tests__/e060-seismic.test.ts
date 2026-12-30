import { describe, expect, it } from 'vitest';
import type { ColumnAdopted } from '../../types';
import type { E060System } from '../../e060-seismic/rules';
import { E060_SYSTEMS } from '../../e060-seismic/rules';
import { rulesFor } from '../../codes';
import { columnTieLayout } from '../../column-ties';
import { context, failed, fmt, lineOf, roundDemand } from './fixture';

const row = rulesFor('e060-2009').columnRow;
const quake = (e060: E060System, spiral = false) => context({ mat: { fc: 28, fy: 420 }, seismic: { overstrength: 1.25, e060 }, tieDiameters: [8, 10, 12], minTieSpacing: 0.05, ...(spiral ? { spiral: true as const } : {}) });
const demand = roundDemand(0.5, [
  { pu: 1500, mxTop: 40, mxBot: -40, vx: 30 },
  { pu: 900, mxTop: 120, mxBot: -130, myTop: 30, myBot: -25, vx: 95, vy: 20 },
], { amplifiedShear: { x: 150, y: 60 } });

describe('round columns by chapter 21 of E.060', () => {
  it.each(E060_SYSTEMS.flatMap((s) => [[s, false], [s, true]] as const))('%s, spiral %s: the proposal answers every check of its system', (system, spiral) => {
    const r = row(demand, quake(system, spiral), undefined, fmt), special = system === 'frames' || system === 'dual2';
    expect(failed(r)).toEqual([]);
    expect(lineOf(r, 'rcSheets.v.seisColVe')!.clause).toBe(special ? '21.6.5.1' : '21.4.3');
    expect(!!lineOf(r, 'rcSheets.round.v.confinement')).toBe(special);
    // 21.4.5.2: a spiral of a wall or type I dual building answers to 7.10.4 and 10.9.3 alone.
    expect(!!lineOf(r, 'rcSheets.v.seisColSo')).toBe(special || !spiral);
    expect(r.steps.some((g) => g.title === 'rcSheets.g.seismic21')).toBe(true);
  });

  const ring: ColumnAdopted = { corner: 20, nx: 0, dx: 20, ny: 0, dy: 20, ring: 10, tieDia: 10, tieSpacing: 0.1 };
  it('asks (21-2) and (10-5) of the hoops’ volume', () => {
    // ⌀50, cover 40: Ag/Ach = (50/42)² = 1.4172; 0.45·0.4172 = 0.1878 > 0.12; ρs ≥ 0.1878·28/420 = 1.252 %.
    // Ø10 at 10 cm: 4·0.785·(42 − 1)/(10·42²) = 0.730 %.
    const line = lineOf(row(demand, quake('frames'), ring, fmt), 'rcSheets.round.v.confinement')!;
    expect(line.ok).toBe(false);
    expect(line.ratio!).toBeCloseTo(1.2517 / 0.7302, 2);
  });

  it('takes 1.25·Mn at both ends in frames, and in walls the lesser of 2·Mn/ln and the earthquake’s 2.5 times', () => {
    const ve = (system: E060System, o = demand) => Number(lineOf(row(o, quake(system), ring, fmt), 'rcSheets.v.seisColVe')!.demand!.split(' ')[0]);
    const { amplifiedShear: _a, ...plain } = demand;
    expect(ve('frames') / ve('walls', plain)).toBeCloseTo(1.25, 2);
    expect(ve('walls')).toBeCloseTo(Math.hypot(150, 60), 1);
    expect(ve('frames')).toBeCloseTo(ve('frames', plain), 9);
  });

  it('a column under the analysis alone is not read as one of a seismic frame', () => {
    const r = row(demand, context({ mat: { fc: 28, fy: 420 } }), undefined, fmt);
    expect(r.confinement).toBeUndefined();
    expect(lineOf(r, 'rcSheets.v.seisColVe')).toBeUndefined();
  });

  it('lays its hoops by the clauses of chapter 21', () => {
    const zones = (system: E060System) => { const r = row(demand, quake(system), undefined, fmt); return columnTieLayout(r, 'e060-2009').zones; };
    expect(zones('frames').filter((z) => z.kind === 'end').map((z) => z.clause)).toEqual(['21.6.4.2', '21.6.4.2']);
    // max(D = 50; 270/6 = 45; 50) = 50 cm from each joint face.
    for (const z of zones('walls').filter((x) => x.kind === 'end')) { expect(z.clause).toBe('21.4.5.3'); expect(z.to - z.from).toBeCloseTo(0.5, 9); }
  });
});
