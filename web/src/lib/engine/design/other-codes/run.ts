import { completeMemberDemands, completeMemberCases, type CompleteMemberContexts } from '../../member-demand-gate';
import { ConcurrentDemand } from '../../concurrent-demand';
/**
 * Run a code's checker over the members, one force tuple at a time.
 *
 * A member's governing demands (largest +My, largest −My, largest compression, largest shear…
 * each with the forces that act with it) and, when asked, every combination at every station are
 * each checked as they act together. The worst reading is the member's, with the combination and
 * station it came from. Simultaneous forces, never the maximum of each taken apart — that would
 * be safe, and wrong.
 */
import { computeStationDemands } from '../../verification-service';
import { firstOrderOf } from './sway';
import { staysAssumed, STAYS_REASON, steelLengthsOnLocalZ, steelRuns } from '../../steel/flange-bracing';
import { memberEndsFor } from '../../steel/tension-connection';
import { withTypicalEnds } from '../../steel/typical-ends';
import type { AnalysisResults3D } from '../../types-3d';
import type { LoadCombination, Element, Section, Material, Node, Support } from '../../../store/model.svelte';
import { classifyElement } from '../../codes/argentina/cirsoc201';
import { gov, type CheckReading, type MemberContext, type OtherCode, type OtherCodeRow, type OtherCodeRun, type StationTuple, type MemberCertificate, type StationBound3D, type DemandBound } from './types';
import type { CertifiedMemberCheck } from '../../certificate-types';
import { isDesignedMember, maskDemands } from '../behaviour-demands';
import { axesOf } from '../design-spans';
import { standingOf, standStations } from '../standing-beams';
import { extractGoverningDemands } from '../../station-design-forces';
import { materialFamilyOf } from '../../steel/material-family';
import { catalogueGradeFamily } from '../../steel/grade-family';
import { isEngineUnavailable, engineFailureText } from '../../engine-unavailable';
import { UNBOUNDED_DEFLECTION, bendingStiffness, cutsOf, withMemberDeflection, type MemberDeflection } from '../../steel/member-second-order';

export interface RunModel {
  nodes: Map<number, Node>;
  elements: Map<number, Element>;
  sections: Map<number, Section>;
  materials: Map<number, Material>;
  supports: Map<number, Support>;
}

/** The members `code` is asked about, with their lengths and governing demands. */
export function memberContexts(
  model: RunModel,
  perCombo: Map<number, AnalysisResults3D>,
  combinations: LoadCombination[],
  ids?: Iterable<number>,
  /**
   * The forces come from a direct analysis (AISC 360 C1): every member is designed with K = 1,
   * whatever effective length factor it carries, since the analysis already holds the
   * second-order and stiffness effects that K stood for.
   */
  opts: {
    unitK?: boolean;
    /** The share of an element's flexural stiffness each combination was solved with (`direct-analysis.ts`, `stiffnessShare`). */
    stiffness?: (elementId: number, comboId: number) => number;
    /** Collects the members left out before any code sees them, with why (i18n key). */
    omitted?: Array<{ elementId: number; reasonKey: string }>;
    /**
     * The project's design data the concrete checks read: the clear cover of beams and columns
     * (m) and the bar steel's fy (MPa). Without it they read the CIRSOC design's defaults.
     */
    designData?: { cover: { beam: number; column: number }; rebarFy: number };
  } = {},
): MemberContext[] {
  const want = ids ? new Set(ids) : null;
  const scoped = want ? { ...model, elements: new Map([...model.elements].filter(([id]) => want.has(id))) } : model;
  const { demands, stations } = computeStationDemands(perCombo, combinations, scoped as never);
  const lengths = steelLengthsOnLocalZ(model as never);
  const runs = steelRuns(model as never);
  const firstOrder = firstOrderOf(perCombo.values(), model, (id) => lengths.get(id)?.chain);
  const first = perCombo.values().next().value as AnalysisResults3D | undefined;
  const cuts = new Map((first?.elementForces ?? []).flatMap((ef) => (ef.pieces?.length ? [[ef.elementId, cutsOf(ef)] as const] : [])));
  const out: MemberContext[] = [];
  const built = new Map<number, MemberContext | null>();
  const make = (id: number, raw: (Parameters<typeof maskDemands>[0] & { expectedCombinationIds?: readonly number[]; stationTs?: readonly number[] }) | undefined, report: boolean): MemberContext | null => {
    const e = model.elements.get(id)!;
    const section = model.sections.get(e.sectionId), material = model.materials.get(e.materialId);
    const behaviour = (e as { behaviour?: string }).behaviour;
    const reasonKey = !section || !material ? 'otherCodes.skip.noProperties'
      : !isDesignedMember(e as never, model.sections as never) ? 'otherCodes.skip.notDesigned'
      : !raw ? 'otherCodes.skip.noDemand' : null;
    if (reasonKey) { if (report) opts.omitted?.push({ elementId: id, reasonKey }); return null; }
    if (!section || !material || !raw) return null;
    const a = model.nodes.get(e.nodeI), b = model.nodes.get(e.nodeJ);
    const kind = a && b
      ? classifyElement(a.x, a.y, a.z ?? 0, b.x, b.y, b.z ?? 0, section.b, section.h)
      : 'beam';
    // Design follows the member's behaviour, as the CIRSOC check does.
    const own = kind === 'beam' && ['concrete', 'unknown'].includes(materialFamilyOf(material as never, catalogueGradeFamily).family) ? stations.get(id) : undefined;
    const standing = own && standStations(own, standingOf(axesOf(model, id), false));
    const d = maskDemands(standing === own ? raw : extractGoverningDemands(standing!), behaviour);
    // The axial force the behaviour excludes, as `maskDemands` reads it, left out of the tuples too.
    const tuples: StationTuple[] = [...(d.concurrent ?? [])];
    const len = lengths.get(id);
    const run = runs.get(id);
    return {
      elementId: id, element: e, section, material, kind,
      elementLength: raw.length, ...(cuts.has(id) ? { cuts: cuts.get(id)! } : {}), ...(opts.stiffness ? { stiffness: (comboId: number) => opts.stiffness!(id, comboId) } : {}),
      L: len?.L ?? d.length, Lb: len ? Math.max(len.flanges.top.Lb, len.flanges.bottom.Lb) : d.length,
      ...(len ? { flanges: len.flanges } : {}), ...(len?.cantilever ? { cantilever: true } : {}),
      ...(run && run.ids.length > 1 ? { run: { ...run, chains: run.ids.map((r) => lengths.get(r)?.chain ?? [r]), member: sibling } } : {}),
      ...(e.bracing?.Lx ? { Lx: e.bracing.Lx } : {}), ...(e.bracing?.Ly ? { Ly: e.bracing.Ly } : {}),
      ...(opts.unitK ? { kStrong: 1, kWeak: 1 } : {
        ...(e.kStrong !== undefined ? { kStrong: e.kStrong } : {}),
        ...(e.kWeak !== undefined ? { kWeak: e.kWeak } : {}),
      }),
      demands: d.demands,
      ...(firstOrder ? { firstOrder } : {}),
      tuples,
      expectedCombinationIds: raw.expectedCombinationIds, stationTs: raw.stationTs,
      tensionEnds: withTypicalEnds(id, memberEndsFor(id, model as never, len?.chain), model as never),
      ...(opts.designData ? { cover: kind === 'beam' ? opts.designData.cover.beam : opts.designData.cover.column, rebarFy: opts.designData.rebarFy } : {}),
    };
  };
  /**
   * Another element of a member's run, built on first use: the run's members need not all be in
   * `ids`. The first one asked for builds every member of the runs of `ids` not built yet, with
   * one station-demand pass, which per element was most of a sheet's time on a tower of angles.
   */
  function sibling(id: number): MemberContext | null {
    if (!built.has(id)) {
      const missing = new Set<number>([id]);
      for (const w of want ?? []) for (const r of runs.get(w)?.ids ?? []) if (!built.has(r)) missing.add(r);
      const elements = new Map([...missing].map((m) => [m, model.elements.get(m)]).filter((x): x is [number, NonNullable<typeof x[1]>] => !!x[1]));
      const extra = computeStationDemands(perCombo, combinations, { ...model, elements } as never).demands;
      for (const m of missing) built.set(m, model.elements.has(m) ? make(m, demands.get(m) ?? extra.get(m), false) : null);
    }
    return built.get(id)!;
  }
  for (const id of model.elements.keys()) {
    if (want && !want.has(id)) continue;
    const ctx = make(id, demands.get(id), true);
    built.set(id, ctx);
    if (ctx) out.push(ctx);
  }
  return out;
}

/** How `runOtherCode` reads each member. */
export interface RunOptions {
  memberIds?: readonly number[];
  /**
   * Every combination at every station (`MemberContext.tuples`) besides the governing demands. A
   * check that combines N, My, Mz and V (6.2, 6.3.2, 6.3.3) can be governed by a tuple that is no
   * single force's peak: a moderate axial force with a moderate moment.
   */
  tuples?: boolean;
  /**
   * Stop reading a member once its ratio passes this: the governing demands are read first, then
   * the tuples in chunks, and a member already past it is not read further (a profile the search
   * will reject either way).
   */
  stopAbove?: number;
}

/** Tuples read per member in one engine call after the governing demands. */
const CHUNK = 48;

/**
 * Check `contexts` under `code`. Members the code cannot describe come back as skipped, with why.
 *
 * The checkers index their force rows by member and read the first row of each, so each (member,
 * demand) pair goes to the engine as a member of its own: the member's data under a synthetic id,
 * with that demand's force row. One call per phase (the governing demands, then each chunk of
 * tuples) carries every member's pairs.
 */
/** The gap no change of section closes: the forces are first-order. */
export const FIRST_ORDER_GAP = 'otherCodes.refuse.firstOrderMoments';

/** Nothing in steel passes on first-order moments the engine flags, but for the ones the code amplifies itself; concrete adds its own second-order moments. */
const gapsOf = (code: OtherCode, ctx: MemberContext, own: readonly string[] = []): string[] =>
  (ctx.firstOrder && code.family !== 'concrete' && !(ctx.firstOrder === 'member' && code.amplifiesMember) ? [...own, FIRST_ORDER_GAP] : [...own]);

/** `list` with the moments the member's own deflection adds, for a steel code that reads its moments as second-order ones; null for the rest. */
function onOwnDeflection(code: OtherCode, ctx: MemberContext, list: readonly ConcurrentDemand[]): MemberDeflection | null {
  if (code.family === 'concrete' || code.amplifiesMember || !list.some((d) => d.n < 0)) return null;
  const length = ctx.elementLength ?? ctx.L;
  return withMemberDeflection(list, length, bendingStiffness(ctx.section, ctx.material.e, 1, !!ctx.Ly && ctx.Ly < length * (1 - 1e-9)), { cuts: ctx.cuts, strong: ctx.Lx, weak: ctx.Ly, share: ctx.stiffness });
}

export function runOtherCode(code: OtherCode, contexts: MemberContext[], opts: RunOptions = {}): OtherCodeRun {
  return runCompleteOtherCode(code, completeMemberCases(completeMemberDemands(contexts, opts.memberIds)), opts);
}

/** What the member's check leaves to confirm whatever its demands: the code's own, and stays nobody has designed. */
const flagsOf = (code: OtherCode, ctx: MemberContext, m: { unevaluated?: string[] }): string[] => [...gapsOf(code, ctx, m.unevaluated), ...(staysAssumed(ctx.flanges) ? [STAYS_REASON] : [])];

function runCompleteOtherCode(code: OtherCode, complete: CompleteMemberContexts, opts: RunOptions): OtherCodeRun {
  const contexts = [...new Set(complete.values.map(r => r.member))];
  const byMember = complete.partition(r => r.member);
  const rows = new Map<number, OtherCodeRow>();
  const ready: Array<{ ctx: MemberContext; data: Record<string, unknown>; flags: string[]; list: readonly ConcurrentDemand[] }> = [];
  for (const ctx of contexts) {
    const m = code.member(ctx);
    if ('skip' in m) { rows.set(ctx.elementId, { elementId: ctx.elementId, status: 'skipped', reasonKey: m.skip }); continue; }
    if (ctx.demands.length === 0) { rows.set(ctx.elementId, { elementId: ctx.elementId, status: 'skipped', reasonKey: 'otherCodes.skip.noDemand' }); continue; }
    // The governing demands first, then every other combination and station, each pair once.
    const converted = ConcurrentDemand.fromCompleteTuples(byMember.get(ctx)!.forMembers([ctx.elementId])).values;
    const governing = converted.filter(r => r.governing).map(r => r.demand);
    const seen = new Set(governing.map(d => `${d.comboId}|${d.stationT}`));
    const rest = converted.filter(r => !r.governing).map(r => r.demand).filter(d => { const k = `${d.comboId}|${d.stationT}`; if (seen.has(k)) return false; seen.add(k); return true; });
    const straight = [...governing, ...rest], bent = onOwnDeflection(code, ctx, straight);
    ready.push({ ctx, data: m.data, flags: [...flagsOf(code, ctx, m), ...(bent?.unbounded ? [UNBOUNDED_DEFLECTION] : [])], list: bent?.demands ?? straight });
  }
  /*
   * The member's reading is its worst ratio, and it carries every check the engine left out at
   * ANY of its demands: the union, whichever demand governs the ratio. Keeping only the
   * governing demand's list let a demand with a gap and a lower ratio be replaced by one
   * without, and the member read as passing.
   */
  const keep = (id: number, reading: CheckReading, d: StationTuple) => {
    const prev = rows.get(id);
    const before = prev?.status === 'checked' ? prev.reading.unevaluated : [];
    const unevaluated = [...new Set([...before, ...reading.unevaluated])];
    // What this demand evaluated as its clauses write it, and the worst of that over the demands.
    const off = new Set(reading.unevaluated.flatMap((k) => code.disables?.[k] ?? []));
    const own = reading.parts?.filter((p) => !off.has(p.kind)).reduce<CheckReading['accredited']>((a, p) => (!a || p.ratio > a.ratio ? { ratio: p.ratio, ...gov(p.kind, p.clause), comboName: d.comboName, stationX: d.stationX } : a), undefined);
    const prevAcc = prev?.status === 'checked' ? prev.reading.accredited : undefined;
    const accredited = !own ? prevAcc : !prevAcc || own.ratio > prevAcc.ratio ? own : prevAcc;
    // A check the engine could not evaluate is never a pass, whatever the ratio of the rest.
    const r = { ...reading, unevaluated, pass: reading.pass && unevaluated.length === 0, ...(accredited ? { accredited } : {}) };
    const worse = !prev || prev.status !== 'checked'
      || r.ratio > prev.reading.ratio
      || (r.ratio === prev.reading.ratio && !r.pass && prev.reading.pass);
    if (worse) {
      rows.set(id, { elementId: id, status: 'checked', reading: r, comboName: d.comboName, stationX: d.stationX, comboId: d.comboId, stationT: d.stationT });
    } else if (prev?.status === 'checked') {
      rows.set(id, { ...prev, reading: { ...prev.reading, unevaluated, pass: prev.reading.pass && unevaluated.length === 0, ...(accredited ? { accredited } : {}) } });
    }
  };
  const past = (id: number) => {
    const r = rows.get(id);
    return opts.stopAbove !== undefined && r?.status === 'checked' && r.reading.ratio > opts.stopAbove;
  };
  const phases = ready.reduce((n, r) => Math.max(n, 1 + Math.ceil((r.list.length - r.ctx.demands.length) / CHUNK)), 0);
  for (let phase = 0; phase < phases; phase++) {
    const pairs: Array<{ r: (typeof ready)[number]; d: ConcurrentDemand; data: Record<string, unknown>; base: Record<string, unknown>; extra: string[] }> = [];
    for (const r of ready) {
      if (past(r.ctx.elementId)) continue;
      const g = r.ctx.demands.length;
      const slice = phase === 0 ? r.list.slice(0, g) : r.list.slice(g + (phase - 1) * CHUNK, g + phase * CHUNK);
      for (const d of slice) {
        if (!code.at) { pairs.push({ r, d, data: r.data, base: r.data, extra: r.flags }); continue; }
        const at = code.at(r.ctx, d, r.data);
        if ('reading' in at) keep(r.ctx.elementId, at.reading, d);
        else pairs.push({ r, d, data: at.data, base: r.data, extra: [...r.flags, ...(at.unevaluated ?? [])] });
      }
    }
    if (pairs.length === 0) continue;
    let results: unknown[];
    try {
      results = code.run({
        members: pairs.map((q, k) => ({ ...q.data, elementId: k + 1 })),
        forces: pairs.map((q, k) => ({ ...code.forces(q.r.ctx, q.d, q.base), elementId: k + 1 })),
      });
    } catch (err) {
      // The engine's reason travels with the failure, and nothing of this run counts as checked:
      // a member read in an earlier phase was not read under this phase's demands, so the rows
      // it already has are withdrawn rather than shown as a verdict.
      const errorKey = isEngineUnavailable(err) ? 'engine.unavailable' : 'otherCodes.error.engine';
      const withdrawn: OtherCodeRow[] = [...rows.values()].map((r) => r.status === 'checked' ? { elementId: r.elementId, status: 'skipped', reasonKey: errorKey } : r);
      for (const r of ready) if (!rows.has(r.ctx.elementId)) withdrawn.push({ elementId: r.ctx.elementId, status: 'skipped', reasonKey: errorKey });
      return { code: code.id, rows: withdrawn.sort((a, b) => a.elementId - b.elementId), errorKey, errorMessage: engineFailureText(err) };
    }
    for (const res of results as Array<Record<string, unknown>>) {
      const q = pairs[Number(res.elementId) - 1];
      if (!q) continue;
      let reading = code.read(res, q.r.ctx);
      const extra = code.extraParts?.(q.r.ctx, q.d, q.base) ?? [];
      if (extra.length) {
        const parts = [...(reading.parts ?? []), ...extra];
        const top = parts.reduce((a, p) => (p.ratio > a.ratio ? p : a));
        reading = { ...reading, parts, pass: reading.pass && extra.every((p) => p.ratio <= 1),
          ...(top.ratio > reading.ratio ? { ratio: top.ratio, ...gov(top.kind, top.clause) } : {}) };
      }
      keep(q.r.ctx.elementId, q.extra.length ? { ...reading, unevaluated: [...reading.unevaluated, ...q.extra] } : reading, q.d);
    }
  }
  return { code: code.id, rows: [...rows.values()].sort((a, b) => a.elementId - b.elementId) };
}

/**
 * Certify the check `runOtherCode` made (testing/docs/CERTIFY.md, "Certified design checks"):
 * the same members and governing demands, each force with its bound from the certified station
 * bounds of its combination (`stationBound`, null when that combination is not certified), sent
 * to the code's certified checker, which encloses every utilization in interval arithmetic.
 * `call` runs the export (`runCertify`); rounds as in `runOtherCode`, a member's enclosure the
 * hull over its rounds.
 *
 * A member whose demand settled without the engine (no steel on a face in tension), or one of
 * whose combinations is not certified, is `uncertified` with why. So is a member whose reading has
 * a part the certified checker does not enclose: a check this adapter computes itself
 * (`extraParts`, EC3 6.3.1.4) or one it flags as not evaluated (`at(…).unevaluated`). The
 * enclosure would then be of a part of the check, and «certified OK» would read as the whole.
 * And so is a member its own deflection adds moment to: the station bounds are of the moment without it.
 * Codes without a certified checker give an empty map.
 */
export async function certifyOtherCode(
  code: OtherCode,
  contexts: MemberContext[],
  stationBound: (comboId: number, elementId: number) => StationBound3D | null,
  call: (name: string, args: unknown[]) => Promise<unknown>,
): Promise<Map<number, MemberCertificate>> {
  return certifyCompleteOtherCode(code, completeMemberCases(completeMemberDemands(contexts)), stationBound, call);
}

async function certifyCompleteOtherCode(
  code: OtherCode,
  complete: CompleteMemberContexts,
  stationBound: (comboId: number, elementId: number) => StationBound3D | null,
  call: (name: string, args: unknown[]) => Promise<unknown>,
): Promise<Map<number, MemberCertificate>> {
  const contexts = [...new Set(complete.values.map(r => r.member))];
  const byMember = complete.partition(r => r.member);
  const out = new Map<number, MemberCertificate>();
  const cert = code.certify;
  if (!cert) return out;
  const acc = new Map<number, { lower: number; upper: number }>();
  const refuse = (id: number, reason: string, combo?: string) => {
    if (out.get(id)?.status !== 'uncertified') out.set(id, { status: 'uncertified', reason, ...(combo !== undefined ? { combo } : {}) });
  };
  const ready: Array<{ ctx: MemberContext; data: Record<string, unknown>; all: ConcurrentDemand[] }> = [];
  for (const ctx of contexts) {
    const m = code.member(ctx);
    if ('skip' in m || ctx.demands.length === 0) continue;
    if (flagsOf(code, ctx, m).length > 0) { refuse(ctx.elementId, 'otherCodes.cert.partial'); continue; }
    const all = ConcurrentDemand.fromCompleteTuples(byMember.get(ctx)!.forMembers([ctx.elementId])).values.map(r => r.demand), bent = onOwnDeflection(code, ctx, all);
    if (bent && (bent.demands !== all || bent.unbounded)) { refuse(ctx.elementId, 'otherCodes.cert.partial'); continue; }
    ready.push({ ctx, data: m.data, all });
  }
  const rounds = ready.reduce((n, r) => Math.max(n, r.all.length), 0);
  for (let k = 0; k < rounds; k++) {
    const members: Record<string, unknown>[] = [];
    const demands: Array<{ forces: Record<string, unknown>; bound: DemandBound }> = [];
    for (const r of ready) {
      const id = r.ctx.elementId;
      const d = r.all[k];
      if (!d || out.has(id)) continue;
      let data = r.data;
      if (code.at) {
        const at = code.at(r.ctx, d, r.data);
        if ('reading' in at) { refuse(id, 'otherCodes.cert.noEngineCheck'); continue; }
        if ((at.unevaluated ?? []).length > 0) { refuse(id, 'otherCodes.cert.partial'); continue; }
        data = at.data;
      }
      if ((code.extraParts?.(r.ctx, d, r.data) ?? []).length > 0) { refuse(id, 'otherCodes.cert.partial'); continue; }
      const sb = stationBound(d.comboId, id);
      if (!sb) { refuse(id, 'otherCodes.cert.comboUncertified', d.comboName); continue; }
      members.push(data);
      demands.push({ forces: code.forces(r.ctx, d, r.data), bound: cert.bound(r.ctx, d, r.data, sb) });
    }
    if (members.length === 0) continue;
    let results: CertifiedMemberCheck[];
    try {
      results = (await call(cert.name, [JSON.stringify({ members, demands })])) as CertifiedMemberCheck[];
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      for (const m of members) refuse(Number((m as { elementId?: unknown }).elementId), reason);
      continue;
    }
    for (const res of results ?? []) {
      const id = Number(res.elementId);
      if (out.has(id)) continue;
      if (!res.certified) { refuse(id, res.reason ?? 'not certified'); continue; }
      const prev = acc.get(id);
      acc.set(id, prev
        ? { lower: Math.max(prev.lower, res.utilizationLower), upper: Math.max(prev.upper, res.utilizationUpper) }
        : { lower: res.utilizationLower, upper: res.utilizationUpper });
    }
  }
  for (const [id, { lower, upper }] of acc) {
    if (out.has(id)) continue;
    out.set(id, { status: upper < 1 ? 'ok' : lower > 1 ? 'fail' : 'inconclusive', lower, upper });
  }
  return out;
}
