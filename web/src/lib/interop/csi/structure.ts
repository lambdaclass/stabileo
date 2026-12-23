import type { ExchangeModel, XDiaphragm, XLevel, XMass } from '../exchange';
import type { Findings } from '../report';
import { rows, type CsiRow, type CsiTables } from './tables';

const yes = (v: string | undefined) => /^yes$/i.test(v ?? '');
const num = (v: string | undefined) => { const n = Number(v); return v !== undefined && v !== '' && Number.isFinite(n) ? n : undefined; };

/**
 * Rigid diaphragm constraints. One that is `MultiLevel` is a separate rigid floor at every
 * elevation its joints sit at, as SAP2000 and ETABS solve it. Only the joints the model kept count.
 */
export function csiDiaphragms(t: CsiTables, x: ExchangeModel, f: Findings, code: (c: string) => string): XDiaphragm[] {
  const defs = new Map(rows(t, 'CONSTRAINT DEFINITIONS - DIAPHRAGM').filter((r) => r.Name).map((r) => [r.Name!, r]));
  const z = new Map(x.nodes.map((n) => [n.id, n.z]));
  const groups = new Map<string, string[]>();
  const held = new Set<string>();
  const other = new Set<string>();
  for (const r of rows(t, 'JOINT CONSTRAINT ASSIGNMENTS')) {
    if (!r.Joint || !r.Constraint) continue;
    if (!/diaphragm/i.test(r.Type ?? 'Diaphragm')) { other.add(r.Constraint); continue; }
    const def = defs.get(r.Constraint);
    const axis = (def?.Axis ?? 'Z').toUpperCase();
    if (axis !== 'Z' && axis !== 'AUTO') { other.add(r.Constraint); continue; }
    const at = z.get(r.Joint);
    if (at === undefined || held.has(r.Joint)) continue;
    held.add(r.Joint);
    const key = def && !yes(def.MultiLevel) ? r.Constraint : `${r.Constraint}@${at.toFixed(4)}`;
    groups.set(key, [...(groups.get(key) ?? []), r.Joint]);
  }
  for (const c of other) f.on('skipped', code('constraintKind'), 'row', c, { name: c });
  return [...groups].filter(([, ns]) => ns.length >= 2).map(([id, nodes]) => ({ id, nodes }));
}

/**
 * The mass source the program analyses with: the default one, else the first. Stabileo counts the
 * members' and shells' own weight as mass always and once, so a source that leaves it out, or
 * counts it twice through a load pattern that carries self-weight, is said.
 */
export function csiMass(t: CsiTables, x: ExchangeModel, f: Findings, code: (c: string) => string): XMass | undefined {
  const all = rows(t, 'MASS SOURCE');
  if (!all.length) return undefined;
  const names = [...new Set(all.map((r) => r.MassSource ?? ''))];
  const name = all.find((r) => yes(r.IsDefault))?.MassSource ?? names[0]!;
  const own = all.filter((r) => (r.MassSource ?? '') === name);
  const flags: CsiRow = Object.assign({}, ...own);
  const source = (flags.Source ?? '').toLowerCase();
  const elements = flags.Elements !== undefined ? yes(flags.Elements) : !source || /element/.test(source);
  const loads = flags.Loads !== undefined ? yes(flags.Loads) : /load/.test(source);
  const sw = new Map(x.loadCases.map((c) => [c.id, c.selfWeight ? Math.abs(c.selfWeight.factor) : 0]));
  const cases: XMass['cases'] = [];
  if (loads) {
    for (const r of own) {
      const pat = r.LoadPat;
      const k = num(r.Multiplier) ?? 1;
      if (!pat || !sw.has(pat) || !(k > 0) || cases.some((c) => c.case === pat)) continue;
      cases.push({ case: pat, factor: k });
    }
  }
  const viaLoads = cases.reduce((s, c) => s + c.factor * (sw.get(c.case) ?? 0), 0);
  if (elements && viaLoads > 1e-9) f.on('approximated', code('massSelfWeightTwice'), 'row', name, { name });
  if (!elements && Math.abs(viaLoads - 1) > 1e-6) f.on('approximated', code('massNoElements'), 'row', name, { name });
  if (flags.Vertical !== undefined && !yes(flags.Vertical)) f.on('approximated', code('massLateralOnly'), 'row', name, { name });
  return { elements, cases };
}

/** ETABS's stories, bottom to top; SAP2000 has none. */
export function csiLevels(t: CsiTables, L: number): XLevel[] | undefined {
  const out = rows(t, 'STORY DEFINITIONS').flatMap((r) => { const z = num(r.Elevation); return r.Story && z !== undefined ? [{ name: r.Story, z: z * L }] : []; });
  out.sort((a, b) => a.z - b.z);
  const kept = out.filter((l, k) => k === 0 || l.z > out[k - 1]!.z);
  return kept.length ? kept : undefined;
}
