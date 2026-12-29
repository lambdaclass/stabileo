import type { CsiUnits } from '../csi/units';
import { unitFactor } from '../csi/units';
import type { ResultTable, ResultTables } from './tables';
import { caseOf, emptyResults, type Six, type XResults } from './results';

type Kind = 'force' | 'length' | 'moment' | 'rotation' | 'none';
type Row = Record<string, string>;

const STATIC = /^(linstatic|nonstatic|combination|linear static|nonlinear static|lin static)$/i;

/**
 * SAP2000's and ETABS's result tables, as the second opinion reads them. A node is the joint's
 * name (SAP2000) or `label@story` (ETABS), as the model readers name them; so is a member. Only
 * linear static cases and linear-add combinations are kept: an envelope, a response spectrum or a
 * time history has no single state to compare, and each is counted as skipped.
 */
export function csiResults(read: ResultTables, program: string, fallback: CsiUnits): XResults {
  const out = emptyResults(program);
  const units = read.units ?? fallback;
  let assumed = false;
  const skipped = new Map<string, number>();
  const skip = (what: string) => skipped.set(what, (skipped.get(what) ?? 0) + 1);
  const scale = (t: ResultTable, col: string, kind: Kind): number | null => {
    const u = t.units[col];
    if (u !== undefined && u !== '') return unitFactor(u);
    if (!read.units && kind !== 'rotation' && kind !== 'none') assumed = true;
    return kind === 'force' ? units.F : kind === 'length' ? units.L : kind === 'moment' ? units.F * units.L : 1;
  };
  const reader = (t: ResultTable, cols: ReadonlyArray<[string[], Kind]>) => {
    const factors = cols.map(([names, kind]) => {
      const col = names.find((n) => t.rows.some((r) => r[n] !== undefined)) ?? names[0]!;
      return { col, k: scale(t, col, kind) };
    });
    const bad = factors.find((f) => f.k === null);
    if (bad) { skip(`units:${t.name}:${t.units[bad.col]}`); return null; }
    return (r: Row): number[] | null => {
      const v = factors.map((f) => Number(r[f.col]) * f.k!);
      return v.every(Number.isFinite) ? v : null;
    };
  };
  const nodeOf = (r: Row) => (r.story && r.label ? `${r.label}@${r.story}` : r.joint ?? r.label ?? r.point);
  const keep = (r: Row, what: string): string | null => {
    const name = r.outputcase;
    if (!name) return null;
    if (r.casetype && !STATIC.test(r.casetype)) { skip(`case:${r.casetype}`); return null; }
    if (r.steptype && /max|min/i.test(r.steptype)) { skip(`envelope:${what}`); return null; }
    return name;
  };
  const T = (name: string) => read.tables.get(name);

  const SIX_U: ReadonlyArray<[string[], Kind]> = [[['u1', 'ux'], 'length'], [['u2', 'uy'], 'length'], [['u3', 'uz'], 'length'], [['r1', 'rx'], 'rotation'], [['r2', 'ry'], 'rotation'], [['r3', 'rz'], 'rotation']];
  const SIX_F: ReadonlyArray<[string[], Kind]> = [[['f1', 'fx'], 'force'], [['f2', 'fy'], 'force'], [['f3', 'fz'], 'force'], [['m1', 'mx'], 'moment'], [['m2', 'my'], 'moment'], [['m3', 'mz'], 'moment']];
  const disp = T('JOINT DISPLACEMENTS');
  const dv = disp && reader(disp, SIX_U);
  if (disp && dv) for (const r of disp.rows) {
    const name = keep(r, 'displacements'), node = nodeOf(r), v = dv(r);
    if (name && node && v) caseOf(out, name).displacements.set(node, v as Six);
  }
  const react = T('JOINT REACTIONS');
  const rv = react && reader(react, SIX_F);
  if (react && rv) for (const r of react.rows) {
    const name = keep(r, 'reactions'), node = nodeOf(r), v = rv(r);
    if (name && node && v) caseOf(out, name).reactions.set(node, v as Six);
  }

  const FORCES: ReadonlyArray<[string[], Kind]> = [[['station'], 'length'], [['p'], 'force'], [['v2'], 'force'], [['v3'], 'force'], [['t'], 'moment'], [['m2'], 'moment'], [['m3'], 'moment']];
  for (const [table, col] of [['ELEMENT FORCES - FRAMES', 'frame'], ['ELEMENT FORCES - COLUMNS', 'column'], ['ELEMENT FORCES - BEAMS', 'beam'], ['ELEMENT FORCES - BRACES', 'brace']] as const) {
    const t = T(table);
    const fv = t && reader(t, FORCES);
    if (!t || !fv) continue;
    let last: { member: string; c: string; x: number } | null = null;
    for (const r of t.rows) {
      const name = keep(r, 'forces'), label = r[col], v = fv(r);
      if (!name || !label || !v) continue;
      const member = r.story && col !== 'frame' ? `${label}@${r.story}` : label;
      const x = v[0]!;
      const right = !!last && last.member === member && last.c === name && Math.abs(last.x - x) < 1e-9;
      caseOf(out, name).stations.push({ member, x, ...(right ? { right: true } : {}), f: v.slice(1) as Six });
      last = { member, c: name, x };
    }
  }

  const base = T('BASE REACTIONS');
  const bv = base && reader(base, [[['globalfx', 'fx'], 'force'], [['globalfy', 'fy'], 'force'], [['globalfz', 'fz'], 'force'], [['globalmx', 'mx'], 'moment'], [['globalmy', 'my'], 'moment'], [['globalmz', 'mz'], 'moment'], [['globalx', 'x'], 'length'], [['globaly', 'y'], 'length'], [['globalz', 'z'], 'length']]);
  if (base && bv) for (const r of base.rows) {
    const name = keep(r, 'base'), v = bv(r.globalx === undefined && r.x === undefined ? { ...r, x: '0', y: '0', z: '0' } : r);
    if (!name || !v) continue;
    const c = caseOf(out, name);
    c.base = v.slice(0, 6) as Six;
    c.baseAt = v.slice(6, 9) as [number, number, number];
  }

  const ratios = T('MODAL PARTICIPATING MASS RATIOS') ?? T('MODAL PERIODS AND FREQUENCIES');
  if (ratios) {
    const first = ratios.rows.find((r) => r.outputcase)?.outputcase;
    for (const r of ratios.rows) {
      if (first && r.outputcase && r.outputcase !== first) { skip('modal:other'); continue; }
      const mode = Number(r.stepnum), period = Number(r.period);
      if (!Number.isFinite(mode) || !(period > 0)) continue;
      const share = (k: string) => (r[k] !== undefined && Number.isFinite(Number(r[k])) ? { [k]: Number(r[k]) } : {});
      out.modes.push({ mode, period, ...share('ux'), ...share('uy'), ...share('uz'), ...share('rz') });
    }
    out.modes.sort((a, b) => a.mode - b.mode);
  }

  const drifts = T('STORY DRIFTS');
  if (drifts) for (const r of drifts.rows) {
    const name = keep(r, 'drifts');
    if (!name || !r.story) continue;
    const dir = (r.direction ?? r.item?.match(/\b([XY])\s*$/i)?.[1] ?? '').toUpperCase();
    const v = Number(r.drift ?? r.driftx ?? r.drifty);
    if ((dir === 'X' || dir === 'Y') && Number.isFinite(v)) out.drifts.push({ story: r.story, case: name, dir, drift: Math.abs(v), ...(r.label ? { label: r.label } : {}) });
  }

  out.skipped = [...skipped].map(([what, count]) => ({ what, count }));
  if (assumed) out.unitsAssumed = true;
  return out;
}
