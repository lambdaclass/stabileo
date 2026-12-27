/**
 * Why the numbers can be believed: checking numbers anyone reported against the model, and the
 * reproducibility bundle, which runs again anywhere and says whether every bit matches.
 */
import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import type { ModelSnapshot } from '../store/history.svelte';
import { buildIdentity } from '../provenance/build-identity';
import { sha256Hex } from '../provenance/sha256';
import { computeDiagram3D, type Diagram3DKind } from '../engine/diagrams-3d';
import type { AnalysisResults3D } from '../engine/types-3d';
import { memberDeflections, resultsFor, resultsSummary } from './results';
import { displacementEvidence, memberForceEvidence, reactionEvidence, reactionSumEvidence, type Evidence } from './evidence';
import { judge } from './judgement';
import { inUnitOf } from './units';
import { validityOf } from './validity';
import { ToolRefusal, type StoredModel } from './workspace';
import { built } from './answers';
import { scopeName, scopeOf, type Scope } from './scope';
import { runBuckling, runModal } from './tools-analysis';
import { readInRoot, writeInRoot } from './files';
import { modelFingerprint } from './fingerprint';
import { eigenDivisionsOf } from '../engine/analysis-settings';
import { MODEL_ARG, SERVER_VERSION, sig, type McpTool } from './tool';

type Claim = {
  quantity: 'reaction' | 'reactions_sum' | 'displacement' | 'member_force' | 'member_deflection' | 'frequency' | 'buckling_factor';
  node?: number; member?: number; component?: string; at?: 'absmax' | 'max' | 'min' | 'start' | 'end';
  case?: number | string; combination?: number | string; mode?: number; direction?: 'x' | 'y' | 'z';
  value: number; unit?: string; tolerance_pct?: number; tolerance_abs?: number;
};

const FORCE_KIND: Record<string, Diagram3DKind> = { N: 'axial', Vy: 'shearY', Vz: 'shearZ', T: 'torsion', My: 'momentY', Mz: 'momentZ' };
const END: Record<string, [string, string]> = { N: ['nStart', 'nEnd'], Vy: ['vyStart', 'vyEnd'], Vz: ['vzStart', 'vzEnd'], T: ['mxStart', 'mxEnd'], My: ['myStart', 'myEnd'], Mz: ['mzStart', 'mzEnd'] };
const REACTION = ['fx', 'fy', 'fz', 'mx', 'my', 'mz'] as const;
const DISPLACEMENT = ['ux', 'uy', 'uz', 'rx', 'ry', 'rz', 'total'];

/** How Stabileo signs each kind of quantity, for a claim from a program that may sign it otherwise. */
const CONVENTION: Record<string, string> = {
  reaction: 'the force or moment the support exerts on the structure, in global axes (z up)',
  reactions_sum: 'the sum of the supports\' forces on the structure, in global axes (z up)',
  displacement: 'global axes, z up; rotations right-handed about the global axes',
  member_deflection: 'mm, a magnitude: the largest deflection of the member from the chord between its displaced ends (component from_chord), or its largest movement (total)',
  member_force: 'member local axes (x from node I to J); N positive in tension; My about local y, Mz about local z, right-handed; the app\'s figures and 3D diagrams write bending moments with the opposite sign (a simply supported beam under gravity: My +54 here, "My -54.0 kN·m" in the figure); the diagram is drawn on the side in tension',
  frequency: 'Hz, positive',
  buckling_factor: 'the factor on the loads of the case or combination named',
};

interface Value {
  value: number;
  unit: string;
  where: string;
  /** The largest quantity of the same kind (forces, moments, translations or rotations) in the same result: only the floor of floating-point noise is taken from it. */
  scale: number;
  scope?: Scope;
  evidence: Evidence;
  invalid?: string;
}

function staticResult(c: Claim, m: StoredModel): { r: AnalysisResults3D; scope: Scope; invalid?: string } {
  const scope = scopeOf(c as Record<string, unknown>, m.selfWeight);
  const r = resultsFor(scope);
  if (!r) throw new ToolRefusal(`${scopeName(scope)} has no result: it carries no load.`);
  const v = validityOf(r);
  return { r, scope, ...(v.valid ? {} : { invalid: v.reason }) };
}

/** The claim's value in the unit its quantity is compared in, converted when the claim names another. */
function claimedValue(c: Claim): number {
  if (typeof c.value !== 'number' || !Number.isFinite(c.value)) throw new ToolRefusal('The value claimed must be a number.');
  if (!c.unit) return c.value;
  const said = `${c.value} ${c.unit}`;
  const k = c.component ?? '';
  switch (c.quantity) {
    case 'reaction': case 'reactions_sum': return inUnitOf(said, k.toLowerCase().startsWith('m') ? 'moment' : 'force');
    case 'member_force': return inUnitOf(said, ['T', 'My', 'Mz'].includes(k) ? 'moment' : 'force');
    case 'member_deflection': return inUnitOf(said, 'length') * 1000;
    case 'displacement': return inUnitOf(said, /^r[xyz]$/i.test(k) ? 'rotation' : 'length') * 1000;
    case 'frequency': if (/^hz$/i.test(c.unit.trim())) return c.value; throw new ToolRefusal('A frequency is given in Hz.');
    default: throw new ToolRefusal(`A ${String(c.quantity).replace('_', ' ')} has no unit.`);
  }
}

const maxAbs = (xs: number[]) => xs.reduce((a, v) => Math.max(a, Math.abs(v)), 0);

async function stabileoValue(c: Claim, m: StoredModel): Promise<Value> {
  switch (c.quantity) {
    case 'reaction': {
      const { r, scope, invalid } = staticResult(c, m);
      const k = (c.component ?? '').toLowerCase() as (typeof REACTION)[number];
      if (!REACTION.includes(k)) throw new ToolRefusal(`Give the reaction's component: one of ${REACTION.join(', ')}.`);
      const x = r.reactions.find((y) => y.nodeId === c.node);
      if (!x) throw new ToolRefusal(`Node ${c.node} has no reaction (is it supported?).`);
      const kin = k.startsWith('m') ? ['mx', 'my', 'mz'] : ['fx', 'fy', 'fz'];
      return { value: x[k], unit: k.startsWith('m') ? 'kN·m' : 'kN', where: `reaction ${k} at node ${c.node}`, scale: maxAbs(r.reactions.flatMap((y) => kin.map((q) => (y as unknown as Record<string, number>)[q]!))), scope, evidence: reactionEvidence(scope, c.node!, k), invalid };
    }
    case 'reactions_sum': {
      const { r, scope, invalid } = staticResult(c, m);
      const k = (c.component ?? '').toLowerCase() as (typeof REACTION)[number];
      if (!REACTION.includes(k)) throw new ToolRefusal(`Give the component summed: one of ${REACTION.join(', ')}.`);
      const vals = r.reactions.map((x) => x[k]);
      return { value: vals.reduce((s, v) => s + v, 0), unit: k.startsWith('m') ? 'kN·m' : 'kN', where: `sum of reactions ${k}`, scale: vals.reduce((s, v) => s + Math.abs(v), 0), scope, evidence: reactionSumEvidence(scope, r.reactions.map((x) => x.nodeId), k), invalid };
    }
    case 'displacement': {
      const { r, scope, invalid } = staticResult(c, m);
      const k = (c.component ?? '').toLowerCase();
      if (!DISPLACEMENT.includes(k)) throw new ToolRefusal(`Give the displacement's component: one of ${DISPLACEMENT.join(', ')}.`);
      const d = r.displacements.find((y) => y.nodeId === c.node);
      if (!d) throw new ToolRefusal(`Node ${c.node} is not in the model.`);
      const of = (y: typeof d) => (k === 'total' ? Math.hypot(y.ux, y.uy, y.uz) : (y as unknown as Record<string, number>)[k]!);
      const rotation = k.startsWith('r');
      const kin = rotation ? ['rx', 'ry', 'rz'] : ['ux', 'uy', 'uz'];
      return { value: of(d) * 1000, unit: rotation ? 'mrad' : 'mm', where: `${k} of node ${c.node}`, scale: maxAbs(r.displacements.flatMap((y) => kin.map((q) => (y as unknown as Record<string, number>)[q]!))) * 1000, scope, evidence: displacementEvidence(scope, rotation), invalid };
    }
    case 'member_force': {
      const { r, scope, invalid } = staticResult(c, m);
      const f = r.elementForces.find((y) => y.elementId === c.member);
      if (!f) throw new ToolRefusal(`Member ${c.member} is not in the model.`);
      const comp = c.component ?? '';
      if (!FORCE_KIND[comp]) throw new ToolRefusal('Give the component: one of N, Vy, Vz, T, My, Mz (case as written).');
      const at = c.at ?? 'absmax';
      const unit = ['T', 'My', 'Mz'].includes(comp) ? 'kN·m' : 'kN';
      const kin = ['T', 'My', 'Mz'].includes(comp) ? ['T', 'My', 'Mz'] : ['N', 'Vy', 'Vz'];
      const scale = maxAbs(r.elementForces.flatMap((y) => kin.flatMap((q) => { const g = computeDiagram3D(y, FORCE_KIND[q]!); return [g.maxValue, g.minValue]; })));
      const evidence = memberForceEvidence(scope, c.member!, comp, at);
      if (at === 'start' || at === 'end') return { value: (f as unknown as Record<string, number>)[END[comp]![at === 'start' ? 0 : 1]]!, unit, where: `${comp} at the ${at} of member ${c.member}`, scale, scope, evidence, invalid };
      const g = computeDiagram3D(f, FORCE_KIND[comp]!);
      const v = at === 'max' ? g.maxValue : at === 'min' ? g.minValue : Math.abs(g.maxValue) >= Math.abs(g.minValue) ? g.maxValue : g.minValue;
      return { value: v, unit, where: `${comp} of member ${c.member}, ${at} along it`, scale, scope, evidence, invalid };
    }
    case 'member_deflection': {
      const { r, scope, invalid } = staticResult(c, m);
      if (!r.elementForces.some((y) => y.elementId === c.member)) throw new ToolRefusal(`Member ${c.member} is not in the model.`);
      const k = (c.component ?? 'from_chord').toLowerCase();
      if (!['from_chord', 'total'].includes(k)) throw new ToolRefusal('Give the component: from_chord (the deflection from the line between the member\'s displaced ends, what L/δ is read on) or total (its largest movement).');
      const d = memberDeflections(r, new Set([c.member!])).get(c.member!)!;
      const value = k === 'total' ? d.largest_mm : d.from_chord_mm;
      const all = memberDeflections(r, new Set(r.elementForces.map((y) => y.elementId)));
      return {
        value, unit: 'mm', where: `largest ${k === 'total' ? 'movement' : 'deflection from the chord'} of member ${c.member}, at ${k === 'total' ? d.at_m : d.from_chord_at_m} m from node I`,
        scale: maxAbs([...all.values()].map((x) => x.largest_mm)), scope, invalid,
        evidence: { status: 'not_certified', reason: 'read on the member\'s deflected curve between its nodes, from the nodal displacements (which the certificate bounds) and the member\'s span loads; the curve itself carries no proven bound' },
      };
    }
    case 'frequency': {
      const out = await runModal(m, 30);
      const pick = (n: number) => {
        const raw = out.raw.get(n)!;
        const e = raw.enclosure;
        const evidence: Evidence = e && e.hi !== null
          ? { status: 'certified', certificate: 'frequency_enclosure', bound: Math.max(raw.hz - e.lo, e.hi - raw.hz), unit: 'Hz' }
          : { status: out.data.verification.status === 'certified' ? 'not_certified' : out.data.verification.status, reason: e ? 'the engine proved a lower bound for this mode and no upper bound' : (out.data.verification.reason ?? 'no enclosure for this mode') };
        return { raw, evidence };
      };
      if (c.mode) {
        const g = (out.data.global_modes as Array<{ mode: number }>).find((x) => x.mode === c.mode);
        if (!g) throw new ToolRefusal(`Mode ${c.mode} is not among the first 30 global modes.`);
        const { raw, evidence } = pick(c.mode);
        return { value: raw.hz, unit: 'Hz', where: `mode ${c.mode} (dead loads as mass)`, scale: raw.hz, evidence };
      }
      if (!c.direction) throw new ToolRefusal('Give the mode number, or the direction of the first global mode (x, y or z).');
      const first = out.data.first_global_mode[c.direction];
      if (!first) throw new ToolRefusal(`No global mode in ${c.direction} among the modes computed.`);
      const { raw, evidence } = pick(first.mode);
      return { value: raw.hz, unit: 'Hz', where: `first global mode in ${c.direction} (mode ${first.mode}, dead loads as mass)`, scale: raw.hz, evidence };
    }
    case 'buckling_factor': {
      if (c.case === undefined && c.combination === undefined) throw new ToolRefusal('A buckling factor belongs to a load case or combination: name it.');
      const scope = scopeOf(c as Record<string, unknown>, m.selfWeight);
      const n = Math.max(1, c.mode ?? 1);
      const out = runBuckling(m, scope, n);
      const v = out.data.load_factors[n - 1];
      if (v === undefined) throw new ToolRefusal(`The engine found fewer than ${n} buckling modes.`);
      const ver = out.data.verification;
      const evidence: Evidence = n !== 1
        ? { status: 'not_certified', reason: 'the engine certifies the first buckling factor only' }
        : ver.status === 'certified' && ver.first_factor_upper !== null
          ? { status: 'certified', certificate: 'buckling_factor', bound: Math.max(v - ver.first_factor_lower, ver.first_factor_upper - v), unit: '' }
          : { status: ver.status === 'certified' ? 'not_certified' : ver.status, reason: ver.status === 'certified' ? 'the engine proved a lower bound for the first factor and no upper bound' : ver.reason };
      return { value: v, unit: '', where: `buckling factor of mode ${n}`, scale: Math.abs(v), scope, evidence };
    }
  }
  throw new ToolRefusal(`Unknown quantity "${String(c.quantity)}".`);
}

const evOut = (e: Evidence) => (e.status === 'certified' ? { status: e.status, certificate: e.certificate, bound: e.bound, unit: e.unit } : { status: e.status, ...(e.reason ? { reason: e.reason } : {}) });

const verify: McpTool = {
  name: 'verify_result',
  title: 'Check reported numbers',
  description: 'Check numbers reported by anyone (another program, another AI, a hand calculation) against a model. Each claim names its load case or combination (asked for when the model has several). The tolerance belongs to the number checked: tolerance_pct of Stabileo\'s value (default 2 %), tolerance_abs in the quantity\'s unit (default 0), and the engine\'s proven bound on that number when it has one; nothing else in the model widens it. A Stabileo value that is zero to within its precision needs tolerance_abs to accept a small claim. Each check answers a verdict: agrees (always |claimed − Stabileo| ≤ allowed.total), inconclusive (inside a relative tolerance of 100 % or more, which would accept zero and the opposite sign too), opposite_sign (magnitudes match, signs do not: a convention to check, not an agreement), disagrees, or not_comparable (the result is not an equilibrium of the model, or both numbers are below what an uncertified result resolves and the tolerance given cannot decide; tolerance_abs_needed says what would). It also gives Stabileo\'s value at full precision, the difference, the allowances, the sign convention and the evidence for that very number (its kind of certificate and bound, or why there is none). Quantities: reaction (node, component fx…mz), reactions_sum (component), displacement (node, component ux…rz or total; mm and mrad), member_force (member, component N, Vy, Vz, T, My, Mz, at absmax, max, min, start or end), member_deflection (member, component from_chord or total; mm, its largest along the member), frequency (Hz: mode n, or first global mode in a direction), buckling_factor (case or combination, mode).',
  inputSchema: {
    type: 'object',
    properties: {
      model: MODEL_ARG,
      claims: {
        type: 'array', minItems: 1, maxItems: 50,
        items: {
          type: 'object',
          properties: {
            quantity: { type: 'string', enum: ['reaction', 'reactions_sum', 'displacement', 'member_force', 'member_deflection', 'frequency', 'buckling_factor'] },
            node: { type: 'integer' }, member: { type: 'integer' }, component: { type: 'string' }, at: { type: 'string', enum: ['absmax', 'max', 'min', 'start', 'end'] },
            case: { type: 'string', description: 'Load case by id, name or type' }, combination: { type: 'string', description: 'Combination by id or name' }, mode: { type: 'integer' }, direction: { type: 'string', enum: ['x', 'y', 'z'] },
            value: { type: 'number', description: 'The number reported' }, unit: { type: 'string', description: 'Its unit when it is not kN, kN·m, mm, mrad or Hz: "kip-ft", "in", "tf"' }, tolerance_pct: { type: 'number', description: 'Percent of Stabileo\'s value. Default 2' }, tolerance_abs: { type: 'number', description: 'In the quantity\'s unit (kN, kN·m, mm, mrad, Hz). Default 0' },
          },
          required: ['quantity', 'value'],
        },
      },
    },
    required: ['claims'],
  },
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    const claims = (args.claims as Claim[] | undefined) ?? [];
    if (!claims.length) throw new ToolRefusal('Give at least one claim to check.');
    if (claims.length > 50) throw new ToolRefusal('At most 50 claims a call.');
    if (claims.some((c) => ['reaction', 'reactions_sum', 'displacement', 'member_force', 'member_deflection'].includes(c.quantity))) await ws.solved(m);
    const checks: Array<Record<string, unknown> & { verdict: string }> = [];
    for (const c of claims) {
      try {
        const claimed = claimedValue(c);
        const tol = c.tolerance_pct ?? 2;
        if (!(tol >= 0 && tol <= 100)) throw new ToolRefusal('tolerance_pct is between 0 and 100.');
        const abs = c.tolerance_abs ?? 0;
        if (!(abs >= 0 && Number.isFinite(abs))) throw new ToolRefusal('tolerance_abs is a number not below zero.');
        ws.use(m.id);
        const s = await stabileoValue(c, m);
        const j = judge({ claimed, value: s.value, tolerancePct: tol, toleranceAbs: abs, bound: s.evidence.status === 'certified' ? s.evidence.bound ?? null : null, scale: s.scale, invalid: s.invalid });
        checks.push({
          claim: c, ...(c.unit ? { claimed_in_stabileo_unit: claimed } : {}), quantity: s.where, ...(s.scope ? { result_of: scopeName(s.scope) } : {}), stabileo: s.value, unit: s.unit,
          stabileo_shown: sig(s.value),
          verdict: j.verdict, agrees: j.verdict === 'agrees', difference: j.difference, relative_difference: j.relative_difference, allowed: j.allowed, resolution: j.resolution,
          ...(j.sign_differs ? { sign_differs: true } : {}), ...(j.tolerance_admits_opposite_sign ? { tolerance_admits_opposite_sign: true } : {}), ...(j.near_zero ? { stabileo_is_zero_to_precision: true } : {}), ...(j.reason ? { reason: j.reason } : {}),
          ...(j.tolerance_abs_needed !== undefined ? { tolerance_abs_needed: j.tolerance_abs_needed } : {}), ...(j.note ? { note: j.note } : {}),
          ...(j.verdict !== 'agrees' && claimed === sig(s.value) && claimed !== s.value ? { rounding: 'The claim equals Stabileo\'s value as other answers show it, rounded to 6 significant figures; the comparison is made at full precision. A tolerance_pct of 0.0005 covers that rounding.' } : {}),
          sign_convention: CONVENTION[c.quantity], evidence: evOut(s.evidence),
        });
      } catch (e) {
        checks.push({ claim: c, verdict: 'error', error: e instanceof Error ? e.message : String(e) });
      }
    }
    const done = checks.filter((x) => 'agrees' in x);
    const count = (v: string) => checks.filter((x) => x.verdict === v).length;
    return {
      data: {
        model: m.id, revision: m.revision,
        agree: count('agrees'), inconclusive: count('inconclusive'), opposite_sign: count('opposite_sign'), disagree: count('disagrees'), not_comparable: count('not_comparable'), failed: count('error'),
        checks,
        every_compared_value_certified: done.length === 0 ? null : done.every((x) => (x.evidence as { status: string }).status === 'certified'),
        reading: 'verdict compares two numbers. Whether Stabileo\'s number is backed by a proven bound is its evidence; a bound of one kind (displacements) never stands for another (a reaction or a force).',
      },
    };
  },
};

/** The static results, every number exactly, in a fixed order: what the digest is taken of. */
function canonicalResults(): string {
  const pack = (r: AnalysisResults3D) => ({
    d: [...r.displacements].sort((a, b) => a.nodeId - b.nodeId).map((x) => [x.nodeId, x.ux, x.uy, x.uz, x.rx, x.ry, x.rz]),
    r: [...r.reactions].sort((a, b) => a.nodeId - b.nodeId).map((x) => [x.nodeId, x.fx, x.fy, x.fz, x.mx, x.my, x.mz]),
    f: [...r.elementForces].sort((a, b) => a.elementId - b.elementId).map((x) => [x.elementId, x.nStart, x.nEnd, x.vyStart, x.vyEnd, x.vzStart, x.vzEnd, x.mxStart, x.mxEnd, x.myStart, x.myEnd, x.mzStart, x.mzEnd]),
    nl: r.nonlinear ? [r.nonlinear.converged, r.nonlinear.iterations, [...r.nonlinear.slack].sort((a, b) => a - b), [...r.nonlinear.lifted].sort((a, b) => a - b)] : null,
  });
  const cases = [...resultsStore.perCase3D].sort((a, b) => a[0] - b[0]).map(([id, r]) => [id, pack(r as AnalysisResults3D)]);
  const combos = [...resultsStore.perCombo3D].sort((a, b) => a[0] - b[0]).map(([id, r]) => [id, pack(r as AnalysisResults3D)]);
  return JSON.stringify({ cases, combos });
}

const digest = (s: string) => sha256Hex(new TextEncoder().encode(s));

export const BUNDLE_FORMAT = 'stabileo-bundle/2';

interface Bundle {
  format: typeof BUNDLE_FORMAT;
  created: string;
  stabileo_mcp: string;
  engine: ReturnType<typeof buildIdentity>;
  units: Record<string, string>;
  model: { name: string; revision: number; snapshot: ModelSnapshot; sha256: string };
  analysis: { kind: string; self_weight: boolean; self_weight_case?: number | null; axis_convention: string; differences_from_project?: unknown[]; simplifications_accepted?: string[] | boolean; eigen_divisions: number; load_cases: unknown[]; combinations: unknown[] };
  /** What each SHA-256 of the bundle covers. */
  digests: Record<string, string>;
  results: { sha256: string; summary: ReturnType<typeof resultsSummary> };
  bundle_sha256: string;
}

export const DIGESTS = {
  model_sha256: 'the model as the analysis reads it: nodes, materials, sections, members (with releases and behaviour), supports, loads, load cases, combinations, shells, constraints, connectors, the local-axis convention, the analysis settings and the mass source, in a fixed key order; not its name or the store\'s bookkeeping',
  results_sha256: 'every static result of every load case and combination, each number at full precision: the six displacements of every node, the six reactions of every support, the twelve end forces of every member, and the convergence of the one-way iteration; a value between the ends of a member follows from its end forces and its loads, so model_sha256 and results_sha256 together fix it',
  bundle_sha256: 'every byte of the bundle but this field, so no part can be changed unseen',
  'engine.wasmHash': 'the engine binary that solved it',
  not_covered: 'modal, buckling and P-Delta results, and the certificates\' bounds: they are recorded in no digest and replay does not reproduce them',
};

const UNITS = { length: 'm', force: 'kN', moment: 'kN·m', stress: 'MPa', density: 'kN/m³', displacement_in_summary: 'mm' };

/** The digest of everything in the bundle but the digest itself: a byte changed anywhere shows. */
const bundleDigest = (b: Omit<Bundle, 'bundle_sha256'> & { bundle_sha256?: string }) => {
  const { bundle_sha256: _, ...rest } = b;
  return digest(JSON.stringify(rest));
};

const exportBundle: McpTool = {
  name: 'export_bundle',
  title: 'Reproducibility bundle',
  description: 'A reproducibility bundle of a model, written as a .json file in the server\'s folder: the model exactly (with its SHA-256), the analysis settings, load cases and combinations, units, the engine build and server version that solved it, a summary of the static results with each one\'s verification, the SHA-256 of every static result, and a digest of the whole bundle. replay_bundle runs it again and says whether every bit matches. An existing file is not replaced unless overwrite is true.',
  inputSchema: { type: 'object', properties: { model: MODEL_ARG, file: { type: 'string', description: 'File name ending in .json, in the server\'s folder' }, overwrite: { type: 'boolean' } }, required: ['file'] },
  annotations: { destructiveHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    await ws.solved(m);
    const snapshot = JSON.parse(JSON.stringify(m.snapshot)) as ModelSnapshot;
    const body: Omit<Bundle, 'bundle_sha256'> = {
      format: BUNDLE_FORMAT, created: new Date().toISOString(), stabileo_mcp: SERVER_VERSION, engine: buildIdentity(), units: UNITS,
      model: { name: m.name, revision: m.revision, snapshot, sha256: modelFingerprint(snapshot) },
      analysis: { kind: 'linear static, every case and combination (the app\'s Solve, Basic 3D)', self_weight: m.selfWeight, self_weight_case: m.selfWeightCase, axis_convention: m.axes, differences_from_project: m.differences ?? [], simplifications_accepted: m.acceptedSimplifications ?? [], eigen_divisions: eigenDivisionsOf(modelStore.model.analysis), load_cases: modelStore.model.loadCases.map((c) => ({ id: c.id, name: c.name, type: c.type })), combinations: modelStore.combinations.map((c) => ({ id: c.id, name: c.name, factors: c.factors })) },
      results: { sha256: digest(canonicalResults()), summary: resultsSummary() },
      digests: DIGESTS,
    };
    const bundle: Bundle = { ...body, bundle_sha256: bundleDigest(body) };
    const saved = await writeInRoot(args.file, ['.json'], JSON.stringify(bundle), args.overwrite);
    return { data: { model: m.id, revision: m.revision, saved: saved.saved, bytes: saved.bytes, results_sha256: bundle.results.sha256, model_sha256: bundle.model.sha256, bundle_sha256: bundle.bundle_sha256 } };
  },
};

/** The bundle read and checked whole before anything of it is used. */
function checkedBundle(text: string): Bundle {
  let b: Bundle;
  try { b = JSON.parse(text) as Bundle; } catch { throw new ToolRefusal('The file is not valid JSON: it is not a Stabileo bundle, or it is damaged.'); }
  if (!b || typeof b !== 'object' || b.format !== BUNDLE_FORMAT) throw new ToolRefusal(`That is not a Stabileo bundle (format ${BUNDLE_FORMAT}).`);
  if (!b.model || !b.model.snapshot || typeof b.model.snapshot !== 'object' || typeof b.model.sha256 !== 'string' || !b.results || typeof b.results.sha256 !== 'string' || !b.results.summary || typeof b.bundle_sha256 !== 'string' || !b.analysis || typeof b.analysis.self_weight !== 'boolean' || !['rightHand', 'leftHand'].includes(b.analysis.axis_convention)) {
    throw new ToolRefusal('The bundle is incomplete: a part it must carry is missing.');
  }
  if (bundleDigest(b) !== b.bundle_sha256) throw new ToolRefusal('The bundle was changed after it was made: its digest does not match its content. Nothing was restored.');
  if (modelFingerprint(b.model.snapshot) !== b.model.sha256) throw new ToolRefusal('The model in the bundle does not match its SHA-256. Nothing was restored.');
  return b;
}

const replayBundle: McpTool = {
  name: 'replay_bundle',
  title: 'Replay a bundle',
  description: 'Run a reproducibility bundle again (from export_bundle, here or on another machine), from a .json file in the server\'s folder. The bundle\'s digest and the model\'s SHA-256 are checked before anything is restored, and a bundle changed after it was made is refused. Then the model is rebuilt exactly as a new model of the session, solved with the same settings, and the answer says whether the results are bit for bit the same, whether the engine build is the same, and if they differ, how far apart each case and combination is.',
  inputSchema: { type: 'object', properties: { file: { type: 'string', description: 'File name ending in .json, in the server\'s folder' } }, required: ['file'] },
  ui: true,
  run: async (args, ws) => {
    const { bytes, shown } = await readInRoot(args.file, ['.json']);
    const b = checkedBundle(new TextDecoder().decode(bytes));
    const before = ws.current;
    let m: StoredModel | null = null;
    let now!: string;
    let summary!: ReturnType<typeof resultsSummary>;
    try {
      m = ws.create(`${b.model.name} (replay)`, { tool: 'replay_bundle', args: { file: shown } }, () => modelStore.restore(JSON.parse(JSON.stringify(b.model.snapshot))));
      m.selfWeight = b.analysis.self_weight;
      m.selfWeightCase = typeof b.analysis.self_weight_case === 'number' ? b.analysis.self_weight_case : null;
      m.axes = b.analysis.axis_convention === 'leftHand' ? 'leftHand' : 'rightHand';
      m.acceptedSimplifications = Array.isArray(b.analysis.simplifications_accepted) ? b.analysis.simplifications_accepted.filter((x): x is string => typeof x === 'string') : [];
      await ws.solved(m);
      now = digest(canonicalResults());
      summary = resultsSummary();
    } catch (e) {
      if (m) ws.remove(m.id);
      ws.current = before && ws.models.has(before) ? before : ws.current;
      throw new ToolRefusal(`The bundle's model could not be solved again, and the session is as it was: ${e instanceof Error ? e.message : String(e)}`);
    }
    const engine = buildIdentity();
    const differences: Array<Record<string, unknown>> = [];
    if (now !== b.results.sha256) {
      for (const kind of ['cases', 'combinations'] as const) {
        for (const c of summary[kind]) {
          const was = b.results.summary[kind].find((x) => x.id === c.id);
          if (!was) { differences.push({ [kind === 'cases' ? 'case' : 'combination']: c.name, note: 'not in the bundle' }); continue; }
          differences.push({ [kind === 'cases' ? 'case' : 'combination']: c.name, largest_displacement_mm: [was.largest_displacement?.total_mm ?? null, c.largest_displacement?.total_mm ?? null], reactions_fz_kN: [was.reactions_sum_kN.fz, c.reactions_sum_kN.fz], valid: [was.valid ?? true, c.valid] });
        }
      }
    }
    const invalid = [...summary.cases, ...summary.combinations].filter((x) => !x.valid).map((x) => x.name);
    return built(m!, {
      from: shown, integrity: 'bundle digest and model SHA-256 checked',
      identical: now === b.results.sha256, results_sha256: { bundle: b.results.sha256, now },
      same_engine_build: engine.wasmHash === b.engine?.wasmHash, engine: { bundle: b.engine?.engineVersion ?? null, now: engine.engineVersion }, server: { bundle: b.stabileo_mcp, now: SERVER_VERSION },
      ...(differences.length ? { differences } : {}),
      ...(invalid.length ? { not_an_equilibrium: invalid, warning: 'Some results did not converge: being reproduced does not make them a solution.' } : {}),
      digests: DIGESTS,
    });
  },
};

export function trustToolset(): McpTool[] {
  return [verify, exportBundle, replayBundle];
}
