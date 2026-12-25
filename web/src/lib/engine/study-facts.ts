/** What an analysis found, in the few numbers it is judged by. */
type Row = Record<string, unknown>;
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v as Row[] : []);
const sig = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Number(v.toPrecision(4)) : null);
const MODES = 12;

export function peakOf(displacements: unknown): number | null {
  const all = rows(displacements).map((d) => Math.hypot(Number(d.ux ?? 0), Number(d.uy ?? 0), Number(d.uz ?? 0)));
  return all.length ? sig(all.reduce((a, b) => Math.max(a, b), 0)) : null;
}

export function modalFacts(result: Row, constrained = false): Record<string, unknown> {
  const modes = rows(result.modes).slice(0, MODES).map((m, i) => ({
    mode: i + 1, periodS: sig(m.period), frequencyHz: sig(m.frequency),
    ...(constrained ? {} : { massRatioX: sig(m.massRatioX), massRatioY: sig(m.massRatioY), massRatioZ: sig(m.massRatioZ) }),
  }));
  return { modes, found: rows(result.modes).length, ...(constrained ? {} : { totalMassRatioX: sig(result.cumulativeMassRatioX), totalMassRatioY: sig(result.cumulativeMassRatioY), totalMassRatioZ: sig(result.cumulativeMassRatioZ) }) };
}

export const bucklingFacts = (result: Row): Record<string, unknown> => ({ criticalLoadFactors: rows(result.modes).slice(0, MODES).map((m) => sig(m.loadFactor)) });

export function influenceFacts(result: Row): Record<string, unknown> {
  const values = rows(result.points).map((p) => Number(p.value)).filter(Number.isFinite);
  return { max: sig(values.reduce((a, b) => Math.max(a, b), 0)), min: sig(values.reduce((a, b) => Math.min(a, b), 0)), points: values.length };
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
