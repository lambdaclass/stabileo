import type { LoadPlan } from '../../engine/loads/load-plan';
import type { EngineMessage } from '../../codes/message';
import type { Station } from './geometry';
import { NO_SNOW, planOf, reasonsOf, refsBeyond, skeletonModel, type Box, type ProjectLoadCodes, type SnowInput } from './skeleton';
import { roofKind, roofSpans } from './wind';

export interface SnowCase {
  nameKey: string;
  nameParams?: LoadPlan['cases'][number]['nameParams'];
  alternatives?: string;
  pattern?: boolean;
  /** The flat roof snow CIRSOC 101 combines with the earthquake, a case beside the roof's own. */
  snowBasis?: 'flatRoof';
  /** The snow between two abscissas of the roof, kN per metre of building. */
  load(from: number, to: number): number;
}

export interface SnowOnRoof { cases: SnowCase[]; derivation: EngineMessage[]; assumptions: EngineMessage[]; blocked: EngineMessage[]; refs: LoadPlan['refs'] }

const ABOUT_SNOW = /(^|\.)(snow|hail)/;
/** What the general generator leaves out of its own roofs; the shed says its own scope. */
const GENERAL_SCOPE = /(notCovered|shells|noRoof)$/;
const about = (list: readonly EngineMessage[]) => list.filter((m) => ABOUT_SNOW.test(m.key) && !GENERAL_SCOPE.test(m.key));

function spanSnow(codes: ProjectLoadCodes, stations: readonly Station[], box: Box, snow: Partial<SnowInput>) {
  const { model, node, bar } = skeletonModel();
  const first = stations[0]!, last = stations.at(-1)!;
  const frames = [box.minY, box.maxY].map((y) => stations.map((s) => node(s.x, y, s.z)));
  const rafters = stations.slice(1).map((_, k) => frames.map((f) => bar(f[k]!, f[k + 1]!))[0]!);
  stations.forEach((_, k) => bar(frames[0]![k]!, frames[1]![k]!));
  [box.minY, box.maxY].forEach((y, f) => {
    bar(node(first.x, y, 0), frames[f]![0]!);
    bar(node(last.x, y, 0), frames[f]!.at(-1)!);
  });
  const kind = roofKind(stations);
  const plan = planOf(codes, model, { snow: { ...NO_SNOW, ...snow, roofKind: kind === 'mono' ? 'mono' : 'gable', enabled: true } });
  const cases = plan.cases.flatMap((c, index): SnowCase[] => {
    if (c.type !== 'S') return [];
    const pieces = plan.distributed.filter((d) => d.caseIndex === index && d.caseType === 'S').flatMap((d) => {
      const k = rafters.indexOf(d.elementId);
      if (k < 0) return [];
      const a = stations[k]!, b = stations[k + 1]!, length = Math.hypot(b.x - a.x, b.z - a.z);
      const at = (t: number) => a.x + ((b.x - a.x) * t) / length;
      return [{ x0: at(d.a ?? 0), x1: at(d.b ?? length), p0: -d.q, p1: -(d.qJ ?? d.q) }];
    });
    const load = (from: number, to: number) => pieces.reduce((sum, p) => {
      const lo = Math.max(from, p.x0), hi = Math.min(to, p.x1);
      if (hi <= lo) return sum;
      const value = (x: number) => p.p0 + ((p.p1 - p.p0) * (x - p.x0)) / (p.x1 - p.x0);
      return sum + ((value(lo) + value(hi)) / 2) * (hi - lo);
    }, 0);
    return [{ nameKey: c.nameKey, ...(c.nameParams ? { nameParams: c.nameParams } : {}), ...(c.alternatives ? { alternatives: c.alternatives } : {}), ...(c.pattern ? { pattern: true } : {}), ...(c.snowBasis ? { snowBasis: c.snowBasis } : {}), load }];
  });
  return { cases, plan, refs: cases.length ? refsBeyond(plan, planOf(codes, model, {})) : [] };
}

/** The snow the project's code puts on the roof, each span under each of the code's arrangements at once. */
export function snowOnRoof(codes: ProjectLoadCodes, stations: readonly Station[], box: Box, snow: Partial<SnowInput> = {}): SnowOnRoof {
  const runs = roofSpans(stations).map((r) => spanSnow(codes, stations.filter((s) => s.x >= r.x0 - 1e-6 && s.x <= r.x1 + 1e-6), box, snow));
  const first = runs[0]!;
  const joined = first.cases.map((c, k): SnowCase => ({ ...c, load: (from, to) => runs.reduce((sum, r) => sum + (r.cases[k] ?? r.cases[0]!).load(from, to), 0) }));
  const span = stations.at(-1)!.x - stations[0]!.x, x0 = stations[0]!.x;
  const print = (c: SnowCase) => (c.snowBasis ?? '') + Array.from({ length: 24 }, (_, k) => c.load(x0 + (span * k) / 24, x0 + (span * (k + 1)) / 24).toFixed(6)).join();
  const seen = new Set<string>();
  const cases = joined.filter((c) => { const p = print(c); if (seen.has(p) || c.load(x0, x0 + span) <= 0) return false; seen.add(p); return true; });
  return {
    cases, derivation: about(first.plan.derivation), assumptions: about([...first.plan.assumptions, ...first.plan.unsupportedKeys]),
    blocked: reasonsOf(first.plan.blockedKeys, about), refs: cases.length ? first.refs : [],
  };
}
