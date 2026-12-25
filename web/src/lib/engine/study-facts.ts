/** What an analysis found, in the few numbers it is judged by. */
type Row = Record<string, unknown>;
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v as Row[] : []);
const sig = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toPrecision(4)) : null);
/** A share of the mass; what the solver leaves of a mode that moves none is 0. */
const share = (v: unknown): number | null => (typeof v === 'number' && Math.abs(v) < 1e-4 ? 0 : sig(v));
const MODES = 12;

/** A displacement, in m; under a nanometre it is the solver's rounding, not a response. */
export const moved = (v: unknown): number | null => (typeof v === 'number' && Math.abs(v) < 1e-9 ? 0 : sig(v));

export function peakOf(displacements: unknown): number | null {
  const all = rows(displacements).map((d) => Math.hypot(Number(d.ux ?? 0), Number(d.uy ?? 0), Number(d.uz ?? 0)));
  return all.length ? sig(all.reduce((a, b) => Math.max(a, b), 0)) : null;
}

export function modalFacts(result: Row, constrained = false): Record<string, unknown> {
  const modes = rows(result.modes).slice(0, MODES).map((m, i) => ({
    mode: i + 1, periodS: sig(m.period), frequencyHz: sig(m.frequency),
    ...(constrained ? {} : { massRatioX: share(m.massRatioX), massRatioY: share(m.massRatioY), massRatioZ: share(m.massRatioZ) }),
  }));
  return { modes, found: rows(result.modes).length, ...(constrained ? {} : { totalMassRatioX: share(result.cumulativeMassRatioX), totalMassRatioY: share(result.cumulativeMassRatioY), totalMassRatioZ: share(result.cumulativeMassRatioZ) }) };
}

export const bucklingFacts = (result: Row): Record<string, unknown> => ({ criticalLoadFactors: rows(result.modes).slice(0, MODES).map((m) => sig(m.loadFactor)) });

export function influenceFacts(result: Row): Record<string, unknown> {
  const values = rows(result.points).map((p) => Number(p.value)).filter(Number.isFinite);
  const end = (pick: (a: number, b: number) => number) => (values.length ? sig(values.reduce((a, b) => pick(a, b))) : null);
  return { max: end(Math.max), min: end(Math.min), points: values.length };
}

/** The largest of each force along the members a train crosses, and where. */
export function envelopeFacts(elements: ReadonlyMap<number, Record<string, { max: { value: number }; min: { value: number } }>>): Record<string, unknown> {
  const worst: Record<string, { member: number; value: number | null }> = {}, size: Record<string, number> = {};
  for (const [member, forces] of elements) for (const [name, { max, min }] of Object.entries(forces)) {
    const value = Math.abs(max.value) >= Math.abs(min.value) ? max.value : min.value;
    if (Math.abs(value) > (size[name] ?? 0)) { size[name] = Math.abs(value); worst[name] = { member, value: sig(value) }; }
  }
  return worst;
}
