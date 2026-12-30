import { ec2SetOf } from '../ec2/basis';
import { describe, it, expect } from 'vitest';
import { withSection } from '../../engine/codes/argentina/cirsoc201-section';
import { barClearance, columnLayout, growColumn, innerTies, rowClear } from '../column-layout';
import { columnArea, columnBars, confinedTies, stackPattern, tiesClear, type ColumnDemand } from '../column-row';
import { rulesFor } from '../codes';
import { minClear as ec2MinClear } from '../ec2/basis';
import { columnSection } from '../drawing';
import { TIE_TOLERANCE } from '../column-tie-path';
import { makeFmt } from '../format';
import { SHEET_CODES, type ColumnAdopted, type SheetCode } from '../types';

const fmt = makeFmt('.');
const CODES = Object.keys(SHEET_CODES) as SheetCode[];
const aciClear = (dia: number) => Math.max((1.5 * dia) / 1000, 0.04);
const isClear = (dia: number) => Math.max(dia / 1000, 0.025);
const nbrClear = (dia: number) => Math.max(dia / 1000, 0.02);
const codeClear = (code: SheetCode) => (ec2SetOf(code) ? ec2MinClear : code === 'is456-2000' ? isClear : code === 'nbr6118-2023' ? nbrClear : code === 'tcvn5574-2018' ? () => 0.05 : aciClear);

/** The smallest clear spacing between two bars less what `min` asks of the larger, m; and every bar inside the tie. */
function geometry(d: { b: number; h: number }, a: ColumnAdopted, cover: number, min: (dia: number) => number) {
  const bars = columnLayout(d, a, cover).bars;
  let slack = Infinity;
  for (let i = 0; i < bars.length; i++) for (let j = i + 1; j < bars.length; j++) {
    const p = bars[i]!, q = bars[j]!;
    slack = Math.min(slack, Math.hypot(p.x - q.x, p.y - q.y) - (p.dia + q.dia) / 2000 - min(Math.max(p.dia, q.dia)));
  }
  const edge = (side: number) => side / 2 - cover - a.tieDia / 1000;
  return { slack, inside: bars.every((p) => Math.abs(p.x) + p.dia / 2000 <= edge(d.b) + 1e-9 && Math.abs(p.y) + p.dia / 2000 <= edge(d.h) + 1e-9), bars };
}

const demand = (b: number, h: number, pu: number, mx: number, my: number): ColumnDemand => ({
  key: 'column:1:0', name: 'C1', b, h, length: 3, lu: 2.6, psiTop: 1, psiBot: 1,
  cases: [{ combo: 'U', pu, puD: 0.6 * pu, mxTop: mx, mxBot: -0.5 * mx, myTop: my, myBot: -0.5 * my, vx: 20, vy: 20 }],
});

describe('a column\'s rows inside its faces', () => {
  it('stand behind the face bars, a bar and §25.2.3\'s clear spacing inside the row outside them', () => {
    const a: ColumnAdopted = { corner: 20, nx: 3, dx: 20, ny: 3, dy: 20, tieDia: 8, tieSpacing: 0.15, inner: { nx: 1, ny: 1, dia: 20 } };
    const { bars, rows } = columnLayout({ b: 0.5, h: 0.5 }, a, 0.03);
    const face = bars.filter((p) => p.row === 'b').map((p) => +p.x.toFixed(9));
    expect(rows[0]!.aligned).toBe(true);
    for (const x of rows[0]!.xs) expect(face).toContain(+x.toFixed(9));
    const heldY = 0.25 - 0.03 - 0.008 - (4 * 0.008) / 2;
    expect(bars.find(p => p.row === 'b' && Math.abs(p.x) < 1e-9 && p.y > 0)?.y).toBeCloseTo(heldY, 9);
    expect(heldY - rows[0]!.yIn).toBeCloseTo(0.02 + rowClear(20), 9);
  });

  it('keep the rows along b clear of those along h at the inner corners, where spreading them along the whole face put two bars 5 mm apart', () => {
    const a: ColumnAdopted = { corner: 16, nx: 4, dx: 16, ny: 4, dy: 16, tieDia: 8, tieSpacing: 0.15, inner: { nx: 4, ny: 4, dia: 16 } };
    const g = geometry({ b: 0.6, h: 0.6 }, a, 0.03, aciClear);
    const { rows } = columnLayout({ b: 0.6, h: 0.6 }, a, 0.03);
    expect(Math.max(...rows[0]!.xs)).toBeLessThanOrEqual(rows[0]!.xIn - 0.016 - rowClear(16) + 1e-9);
    expect(g.slack).toBeGreaterThanOrEqual(-1e-4);
  });

  it('never overlap nor come closer than the code asks once the layout passes its spacing check, across sections, bars and rows, in every code', { timeout: 60_000 }, () => {
    let checked = 0, refused = 0;
    for (const code of CODES) {
      const rules = rulesFor(code), min = codeClear(code);
      for (const [b, h] of [[0.25, 0.25], [0.3, 0.5], [0.4, 0.4], [0.5, 0.8], [0.7, 0.7]] as const) {
        for (const dia of [12, 20, 32]) for (const n of [0, 2, 5]) for (const inn of [[1, 0], [2, 0], [1, 1], [2, 2], [3, 3], [4, 2]] as const) for (const rows of [1, 2]) {
          const a: ColumnAdopted = { corner: dia, nx: n, dx: dia, ny: n, dy: dia, tieDia: dia > 25 ? 10 : 8, tieSpacing: 0.15, inner: { nx: inn[0], ny: inn[1], dia, rows } };
          const row = rules.columnRow({ ...demand(b, h, 800, 60, 30), cases: [] }, { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: a.tieDia, diameters: [dia] }, a, fmt);
          const g = geometry({ b, h }, a, 0.03, min);
          if (row.checks.spacingOk) { expect(g.slack, `${code} ${b}×${h} ${JSON.stringify(a)}`).toBeGreaterThanOrEqual(-1e-4); expect(g.inside).toBe(true); checked++; }
          else { expect(g.slack < -1e-4 || !g.inside || outerTight({ b, h }, a, min) || !tiesClear({ b, h }, a, 0.03, rules.bends)).toBe(true); refused++; }
        }
      }
    }
    expect(checked).toBeGreaterThan(300);
    expect(refused).toBeGreaterThan(300);
  });

  it('are proposed only when the faces alone cannot carry the demand, in every code, and the proposal keeps every bar clear of every other', () => {
    for (const code of CODES) {
      const rules = rulesFor(code), min = codeClear(code);
      const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [16, 20, 25] };
      const light = rules.columnRow(demand(0.4, 0.4, 900, 40, 20), ctx, undefined, fmt);
      expect(light.proposed.inner, code).toBeUndefined();
      for (const [b, h, pu, mx, my] of [[0.35, 0.35, 3800, 160, 90], [0.4, 0.6, 5200, 420, 150], [0.45, 0.45, 6000, 300, 200]] as const) {
        const r = rules.columnRow(demand(b, h, pu, mx, my), ctx, undefined, fmt);
        const g = geometry({ b, h }, r.proposed, 0.03, min);
        expect(g.slack, `${code} ${b}×${h}`).toBeGreaterThanOrEqual(-1e-4);
        expect(g.inside).toBe(true);
        expect(r.checks.spacingOk).toBe(true);
      }
    }
  });

  it('let a heavily loaded column verify without a larger section in every code, where the bars of the list fill the faces', () => {
    const scenarios: Array<[SheetCode, number, number, number]> = [
      ['cirsoc201-2025', 0.5, 4800, 0.08], ['aci318-19', 0.5, 4800, 0.08], ['bs-en1992-1-1', 0.5, 5800, 0.08], ['en1992-1-1', 0.5, 6400, 0.08], ['ts500-2000', 0.6, 6000, 0.16],
    ];
    for (const [code, b, pu, e] of scenarios) {
      const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [16] };
      const rules = rulesFor(code), d = demand(b, b, pu, e * pu * b, (e / 2) * pu * b);
      const r = rules.columnRow(d, ctx, undefined, fmt);
      expect(r.status, `${code}: ${r.verifications.filter((v) => !v.ok).map((v) => v.label).join(', ')}`).not.toBe('fail');
      expect((r.proposed.inner?.nx ?? 0) + (r.proposed.inner?.ny ?? 0), code).toBeGreaterThan(0);
      const { inner: _drop, ...faces } = r.proposed;
      expect(rules.columnRow(d, ctx, faces, fmt).status, code).toBe('fail');
      expect(geometry(d, r.proposed, 0.03, codeClear(code)).slack).toBeGreaterThanOrEqual(-1e-4);
    }
  });

  it('are held by crossties, two hooks round each facing pair, counted and drawn, and leave chapter 18\'s hx to the perimeter bars', () => {
    const a: ColumnAdopted = { corner: 20, nx: 3, dx: 20, ny: 3, dy: 20, tieDia: 8, tieSpacing: 0.1, inner: { nx: 1, ny: 1, dia: 20, rows: 2 } };
    const t = innerTies({ b: 0.6, h: 0.6 }, a, 0.03);
    expect([t.x, t.y]).toEqual([2, 2]);
    expect(columnSection(0.6, 0.6, 0.03, a).crossties!.length).toBeGreaterThanOrEqual(t.x + t.y);
    const { inner: _drop, ...outer } = a;
    expect(confinedTies({ b: 0.6, h: 0.6 }, a, { cover: 0.03 }).hx).toBeCloseTo(confinedTies({ b: 0.6, h: 0.6 }, outer, { cover: 0.03 }).hx, 12);
  });

  it('weigh in the capacity where they stand: in EN 1992 a row inside reads less than the same bars on the face, and more than none', () => {
    const d = demand(0.5, 0.5, 2500, 380, 0);
    const ctx = { mat: { fc: 30, fy: 500 }, cover: 0.03, tieDia: 8, diameters: [20] };
    const base: ColumnAdopted = { corner: 20, nx: 2, dx: 20, ny: 0, dy: 20, tieDia: 8, tieSpacing: 0.15 };
    const rules = rulesFor('en1992-1-1');
    const none = rules.columnRow(d, ctx, base, fmt).checks.ratio;
    const inside = rules.columnRow(d, ctx, { ...base, inner: { nx: 2, ny: 0, dia: 20 } }, fmt).checks.ratio;
    const face = rules.columnRow(d, ctx, { ...base, nx: 4 }, fmt).checks.ratio;
    expect(columnArea({ ...base, inner: { nx: 2, ny: 0, dia: 20 } })).toBeCloseTo(columnArea({ ...base, nx: 4 }), 9);
    expect(inside).toBeLessThan(none);
    expect(face).toBeLessThan(inside);
  });

  it('grow one or two at a time so that each stays behind a face bar', () => {
    const d = { b: 0.5, h: 0.5 };
    const a: ColumnAdopted = { corner: 20, nx: 4, dx: 20, ny: 4, dy: 20, tieDia: 8, tieSpacing: 0.15 };
    const fits = (x: ColumnAdopted) => barClearance(d, columnLayout(d, x, 0.03).bars, 0.03, 8, aciClear).ok && columnBars(d, x, { cover: 0.03 }).length < 40;
    let x: ColumnAdopted | null = a;
    for (let k = 0; k < 3 && x; k++) {
      x = growColumn(d, x, 0.03, 20, fits, true);
      if (x?.inner) expect(columnLayout(d, x, 0.03).rows.every((r) => r.aligned)).toBe(true);
    }
    expect(x?.inner).toBeDefined();
  });

  it('follow the stack: the storey above keeps the pattern below, with its rows inside where it needs them and without them where it does not', () => {
    const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [16] };
    const rules = rulesFor('cirsoc201-2025');
    const low = rules.columnRow(demand(0.5, 0.5, 4800, 192, 96), ctx, undefined, fmt);
    expect(low.proposed.inner).toBeDefined();
    const pattern = stackPattern(low.proposed);
    expect(pattern.inner).toEqual({ nx: low.proposed.inner!.nx, ny: low.proposed.inner!.ny, ...(low.proposed.inner!.rows ? { rows: low.proposed.inner!.rows } : {}) });
    const same = rules.columnRow(demand(0.5, 0.5, 4600, 184, 92), ctx, undefined, fmt, { pattern, fromBelow: true });
    expect(same.proposed.inner).toEqual(low.proposed.inner);
    expect([same.proposed.nx, same.proposed.ny]).toEqual([low.proposed.nx, low.proposed.ny]);
    const light = rules.columnRow(demand(0.5, 0.5, 2000, 80, 40), ctx, undefined, fmt, { pattern, fromBelow: true });
    expect(light.proposed.inner).toBeUndefined();
    expect([light.proposed.nx, light.proposed.ny]).toEqual([low.proposed.nx, low.proposed.ny]);
  });
});

/** The outer row alone fails its spacing: no inner row is to blame. */
function outerTight(d: { b: number; h: number }, a: ColumnAdopted, min: (dia: number) => number): boolean {
  const { inner: _x, ...outer } = a;
  return geometry(d, outer, 0.03, min).slack < -1e-4 || !geometry(d, outer, 0.03, min).inside;
}

describe('the ties drawn round a column\'s bars', () => {
  /** The least distance of any drawn segment of hoop or crosstie from a bar's axis, less the bar's radius and the tie's, m. */
  const worst = (d: ReturnType<typeof columnSection>) => {
    let w = Infinity;
    const segs = [d.hoop!.pts, ...d.crossties!.map((t) => t.pts)];
    for (const pts of segs) for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, ay] = pts[i]!, [bx, by] = pts[i + 1]!, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      for (const p of d.bars) {
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / l2)) : 0;
        w = Math.min(w, Math.hypot(ax + t * dx - p.x, ay + t * dy - p.y) - p.dia / 2000 - d.tieDia / 2000);
      }
    }
    return w;
  };

  it('never cross a bar, the inner rows\' crossties beside the rows behind them, across sections with one and two rows inside, in every code', { timeout: 60_000 }, () => {
    let drawn = 0;
    for (const code of CODES) {
      const rules = rulesFor(code);
      for (const [b, h] of [[0.3, 0.3], [0.4, 0.4], [0.4, 0.6], [0.5, 0.5], [0.6, 0.8], [0.8, 0.8]] as const) {
        for (const dia of [16, 20, 25]) for (const n of [1, 2, 3, 4, 5]) for (const inn of [[1, 0], [2, 0], [3, 0], [0, 2], [1, 1], [2, 2], [3, 3]] as const) for (const rows of [1, 2]) {
          const a: ColumnAdopted = { corner: dia, nx: n, dx: dia, ny: n, dy: dia, tieDia: dia > 16 ? 8 : 6, tieSpacing: 0.15, inner: { nx: inn[0], ny: inn[1], dia, rows } };
          const row = rules.columnRow({ ...demand(b, h, 800, 60, 30), cases: [] }, { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: a.tieDia, diameters: [dia] }, a, fmt);
          if (!row.checks.spacingOk) continue;
          const d = columnSection(b, h, 0.03, a, { bends: rules.bends });
          expect(worst(d), `${code} ${b}×${h} ${JSON.stringify(a)}`).toBeGreaterThanOrEqual(-TIE_TOLERANCE);
          drawn++;
        }
      }
    }
    expect(drawn).toBeGreaterThan(400);
  });

  it('lay the crosstie of a second row inside on the other side of the line from the first row\'s, tangent to the bars behind it', () => {
    const a: ColumnAdopted = { corner: 20, nx: 3, dx: 20, ny: 3, dy: 20, tieDia: 8, tieSpacing: 0.1, inner: { nx: 1, ny: 0, dia: 20, rows: 2 } };
    const d = columnSection(0.6, 0.6, 0.03, a);
    const middle = d.crossties!.filter((t) => t.across === 'h' && Math.abs(Math.abs(t.leg[0][0] - 0.3) - 0.014) < 1e-9);
    expect(middle).toHaveLength(3);
    const sides = middle.map((t) => Math.sign(t.leg[0][0] - 0.3));
    expect(sides[1]).toBe(-sides[0]!);
    expect(sides[2]).toBe(-sides[1]!);
    expect(middle.map((t) => +(t.leg[1][1] - t.leg[0][1]).toFixed(6))).toEqual([...middle.map((t) => +(t.leg[1][1] - t.leg[0][1]).toFixed(6))].sort((p, q) => q - p));
    expect(worst(d)).toBeGreaterThanOrEqual(-TIE_TOLERANCE);
  });
});

it.each([['b', 2, 3, true], ['h', 2, 3, true], ['b', 3, 4, false], ['h', 3, 3, true]] as const)('known wrong result: #2670 inner %s face aligns %i bars with %i positions where symmetric', (axis, count, outer, aligned) => {
  const cage = { corner: 20, nx: outer, dx: 20, ny: outer, dy: 20, tieDia: 10, tieSpacing: 0.15, inner: { dia: 16, nx: axis === 'b' ? count : 0, ny: axis === 'h' ? count : 0 } };
  const { rows, bars } = columnLayout({ b: 0.6, h: 0.6 }, cage, 0.03);
  expect(rows[0]!.aligned).toBe(aligned);
  const positions = axis === 'b' ? rows[0]!.xs : rows[0]!.ys;
  expect(positions).toHaveLength(count);
  if (aligned) {
    for (const p of positions) expect(bars.some(bar => bar.row === axis && (axis === 'b' ? bar.x : bar.y) === p)).toBe(true);
  }
});

it.each(CODES)('known wrong result: #2670 %s checks clear spacing between actual mixed outer bar diameters', code => {
  const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, diameters: [16, 32], tieDia: 10 };
  const cage = { corner: 32, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 10, tieSpacing: 0.15 };
  const barClear = ([
    'en1992-1-1',
    'bs-en1992-1-1',
    'ce2021-concrete',
    'ntc2018-concrete',
    'is456-2000',
    'nbr6118-2023',
  ] as readonly string[]).includes(code);
  const [minimum, wide, tight] = barClear ? [0.032, 0.060, 0.050] : code === 'tcvn5574-2018' ? [0.05, 0.078, 0.070] : [0.048, 0.076, 0.065];
  for (const [pitch, passes] of [[wide, true], [tight, false]] as const) {
    const d = demand(2 * (0.03 + 0.01 + 0.016 + pitch), 0.6, 200, 0, 0);
    expect(Math.hypot(pitch, 0.008) - 0.024 >= minimum).toBe(passes);
    const row = rulesFor(code).columnRow(d, ctx, cage, fmt, {});
    expect(row.verifications.find(v => v.label.endsWith('colSpacing'))?.ok).toBe(passes);
  }
});

describe('known wrong result: #2670 column cage acceptance and concurrent actions', () => {
  const c = { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 10, diameters: [16, 20, 25] };
  const bars = { corner: 25, dx: 25, dy: 16, nx: 2, ny: 0, tieDia: 10, tieSpacing: 0.1 };
  const d = { ...demand(0.4, 0.4, 300, 150, 0), lu: 1 };
  it.each(CODES)('%s gives the code steel floor and checks the adopted distribution at its own capacity', code => {
    const design = rulesFor(code).columnRow;
    const low = design({ ...d, cases: [{ ...d.cases[0]!, mxTop: 0, mxBot: 0 }] }, c, bars, fmt);
    const r = design(d, c, bars, fmt);
    const floor = (row: typeof r) => row.verifications.find(v => v.label === 'rcSheets.v.rhoMin')!;
    expect(r.req.ast).toBeGreaterThan(low.req.ast);
    expect(floor(r).demand).toBe(floor(low).demand);
    expect(floor(r).ok).toBe(true);
    expect(r.verifications.find(v => v.label === 'rcSheets.v.biaxial')!.ok).toBe(true);
    const failed = design({ ...d, cases: [{ ...d.cases[0]!, mxTop: 600 }] }, c, bars, fmt);
    expect(failed.verifications.find(v => v.label === 'rcSheets.v.biaxial')!.ok).toBe(false);
  });
  it.each(CODES)('%s displays the same interaction tuple and shear demand/capacity as the governing single case', code => {
    const design = rulesFor(code).columnRow, base = d.cases[0]!;
    const cases = [
      { ...base, combo: 'C', pu: 1100, puD: 0, vx: 90, vy: 15, mxTop: 0, mxBot: 1 },
      { ...base, combo: 'T', pu: 100, puMin: -100, puD: 0, vx: 15, vy: 70, mxTop: 1, mxBot: 0, inner: [{ pu: 15, mx: 180, my: 0 }] },
    ];
    const r = design({ ...d, cases }, c, bars, fmt);
    const single = cases.map(k => design({ ...d, cases: [k] }, c, bars, fmt));
    for (const axis of ['X', 'Y']) {
      const check = (row: typeof r) => row.verifications.find(v => v.label === 'rcSheets.v.shear' + axis)!;
      const expected = single.map(check).reduce((worst, v) => v.ratio! > worst.ratio! ? v : worst);
      expect(check(r)).toMatchObject({ demand: expected.demand, capacity: expected.capacity, ratio: expected.ratio });
    }
    expect(r.combos.rows.find(k => k.combo === 'T')!.values[0]).toBe(fmt(15, 1));
  });
});

it('known wrong result: #2670 accepts a concentrated ACI cage below the reference-distribution area', () => {
  const d = { ...demand(0.4, 0.6, 300, 150, 0), lu: 1 };
  d.cases[0]!.mxTop = 327.9;
  const cage = { corner: 25, dx: 20, dy: 16, nx: 1, ny: 0, tieDia: 10, tieSpacing: 0.1 };
  const r = rulesFor('aci318-19').columnRow(d, { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 10, diameters: [16, 20, 25] }, cage, fmt);
  const offset = 0.03 + 0.01 + 0.0125 + (0.04 - 0.025) * (1 - Math.SQRT1_2) / 2;
  const bars = [-1, 1].flatMap(sx => [-1, 1].map(sy => ({ x: sx * (0.2 - offset), y: sy * (0.3 - offset), area: 4.909e-4 })));
  bars.push(...[-1, 1].map(sy => ({ x: 0, y: sy * 0.25, area: 3.142e-4 })));
  const ratio = (moment: number) => withSection({kind: 'rect', b: 0.4, h: 0.6}, bars, {fc: 30, fy: 420, edition: '2025'}, sec => sec.biaxialFast(300, moment, 0).ratio);
  expect(r.checks.ratio).toBeCloseTo(ratio(327.9), 8);
  const upper = rulesFor('aci318-19').columnRow({ ...d, cases: [{ ...d.cases[0]!, mxTop: 328 }] }, { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 10, diameters: [16, 20, 25] }, cage, fmt);
  expect(upper.checks.ratio).toBeCloseTo(ratio(328), 8);
  expect(upper.checks.ratio).toBeGreaterThan(1);
  expect(upper.status).toBe('fail');
  expect(r.req.ast).toBeGreaterThan(columnArea(cage));
  expect(r.checks.ratio).toBeLessThan(1);
  expect(r.status).not.toBe('fail');
});

it.each(CODES)('known wrong result: #2670 %s draws and verifies all four column hoop bends at the transverse mandrel', code => {
  for (const corner of [20, 40, 44]) {
    const cage = { corner, nx: 0, dx: corner, ny: 0, dy: corner, tieDia: 10, tieSpacing: 0.15 };
    const drawing = columnSection(0.5, 0.5, 0.03, cage, { bends: rulesFor(code).bends });
    const pts = drawing.hoop!.pts;
    const radius = (Math.max(40, corner) + 10) / 2000;
    const edge = 0.03 + 0.005;
    for (const x of [edge + radius, 0.5 - edge - radius]) for (const y of [edge + radius, 0.5 - edge - radius]) {
      const sx = Math.sign(x - 0.25), sy = Math.sign(y - 0.25);
      const vertex = pts.find(([px, py]) => sx * (px - x) > 0.35 * radius && sy * (py - y) > 0.35 * radius && Math.abs(Math.hypot(px - x, py - y) - radius) < 0.0005);
      expect(vertex).toBeDefined();
    }
    expect(tiesClear({ b: 0.5, h: 0.5 }, cage, 0.03, rulesFor(code).bends)).toBe(true);
  }
});

it.each(CODES)('known wrong result: #2670 %s places and schedules the crosstie tails drawn around the held bars', async code => {
  const { scheduleElements } = await import('../schedule/pieces');
  const { columnBars3d } = await import('../rebar-3d-columns');
  const { WORLD } = await import('../rebar-3d-geometry');
  const cage = { corner: 25, nx: 3, dx: 20, ny: 3, dy: 20, tieDia: 10, tieSpacing: 0.1 };
  const d = demand(0.6, 0.6, 800, 40, 20), rules = rulesFor(code), opts = { code, slabCover: 0.025 };
  const row = rules.columnRow(d, {mat: {fc: 30, fy: 420}, cover: 0.03, tieDia: 10, diameters: [20,25]}, cage, fmt);
  const drawing = columnSection(0.6, 0.6, 0.03, row.adopted, {bends: rules.bends});
  const ties = columnBars3d([row], row, WORLD, opts, rules.bends).filter(b => b.kind === 'crossTie');
  const scheduled = scheduleElements({line: [], column: [row], slab: [], wall: []}, opts)[0]!.pieces.filter(p => p.kind === 'crossTie');
  expect(drawing.crossties!.length).toBeGreaterThan(0);
  for (const detail of drawing.crossties!) {
    const start = detail.pts[0]!, end = detail.pts.at(-1)!;
    const actual = ties.find(t => {
      const pts = t.segments[0]!, a = pts[0]!, b = pts.at(-1)!;
      return Math.hypot(a[0]+0.3-start[0], a[1]+0.3-start[1], b[0]+0.3-end[0], b[1]+0.3-end[1]) < 1e-9;
    });
    expect(actual).toBeDefined();
    const tangent = Math.hypot(detail.leg[1][0]-detail.leg[0][0], detail.leg[1][1]-detail.leg[0][1]);
    const sharp = tangent + 0.025 * detail.hooks.reduce((sum, angle) => sum + Math.tan(angle * Math.PI / 360), 0);
    expect(scheduled.some(p => Math.abs(p.shape.pts[2]![0] - p.shape.pts[1]![0] - sharp) < 1e-9)).toBe(true);
  }
});
