/** Torsion's side bars chosen by what the columns at the ends of their line can anchor. */
import { describe, expect, it } from 'vitest';
import type { BeamDemand, SectionEnv } from '../beam-row';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { SheetCode } from '../types';

const fmt = makeFmt('.');
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'ts500-2000', 'nbr6118-2023', 'nsr10-c-2010', 'e060-2009', 'ntc-concreto-2023', 'sni2847-2019'];
const L = 5, env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });

function lineOf(code: SheetCode, t: number, half: number, b: number, h: number) {
  const rules = rulesFor(code), c = { mat: { fc: 30, fy: /1992|6118/.test(code) ? 500 : 420 }, cover: 0.035, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], sideDiameters: [8, 10, 12, 16, 20, 25], stirrupDiameters: [8, 10, 12], torsion: 'equilibrium' as const };
  const stations = Array.from({ length: 21 }, (_, i) => { const x = (i / 20) * L, m = 60 * 4 * (x / L) * (1 - x / L); return { x, pos: m, neg: 0, v: 50 * Math.abs(1 - (2 * x) / L), t }; });
  const d = {
    key: 'beam:1:0', name: 'V1-1', level: 'N1', length: L, b, h, start: env(0, 0, 0), span: env(L / 2, 60, 0), end: env(L, 0, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: 50 }, nAtV: 0, tu: { value: t }, env: stations,
    combos: [{ combo: 'U', mStart: 0, mSpan: 60, mEnd: 0, mPos: 60, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 50, nV: 0, t, stations: stations.map((e) => ({ x: e.x, m: e.pos, n: 0, v: e.v, t, shear: true })) }], supportHalf: { start: half, end: half },
    ends: { start: { kind: 'column', half }, end: { kind: 'column', half } }, line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V1' },
  } as BeamDemand;
  const row = rules.beamRow(d, c as never, undefined, fmt), line = rules.beamLine([row], c as never, undefined, fmt);
  return { row, line, span: rules.beamRow(d, c as never, line.spanAdopted[0]!, fmt), anchor: line.verifications.find((v) => v.label === 'rcSheets.v.sideAnchor') };
}

const failing = (r: { verifications: { ok: boolean; label: string }[] }) => r.verifications.filter((v) => !v.ok).map((v) => v.label);

describe('a line ending at columns its torsion bars do not hook into', () => {
  it('takes thinner bars where they hook, as many more as torsion asks, and its span still verifies', () => {
    const { row, line, span, anchor } = lineOf('cirsoc201-2025', 45, 0.1, 0.3, 0.6);
    expect(row.proposed.torsionLong).toMatchObject({ perSide: 3, dia: 12 });
    expect(line.spanAdopted[0]!.torsionLong).toMatchObject({ perSide: 4, dia: 10, count: 8 });
    expect(line.sides![0]).toMatchObject({ perSide: 4, dia: 10, torsion: true, hooks: [true, true] });
    expect(anchor!.ok).toBe(true);
    expect(failing(span)).toEqual([]);
  });

  it.each(CODES)('%s: changes them only where they do not hold, for others that do and fail nothing more in the span', (code) => {
    let changed = 0;
    for (const [b, h] of [[0.2, 0.7], [0.25, 0.6], [0.3, 0.6]] as const) for (const t of [10, 20, 30, 45]) for (const half of [0.1, 0.15]) {
      const { row, line, span, anchor } = lineOf(code, t, half, b, h), own = row.proposed.torsionLong, now = line.spanAdopted[0]!.torsionLong, at = `${b}×${h} t ${t} half ${half}`;
      if (!own?.perSide || (now!.dia === own.dia && now!.perSide === own.perSide)) continue;
      changed++;
      expect(anchor!.ok, at).toBe(true);
      expect(failing(span).filter((v) => !failing(row).includes(v)), at).toEqual([]);
      expect(now!.perSide!, at).toBeGreaterThanOrEqual(own.perSide);
      expect(line.sides![0], at).toMatchObject({ perSide: now!.perSide, dia: now!.dia });
      const wide = lineOf(code, t, 0.6, b, h);
      expect(wide.anchor!.ok, at).toBe(true);
      expect(wide.line.spanAdopted[0]!.torsionLong, at).toEqual(wide.row.proposed.torsionLong);
    }
    if (code === 'aci318-19') expect(changed).toBe(0);
    else expect(changed).toBeGreaterThan(0);
  });
});
