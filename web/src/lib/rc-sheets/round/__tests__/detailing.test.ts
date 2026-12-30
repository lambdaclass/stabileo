import { describe, expect, it } from 'vitest';
import en from '../../../i18n/locales/en';
import { rulesFor } from '../../codes';
import type { ColumnCase, ColumnDemand, ColumnRow } from '../../column-row';
import { stackOver } from '../../column-stack';
import { columnTieLayout, spiralFronts, tieSegments, zoneText } from '../../column-ties';
import { columnSection } from '../../drawing';
import { columnCapacity } from '../../interaction';
import { columnPlans } from '../../plans/column-elevation';
import { bar3dLength, WORLD } from '../../rebar-3d-geometry';
import { columnBars3d } from '../../rebar-3d-columns';
import { bvbsLegs, fabricationIssue, outOfBvbs, scheduleBvbs, scheduleCsv, shapeText } from '../../schedule/exports';
import { orderText, purchaseOrder, stockBarKg } from '../../schedule/order';
import { scheduleElements } from '../../schedule/pieces';
import { bendingSchedule } from '../../schedule/schedule';
import { sketchOf } from '../../schedule/sketch';
import { developedLength, shapeWeight } from '../../shape';
import { SHEET_CODE_LIST, type ColumnAdopted, type SheetCode } from '../../types';
import { columnBarsShort } from '../../structure-plan';
import { discArea } from '../geometry';
import { windingRadius } from '../ties';
import { context, fmt, roundDemand } from './fixture';

const FY: Partial<Record<SheetCode, number>> = { 'en1992-1-1': 500, 'bs-en1992-1-1': 500, 'ce2021-concrete': 500, 'ntc2018-concrete': 450, 'is456-2000': 415, 'nbr6118-2023': 500, 'tcvn5574-2018': 400 };
const tr = (k: string, p?: Record<string, string | number>) => Object.entries(p ?? {}).reduce((s, [n, v]) => s.replaceAll(`{${n}}`, String(v)), (en as Record<string, string>)[k] ?? `¿${k}?`);
const LOAD: Array<Partial<ColumnCase> & { pu: number }> = [{ pu: 1200, mxTop: 90, mxBot: -70, vx: 50 }];

/** Two storeys of a ⌀50 column, the one below first. */
function stack(code: SheetCode, spiral = false, patch: { below?: Partial<ColumnAdopted>; above?: Partial<ColumnAdopted> } = {}): ColumnRow[] {
  const cx = context({ mat: { fc: 30, fy: FY[code] ?? 420 }, ...(spiral ? { spiral: true } : {}) }), rules = rulesFor(code);
  const demand = (i: number): ColumnDemand => ({ ...roundDemand(0.5, LOAD, { joints: { bottom: i ? 0.5 : 0, top: 0.5 } } as Partial<ColumnDemand>), key: `column:1:${i}`, name: 'C1', level: `L${i}`, length: 3.2, lu: 2.7 });
  const build = (i: number, under?: ColumnRow, extra?: Partial<ColumnAdopted>) => {
    const from = under ? stackOver(under, demand(i)) : {};
    const auto = rules.columnRow(demand(i), cx, undefined, fmt, from);
    return extra ? rules.columnRow(demand(i), cx, { ...auto.proposed, ...extra }, fmt, from) : auto;
  };
  const first = build(0, undefined, patch.below);
  return [first, build(1, first, patch.above)];
}
const bendsOf = (code: SheetCode) => rulesFor(code).bends;
const rowsOf = (column: ColumnRow[]) => ({ line: [], column, slab: [], wall: [] });

describe.each(SHEET_CODE_LIST)('the ties of a round column by %s', (code) => {
  it('in hoops: one closed hoop at every height, spaced no farther than the row says', () => {
    const rows = stack(code), r = rows[0]!, layout = columnTieLayout(r, code);
    expect(r.checks.ok, r.verifications.filter((v) => !v.ok).map((v) => v.label).join()).toBe(true);
    expect(layout.spiral).toBeUndefined();
    const at = layout.ties.filter((y) => y <= layout.clear);
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeLessThanOrEqual(Math.max(...layout.zones.map((z) => z.spacing)) + 1e-9);
    const [e] = scheduleElements(rowsOf(rows), { code, slabCover: 0.02 });
    expect(e!.pieces.filter((p) => p.kind === 'hoop').map((p) => p.count)).toEqual([layout.ties.length]);
    expect(e!.pieces.some((p) => p.kind === 'crossTie' || p.kind === 'spiral')).toBe(false);
    expect(e!.pieces.filter((p) => p.kind === 'column' || p.kind === 'cranked').reduce((n, p) => n + p.count, 0) % r.adopted.ring!).toBe(0);
  });

  it('in a spiral: one coil between the joints, its turns the clear height over its pitch, and hoops through the joint', () => {
    const rows = stack(code, true), r = rows[0]!, layout = columnTieLayout(r, code, { endZones: true });
    expect(r.adopted.spiral).toBe(true);
    expect(r.winding!.clause).not.toBe('');
    expect(layout.spiral).toEqual({ from: 0, to: layout.clear, pitch: r.adopted.tieSpacing, turns: layout.clear / r.adopted.tieSpacing });
    expect(layout.ties.every((y) => y >= layout.clear - 1e-9)).toBe(true);
    expect(layout.ties.length).toBeGreaterThanOrEqual(2);
    expect(tieSegments(layout).map((z) => z.kind)).toEqual(['middle', 'joint']);
    const fronts = spiralFronts(layout);
    expect(fronts[0]).toEqual([0, 0]);
    expect(fronts.at(-1)).toEqual([layout.clear, layout.clear]);
    expect(fronts.length).toBe(Math.ceil(layout.spiral!.turns - 1e-9) + 2);
    const s = bendingSchedule(rowsOf(rows), { code, slabCover: 0.02, waste: 0.1 }), coils = s.rows.filter((x) => x.kind === 'spiral');
    expect(coils.reduce((n, x) => n + x.total, 0)).toBe(2);
    expect(coils.some((x) => x.long)).toBe(false);
    const girth = 2 * Math.PI * windingRadius(0.5, r.adopted, r.cover);
    expect(coils.map((x) => x.unitLength)).toContainEqual(expect.closeTo(layout.spiral!.turns * Math.hypot(girth, layout.spiral!.pitch) + 2 * r.winding!.anchor * girth, 6));
    for (const { dia, kg } of s.byDiameter) expect(kg).toBeGreaterThanOrEqual(coils.filter((x) => x.dia === dia).reduce((n, x) => n + x.kg, 0) - 1e-6);
  });

  it('are drawn in space as long as the schedule cuts them, inside the cover', () => {
    for (const spiral of [false, true]) {
      const rows = stack(code, spiral), o = { code, slabCover: 0.02 };
      for (const [i, r] of rows.entries()) {
        const pieces = scheduleElements(rowsOf(rows), o)[i]!.pieces, bars = columnBars3d(rows, r, WORLD, o, bendsOf(code));
        for (const kind of ['hoop', 'spiral', 'column', 'cranked', 'dowel'] as const) {
          const cut = pieces.filter((p) => p.kind === kind), drawn = bars.filter((b) => b.kind === kind);
          expect(drawn.length, kind).toBe(cut.reduce((n, p) => n + p.count, 0));
          const total = cut.reduce((n, p) => n + p.count * developedLength(p.shape), 0), seen = drawn.reduce((n, b) => n + bar3dLength(b), 0);
          if (total) expect(seen / total, `${kind} ${spiral}`).toBeCloseTo(1, 2);
        }
        for (const b of bars.filter((x) => x.kind === 'hoop')) for (const [x, y] of b.segments.flat()) expect(Math.hypot(x, y)).toBeLessThan(1.01 * windingRadius(0.5, r.adopted, r.cover));
      }
    }
  });

  it('names every check and step in the reader\'s language', () => {
    for (const spiral of [false, true]) for (const r of stack(code, spiral)) {
      const labels = [...r.verifications.map((v) => v.label), ...r.steps.flatMap((g) => [g.title, ...g.steps.map((s) => s.label)])];
      expect(labels.filter((k) => k.includes('.') && !(k in en))).toEqual([]);
    }
  });

  it('draws the interaction diagram the check was read from', () => {
    const r = stack(code)[0]!, cap = columnCapacity(r, code)!, probe = Math.min(cap.limits.max * 0.4, 1500);
    expect(cap.limits.max).toBeGreaterThan(0);
    expect(cap.limits.min).toBeLessThan(0);
    expect(cap.along(probe, 1, 0)).toBeGreaterThan(50);
    expect(cap.along(probe, 0.6, 0.8)).toBe(cap.along(probe, 1, 0));
    expect(cap.along(cap.limits.max * 1.01, 1, 0)).toBeNull();
    const states = r.combos.rows.flatMap((x) => (x.state ? [x.state] : []));
    expect(states.length).toBeGreaterThan(0);
    for (const q of states) expect(Math.hypot(q.mx, q.my) <= (cap.along(q.n, q.mx, q.my) ?? 0) * (1 + 1e-6)).toBe(q.ratio <= 1 + 1e-6);
  });
});

describe('the drawings and the order of round columns', () => {
  const code: SheetCode = 'cirsoc201-2025';
  const o = { scale: 20, fmt, tr, code } as never;

  it('draw a circle with one diameter, not a rectangle', () => {
    for (const spiral of [false, true]) {
      const rows = stack(code, spiral), r = rows[0]!, d = columnSection(r.b, r.h, r.cover, r.adopted);
      expect(d.round).toBe(spiral ? 'spiral' : 'hoops');
      expect(d.bars).toHaveLength(r.adopted.ring!);
      for (const b of d.bars) expect(Math.hypot(b.x - 0.25, b.y - 0.25)).toBeLessThan(0.25 - r.cover);
      const [elevation, section] = columnPlans(r, rows, o);
      expect(section!.title).toBe('C1 · ⌀50');
      const texts = section!.primitives.flatMap((p) => (p.kind === 'text' || p.kind === 'dimension' ? [(p as { text: string }).text] : []));
      expect(texts).toContain('⌀50');
      expect(section!.primitives.some((p) => p.kind === 'circle')).toBe(true);
      expect(JSON.stringify([elevation, section])).not.toMatch(/NaN|undefined|¿/);
      expect(JSON.stringify(elevation).includes('Spiral')).toBe(spiral);
    }
  });

  it('label the zones by pitch and turns, or by spacing and count', () => {
    const cm = (m: number) => String(Math.round(m * 1000) / 10);
    const wound = columnTieLayout(stack(code, true)[0]!, code), tied = columnTieLayout(stack(code)[0]!, code);
    expect(zoneText(wound, wound.zones[0]!, cm)).toMatch(/^Ø10 p=\d(\.\d)? \(\d+(\.\d)?\)$/);
    expect(zoneText(tied, tieSegments(tied)[0]!, cm)).toMatch(/^Ø\d+ c\/\d+(\.\d)? \(\d+\)$/);
    expect(columnBarsShort(stack(code, true)[0]!)).toMatch(/^\d+Ø\d+ · Ø10 p=/);
  });

  it('take the spiral from coil: no stock bars, no cuts to resolve, and the order says so', () => {
    const rows = stack(code, true), s = bendingSchedule(rowsOf(rows), { code, slabCover: 0.02, waste: 0.1 });
    expect(fabricationIssue(s)).toBeNull();
    const order = purchaseOrder(rowsOf(rows), s), coil = s.rows.filter((x) => x.kind === 'spiral').reduce((n, x) => n + x.kg, 0);
    expect(order.unlapped).toEqual([]);
    expect(order.total.concrete).toBeCloseTo(2 * discArea(0.5) * 3.2, 9);
    const b = order.total.bars.find((x) => x.dia === rows[0]!.adopted.tieDia)!;
    expect(b.coil).toBeCloseTo(coil * 1.1, 6);
    expect(b.stockBars * stockBarKg(b.dia)).toBeLessThan(b.withWaste);
    const text = orderText(order, tr, fmt);
    expect(text).toContain(`Ø${b.dia} in coil for spirals: ${fmt(b.coil!, 0)} kg`);
    expect(text).not.toContain('¿');
  });

  it('leave round marks out of the machine file, and keep the rest', () => {
    for (const spiral of [false, true]) {
      const rows = stack(code, spiral), s = bendingSchedule(rowsOf(rows), { code, slabCover: 0.02 }), out = outOfBvbs(s);
      expect(out).toEqual(s.rows.filter((x) => x.kind === 'hoop' || x.kind === 'spiral'));
      const file = scheduleBvbs(s, { project: 'p', index: '1', grade: 'B500' });
      expect(file.split('BF2D').length - 1 + file.split('BF3D').length - 1).toBe(s.rows.length - out.length);
      expect(() => s.rows.filter((x) => !out.includes(x)).map((x) => bvbsLegs(x.shape))).not.toThrow();
      expect(scheduleCsv(s, tr)).toContain('⌀=');
      for (const x of out) { expect(shapeText(x.shape)).toMatch(/^⌀=\d/); expect(sketchOf(x.shape).legs).toMatchObject([{ diameter: true }]); expect(shapeWeight(x.shape, 1)).toBeGreaterThan(0); }
    }
  });

  it('carry a ring up the building, and lay dowels where the storey above has another', () => {
    const rows = stack(code, false, { below: { ring: 10, corner: 20 }, above: { ring: 8, corner: 20 } });
    expect(rows.map((r) => r.adopted.ring)).toEqual([10, 8]);
    expect(rows[1]!.step?.dowels).toBeTruthy();
    const [low, up] = scheduleElements(rowsOf(rows), { code, slabCover: 0.02 });
    expect([low!, up!].flatMap((e) => e.pieces).every((p) => Number.isFinite(developedLength(p.shape)) && p.count > 0)).toBe(true);
    for (const r of rows) for (const b of columnBars3d(rows, r, WORLD, { code, slabCover: 0.02 }, bendsOf(code))) expect(b.segments.flat(2).every(Number.isFinite)).toBe(true);
  });
});
