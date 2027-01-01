/** Analyses and their results: the static solve, member and node results, modal, buckling, P-Delta, the model check and the parametric sweep. */
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { centerlineInput, meshedCenterlineInput, meshedDynamicInput } from '../store/dynamic-input';
import { solveModal3D, solveBuckling3D, solvePDelta3D } from '../engine/wasm-solver';
import { withLoadSource, loadSourceRefusal, type LoadSource } from '../engine/advanced-load-source';
import { onMembers } from '../engine/eigen-mesh';
import { eigenDivisionsOf } from '../engine/analysis-settings';
import { frequencyInterval, modalCutoffHz, modeEnclosureOf } from '../engine/certificate-read';
import type { ModalCertificate } from '../engine/certificate-types';
import { knownIssueResultDisposition } from '../engine/known-issues';
import { eigenRefusalText } from '../engine/finite-spectrum-warning';
import { t } from '../i18n';
import { certifyJobOf } from '../engine/certify-tags';
import { runCertifyJob } from '../engine/certify-jobs';
import { amplification } from '../engine/pdelta-amplification';
import { modalUntilMass } from '../engine/dynamics/requests';
import { errorText } from '../utils/error-text';
import type { AnalysisResults3D, Displacement3D, SolverInput3D } from '../engine/types-3d';
import { findings, KINDS, memberDeflections, memberExtremes, structureWeightKg, resultsFor, resultsSummary, summaryAnswer, FULL_UP_TO, verificationOf } from './results';
import { evaluateDiagramAt } from '../engine/diagrams-3d';
import { diagramEvidence, displacementEvidence, memberForceEvidence, reactionEvidence } from './evidence';
import { resultsStore } from '../store/results.svelte';
import { validityFields, validityOf } from './validity';
import { modelView, modesView, resultsView, VIEW_FORMAT, type ModelView } from './view';
import { casesOfCombination } from './figures';
import { ToolRefusal } from './refusal';
import type { StoredModel, Workspace } from './workspace';
import { mechanismOfModel } from './mechanism';
import { caseIdOf, loadedCases, noResult, scopeLabel, scopeName, scopeOf, type Scope } from './scope';
import { GENERATOR_KINDS, placeGenerated, type GeneratorKind } from './generators';
import { dropUntouchedDefaults, selfWeightNote, selfWeightPlan } from './answers';
import { massFactors, nodeMasses as nodeMassesOf } from './seismic-input';
import { requireLoadedAnalysable } from './fidelity';
import { modeCharacter } from './mode-curves';
import type { Subdivision } from '../model/edit/analysis-subdivision';
import { MODEL_ARG, sig, type McpTool, type ToolOutput } from './tool';
import { withUnits } from './units';

/** The engine answers a certify call as `{ certificate }`, beside what it certified. */
const unwrap = (raw: any) => (raw && typeof raw === 'object' && 'certificate' in raw ? raw.certificate : raw);

const SELF_WEIGHT_ARG = { type: 'boolean', description: 'Add self-weight, in the first dead-load (D) case (else the first case), as the app\'s Solve does. Default: as the model was last solved (true for a new model)' } as const;

const SCOPE_ARGS = {
  case: { type: 'string', description: 'Load case by id, name or type' },
  combination: { type: 'string', description: 'Combination by id or name (instead of case)' },
} as const;

const solve: McpTool = {
  name: 'solve',
  title: 'Solve (linear static)',
  description: 'Linear static analysis of every load case and combination of a model, as the app\'s Solve does. Answers, for each, the largest displacement at a node and, when larger, between nodes along a member (a beam needs no node at mid-span for its deflection), the reactions\' sum, the governing internal forces with their member, whether tension-only members converged, and verification: "certified" when the engine proved a bound on that result\'s error, otherwise not_certified, pending or not_computed with the reason. Also the errors and warnings the app\'s Diagnostics lists. The answer names the case that carries the self-weight; P-Delta and buckling use the same.',
  inputSchema: { type: 'object', properties: { model: MODEL_ARG, self_weight: { type: 'boolean', description: 'Add self-weight from the materials\' unit weight, in the first dead-load (D) case (else the first case), as the app\'s Solve does. Default: as last solved (true for a new model)' }, detail: { type: 'string', enum: ['compact', 'full'], description: `One line per result, or every number with the bound proved on its error. Default: full up to ${FULL_UP_TO} results, compact beyond` } } },
  ui: true,
  annotations: { readOnlyHint: true, idempotentHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    await ws.withSelfWeight(m, args.self_weight, () => ws.solved(m));
    const summary = resultsSummary();
    const prefer = summary.combinations.length > 1 ? 'env' : summary.combinations[0] ? `k${summary.combinations[0].id}` : undefined;
    return {
      data: { model: m.id, revision: m.revision, ...selfWeightNote(m.selfWeight), ...(ws.solveNotes.length ? { solve_notes: ws.solveNotes } : {}), ...summaryAnswer(summary as Parameters<typeof summaryAnswer>[0], args.detail as string | undefined), findings: findings(), code_checks: 'none: this version analyses, it does not check members, connections or foundations against a design code' },
      view: modelView(m.id, m.name, { results: true, prefer }),
    };
  },
};

async function scoped(args: Record<string, unknown>, ws: Workspace, read: (r: AnalysisResults3D, scope: Scope) => unknown) {
  const m = ws.use(args.model);
  await ws.solved(m);
  const scope = scopeOf(args, m.selfWeight);
  const r = resultsFor(scope);
  if (!r) throw new ToolRefusal(noResult(scope));
  const empty = scope.kind === 'case' && !loadedCases(m.selfWeight).includes(scope.id);
  return { data: { model: m.id, revision: m.revision, result_of: scopeName(scope), ...selfWeightNote(m.selfWeight), ...(ws.solveNotes.length ? { solve_notes: ws.solveNotes } : {}), ...validityFields(validityOf(r)), ...(empty ? { note: 'This case carries no load: every value of it is zero.' } : {}), verification: verificationOf(scope), result: read(r, scope) } };
}

const evid = (e: ReturnType<typeof reactionEvidence>) => (e.status === 'certified' ? { status: e.status, certificate: e.certificate, bound: e.bound, unit: e.unit } : { status: e.status, reason: e.reason });

const MAX_LIST = 100;

const MEMBER_SIGNS = 'Member local axes (x from node I to J). N positive in tension. My about local y, Mz about local z, right-handed: a simply supported beam under gravity has My positive here. The app\'s figures and 3D diagrams write bending moments with the opposite sign (the same beam reads "My -54.0 kN·m" there) and draw each diagram on the side in tension.';

const ENVELOPE_ARG = { type: 'boolean', description: 'Instead of one case or combination: over every combination, the largest and smallest of each value and the combination that gives it (the envelope a design reads)' } as const;

/** Every valid combination's results, named, with whether each is certified: what an envelope is taken over. */
async function combinationResults(args: Record<string, unknown>, ws: Workspace) {
  const m = ws.use(args.model);
  await ws.solved(m);
  if (args.case !== undefined || args.combination !== undefined) throw new ToolRefusal('Give envelope or a case or combination, not both.');
  const list = [...resultsStore.perCombo3D].map(([id, r]) => ({ id, name: modelStore.combinations.find((c) => c.id === id)?.name ?? `combination ${id}`, r: r as AnalysisResults3D }));
  if (!list.length) throw new ToolRefusal('The model has no combinations: an envelope is taken over combinations.', 'set_combinations makes them.');
  const valid = list.filter((x) => validityOf(x.r).valid);
  const left = list.filter((x) => !validityOf(x.r).valid).map((x) => x.name);
  if (!valid.length) throw new ToolRefusal(`No combination of the model is an equilibrium of it (${left.join(', ')}): there is no envelope.`, 'Ask for one of them by name to see why.');
  return { m, combos: valid.map((x) => ({ ...x, certified: verificationOf({ kind: 'combo', id: x.id }).status === 'certified' })), left };
}

type Extreme = { value: number; combination: string; certified: boolean };
function keep(store: Record<string, { max?: Extreme; min?: Extreme }>, key: string, value: number, combination: string, certified: boolean) {
  const e = (store[key] ??= {});
  if (!e.max || value > e.max.value) e.max = { value: sig(value), combination, certified };
  if (!e.min || value < e.min.value) e.min = { value: sig(value), combination, certified };
}

const memberResults: McpTool = {
  name: 'member_results',
  title: 'Internal forces of members',
  description: `Internal forces of given members in one load case or combination, named by the caller (asked for when the model has several), or with envelope true over every combination, each extreme with the combination that gives it: the extremes along each member (N, Vy, Vz, T, My, Mz in kN and kN·m; tension positive; moments in the member\'s local axes, which the app\'s figures write with the opposite sign), the end values, the forces at positions asked for (at_m), and the deflection along it (its largest movement and its largest deflection from the chord between its ends, in mm, with where, and the length over that deflection, L/δ). At most ${MAX_LIST} members a call. Solves the model first if needed.`,
  inputSchema: {
    type: 'object',
    properties: { model: MODEL_ARG, members: { type: 'array', items: { type: 'integer' }, maxItems: MAX_LIST, description: 'Member ids' }, ...SCOPE_ARGS, envelope: ENVELOPE_ARG, at_m: { type: 'array', items: { type: 'number' }, maxItems: 50, description: 'Positions along each member, m from node I, where to give the forces too (a hand check at a section)' } },
    required: ['members'],
  },
  annotations: { readOnlyHint: true },
  run: async (args, ws) => args.envelope === true ? memberEnvelope(args, ws) : scoped(args, ws, (r, scope) => {
    const want = (args.members as number[] | undefined) ?? [];
    if (want.length > MAX_LIST) throw new ToolRefusal(`At most ${MAX_LIST} members a call; ${want.length} were asked for.`);
    const ids = new Set(want);
    const found = r.elementForces.filter((ef) => ids.has(ef.elementId));
    const missing = want.filter((id) => !found.some((f) => f.elementId === id));
    if (!found.length) throw new ToolRefusal('None of those members is in the model.', 'get_model with part "members" lists them.');
    const bent = memberDeflections(r, ids);
    const at = ((args.at_m as unknown[] | undefined) ?? []).map((x) => Number(x));
    if (at.some((x) => !Number.isFinite(x) || x < 0)) throw new ToolRefusal('at_m: positions are distances from node I, in m, 0 or more.');
    return {
      sign_convention: MEMBER_SIGNS,
      members: found.map((ef) => {
        const extremeBounds = diagramEvidence(scope, ef.elementId);
        const endBound = memberForceEvidence(scope, ef.elementId, 'N', 'start');
        return {
          member: ef.elementId, length_m: sig(ef.length), extremes: memberExtremes(ef),
          ...(bent.has(ef.elementId) ? { deflection: bent.get(ef.elementId) } : {}),
          ...(at.length ? { at: at.map((x) => atPosition(ef, x)) } : {}),
          extremes_evidence: extremeBounds ? { status: 'certified', certificate: 'diagram_extreme', bounds: extremeBounds } : evid(memberForceEvidence(scope, ef.elementId, 'N', 'absmax')),
          ends: { N_kN: [ef.nStart, ef.nEnd].map(sig), Vy_kN: [ef.vyStart, ef.vyEnd].map(sig), Vz_kN: [ef.vzStart, ef.vzEnd].map(sig), T_kNm: [ef.mxStart, ef.mxEnd].map(sig), My_kNm: [ef.myStart, ef.myEnd].map(sig), Mz_kNm: [ef.mzStart, ef.mzEnd].map(sig) },
          ends_evidence: endBound.status === 'certified'
            ? { status: 'certified', certificate: 'member_end_force', bounds: Object.fromEntries(['N', 'Vy', 'Vz', 'T', 'My', 'Mz'].map((c) => [`${c}_${['T', 'My', 'Mz'].includes(c) ? 'kNm' : 'kN'}`, memberForceEvidence(scope, ef.elementId, c, 'start').bound ?? null])) }
            : evid(endBound),
        };
      }),
      ...(missing.length ? { not_in_model: missing } : {}),
    };
  }),
};

const nodeResults: McpTool = {
  name: 'node_results',
  title: 'Displacements and reactions',
  description: `Displacements (mm, mrad) of given nodes, and the reactions (kN, kN·m) of the supported ones, in one load case or combination named by the caller, or with envelope true their largest and smallest over every combination, each with the combination that gives it. At most ${MAX_LIST} nodes a call; with supported true, every support's reaction instead. Solves the model first if needed.`,
  inputSchema: {
    type: 'object',
    properties: { model: MODEL_ARG, nodes: { type: 'array', items: { type: 'integer' }, maxItems: MAX_LIST }, supported: { type: 'boolean', description: 'Every supported node (at most 500)' }, ...SCOPE_ARGS, envelope: ENVELOPE_ARG },
  },
  annotations: { readOnlyHint: true },
  run: async (args, ws) => args.envelope === true ? nodeEnvelope(args, ws) : scoped(args, ws, (r, scope) => {
    const supportedNodes = new Set([...modelStore.supports.values()].map((s) => s.nodeId));
    const want = args.supported === true ? [...supportedNodes].slice(0, 500) : ((args.nodes as number[] | undefined) ?? []);
    if (!want.length) throw new ToolRefusal('Give nodes, or supported: true.');
    if (args.supported !== true && want.length > MAX_LIST) throw new ToolRefusal(`At most ${MAX_LIST} nodes a call; ${want.length} were asked for.`);
    const missing = want.filter((id) => !modelStore.nodes.has(id));
    if (missing.length === want.length) throw new ToolRefusal('None of those nodes is in the model.', 'get_model with part "nodes" lists them.');
    const ids = new Set(want);
    const k = (v: number) => sig(v * 1000);
    return {
      ...notAll(args.supported === true, supportedNodes.size, missing),
      displacements: r.displacements.filter((d) => ids.has(d.nodeId)).map((d) => ({ node: d.nodeId, ux_mm: k(d.ux), uy_mm: k(d.uy), uz_mm: k(d.uz), rx_mrad: k(d.rx), ry_mrad: k(d.ry), rz_mrad: k(d.rz) })),
      displacements_evidence: { translations: evid(displacementEvidence(scope, false)), rotations: evid(displacementEvidence(scope, true)) },
      reactions: r.reactions.filter((x) => ids.has(x.nodeId)).map((x) => {
        const e = reactionEvidence(scope, x.nodeId, 'fx');
        return {
          node: x.nodeId, fx_kN: sig(x.fx), fy_kN: sig(x.fy), fz_kN: sig(x.fz), mx_kNm: sig(x.mx), my_kNm: sig(x.my), mz_kNm: sig(x.mz),
          evidence: e.status === 'certified'
            ? { status: 'certified', certificate: 'reaction', bounds: Object.fromEntries((['fx', 'fy', 'fz', 'mx', 'my', 'mz'] as const).map((c) => [`${c}_${c.startsWith('m') ? 'kNm' : 'kN'}`, reactionEvidence(scope, x.nodeId, c).bound ?? null])) }
            : evid(e),
        };
      }),
    };
  }),
};

/** A member's forces at a distance from node I, as its diagrams give them; past its end, refused. */
function atPosition(ef: AnalysisResults3D['elementForces'][number], x: number) {
  if (x > ef.length + 1e-9) throw new ToolRefusal(`at_m ${x} is past member ${ef.elementId}'s length (${sig(ef.length)} m).`);
  const t = Math.min(1, x / ef.length);
  return { at_m: sig(x), ...Object.fromEntries(KINDS.map(([kind, key]) => [key, sig(evaluateDiagramAt(ef, kind, t))])) };
}

async function memberEnvelope(args: Record<string, unknown>, ws: Workspace) {
  const want = (args.members as number[] | undefined) ?? [];
  if (!want.length) throw new ToolRefusal('Give members (ids).');
  if (want.length > MAX_LIST) throw new ToolRefusal(`At most ${MAX_LIST} members a call; ${want.length} were asked for.`);
  const { m, combos, left } = await combinationResults(args, ws);
  const ids = new Set(want.filter((id) => modelStore.elements.has(id)));
  if (!ids.size) throw new ToolRefusal('None of those members is in the model.', 'get_model with part "members" lists them.');
  type Bent = { from_chord_mm: number; largest_mm: number; length_over_deflection: number | null; combination: string };
  const members = new Map<number, { forces: Record<string, { max?: Extreme; min?: Extreme }>; deflection?: Bent }>();
  for (const c of combos) {
    const bent = memberDeflections(c.r, ids);
    for (const ef of c.r.elementForces) {
      if (!ids.has(ef.elementId)) continue;
      const entry = members.get(ef.elementId) ?? { forces: {} };
      for (const [key, x] of Object.entries(memberExtremes(ef))) { keep(entry.forces, key, x.max, c.name, c.certified); keep(entry.forces, key, x.min, c.name, c.certified); }
      const d = bent.get(ef.elementId);
      if (d && (!entry.deflection || d.from_chord_mm > entry.deflection.from_chord_mm)) entry.deflection = { from_chord_mm: d.from_chord_mm, largest_mm: d.largest_mm, length_over_deflection: d.length_over_deflection, combination: c.name };
      members.set(ef.elementId, entry);
    }
  }
  return {
    data: {
      model: m.id, revision: m.revision, envelope_of: combos.map((c) => c.name), ...selfWeightNote(m.selfWeight), ...(left.length ? { left_out: left, left_out_reason: 'not an equilibrium of the model (no convergence)' } : {}),
      ...(want.length > ids.size ? { not_in_model: want.filter((id) => !ids.has(id)) } : {}),
      sign_convention: MEMBER_SIGNS,
      members: [...members].map(([id, e]) => ({ member: id, extremes: e.forces, ...(e.deflection ? { largest_deflection_from_chord: e.deflection } : {}) })),
      reading: 'max and min of each force over the combinations, each with the combination that gives it and whether that combination\'s result is certified; the extremes along each member, not only at its ends',
    },
  };
}

/** What an answer about nodes says when it does not cover all that was asked. */
function notAll(supported: boolean, total: number, missing: number[]) {
  return { ...(supported && total > 500 ? { incomplete: `the first 500 of ${total} supports; ask for the others by node` } : {}), ...(missing.length ? { not_in_model: missing } : {}) };
}

async function nodeEnvelope(args: Record<string, unknown>, ws: Workspace) {
  const { m, combos, left } = await combinationResults(args, ws);
  const supported = new Set([...modelStore.supports.values()].map((s) => s.nodeId));
  const want = args.supported === true ? [...supported].slice(0, 500) : ((args.nodes as number[] | undefined) ?? []);
  if (!want.length) throw new ToolRefusal('Give nodes, or supported: true.');
  if (args.supported !== true && want.length > MAX_LIST) throw new ToolRefusal(`At most ${MAX_LIST} nodes a call; ${want.length} were asked for.`);
  const missing = want.filter((id) => !modelStore.nodes.has(id));
  if (missing.length === want.length) throw new ToolRefusal('None of those nodes is in the model.', 'get_model with part "nodes" lists them.');
  const ids = new Set(want);
  const reactions = new Map<number, Record<string, { max?: Extreme; min?: Extreme }>>();
  const moves = new Map<number, Record<string, { max?: Extreme; min?: Extreme }>>();
  for (const c of combos) {
    for (const x of c.r.reactions) {
      if (!ids.has(x.nodeId)) continue;
      const e = reactions.get(x.nodeId) ?? {};
      for (const k of ['fx', 'fy', 'fz', 'mx', 'my', 'mz'] as const) keep(e, `${k}_${k.startsWith('m') ? 'kNm' : 'kN'}`, x[k], c.name, c.certified);
      reactions.set(x.nodeId, e);
    }
    for (const d of c.r.displacements) {
      if (!ids.has(d.nodeId)) continue;
      const e = moves.get(d.nodeId) ?? {};
      for (const k of ['ux', 'uy', 'uz'] as const) keep(e, `${k}_mm`, d[k] * 1000, c.name, c.certified);
      moves.set(d.nodeId, e);
    }
  }
  return {
    data: {
      model: m.id, revision: m.revision, envelope_of: combos.map((c) => c.name), ...selfWeightNote(m.selfWeight), ...(left.length ? { left_out: left, left_out_reason: 'not an equilibrium of the model (no convergence)' } : {}),
      ...notAll(args.supported === true, supported.size, missing),
      reactions: [...reactions].map(([node, e]) => ({ node, ...e })),
      displacements: [...moves].filter(([n]) => args.supported !== true || !supported.has(n)).map(([node, e]) => ({ node, ...e })),
      reading: 'max and min of each reaction (the force the support exerts on the structure, global axes) and displacement over the combinations, each with the combination that gives it and whether its result is certified',
    },
  };
}

const MAX_MODES = 60;

function largestVertical(x: { largest_vertical_mm?: { uz_mm: number } | null; largest_vertical_between_nodes?: { uz_mm: number } }): number | null {
  const atNode = x.largest_vertical_mm?.uz_mm ?? null;
  const between = x.largest_vertical_between_nodes?.uz_mm ?? null;
  if (between === null) return atNode;
  return atNode === null || Math.abs(between) > Math.abs(atNode) ? between : atNode;
}


/** Where a mode moves its mass: a direction above 1 %, or local (a member or joint on its own). */
function dominant(m: Record<string, number>): 'x' | 'y' | 'z' | 'local' {
  const r = { x: m.massRatioX ?? 0, y: m.massRatioY ?? 0, z: m.massRatioZ ?? 0 };
  const best = (Object.entries(r) as Array<['x' | 'y' | 'z', number]>).reduce((a, b) => (b[1] > a[1] ? b : a));
  return best[1] < 0.01 ? 'local' : best[0];
}

/** The modal analysis of the loaded model, with the project's own mass source, else its dead-load cases (or the cases given) as mass; the model's is left as it was. */
export async function runModal(m: StoredModel, want: number, massFrom?: Record<string, number>, untilMass = false, nodeMasses?: Array<{ node: number; t: number }>): Promise<ToolOutput & { data: any; raw: Map<number, { hz: number; enclosure: { lo: number; hi: number | null } | null }> }> {
  requireLoadedAnalysable(m);
  const factors = massFrom
    ? massFactors(massFrom, caseIdOf)
    : modelStore.model.loadCases.filter((c) => c.type === 'D').map((c) => ({ caseId: c.id, factor: 1 }));
  const kept = modelStore.model.massSource;
  const points = nodeMassesOf(nodeMasses);
  const project = !massFrom && !!kept;
  modelStore.model.massSource = project
    ? { ...kept, ...(points.length ? { points: [...(kept.points ?? []), ...points] } : {}) }
    : { kind: 'custom', factors, ...(points.length ? { points } : {}) };
  let run: ReturnType<typeof modalUntilMass<{ modes: Array<Record<string, any>>; totalMass?: number }>>;
  let insideModal: unknown = null;
  let meshedSub: Subdivision | null = null;
  let constrained = false;
  let addedMass: Array<[number, number]> = [], pointMass = 0;
  let left: { nodal: number; upward: number } = { nodal: 0, upward: 0 };
  try {
    const { input, densities, sub, report } = meshedDynamicInput();
    left = { nodal: sig(report.excludedNodalKN), upward: sig(report.excludedUpwardKN) };
    addedMass = [...report.addedT];
    pointMass = report.pointT;
    constrained = (input.constraints?.length ?? 0) > 0;
    meshedSub = sub;
    const solveN = (n: number) => { const r = solveModal3D(input, densities, n); insideModal = r; return onMembers(r, sub) as { modes: Array<Record<string, any>>; totalMass?: number } | string; };
    run = untilMass && !constrained
      ? modalUntilMass(solveN, Math.max(want, 12), 0.9, MAX_MODES, ['x', 'y'])
      : modalUntilMass(solveN, Math.max(want, 12), 0, Math.max(want, 12), []);
  } finally {
    modelStore.model.massSource = kept;
  }
  if (typeof run.result === 'string') throw new ToolRefusal(eigenRefusalText(errorText(run.result, 'modal failed'), t));
  refuseKnownIssues(run.result, 'modal');
  const res = run.result;
  const caseName = (id: number) => modelStore.model.loadCases.find((c) => c.id === id)?.name ?? String(id);
  const massSource = [
    ...(project ? ['the project\'s own mass source', ...addedMass.map(([id, tonnes]) => `${caseName(id)}: ${sig(tonnes)} t`)] : factors.map((f) => `${caseName(f.caseId)} × ${f.factor}`)),
    ...(pointMass > 0 ? [`masses at nodes: ${sig(pointMass)} t`] : []),
  ];
  const job = certifyJobOf(res);
  let cert: ModalCertificate | null = null;
  let verification: Record<string, unknown> = { status: 'not_computed', reason: 'the engine gave no certificate job for this modal result' };
  if (job) {
    try {
      cert = unwrap(await runCertifyJob(job)) as ModalCertificate;
      if (cert.status === 'certified') {
        const cutoff = modalCutoffHz(cert);
        verification = {
          status: 'certified', certificate: 'frequency_enclosure',
          covers: 'each mode listed with enclosure_hz: its exact frequency lies in that interval',
          completeness: cutoff === null
            ? { certified: false, reason: cert.countFailure ?? 'the engine could not prove that no mode was missed' }
            : { certified: true, no_mode_missed_below_hz: cutoff },
        };
      } else verification = { status: 'not_certified', reason: (cert as { reason?: string }).reason ?? 'not certified' };
    } catch (e) { verification = { status: 'not_certified', reason: errorText(e, 'error') }; }
  }
  const r4 = (v: number | undefined) => sig(v ?? 0);
  const all = res.modes.map((mode, i) => {
    const enc = modeEnclosureOf(cert, mode.frequency);
    const iv = enc ? frequencyInterval(enc) : null;
    return {
      mode: i + 1, frequency_hz: r4(mode.frequency), period_s: r4(mode.period), dominant: dominant(mode),
      mass_ratio_x: r4(mode.massRatioX), mass_ratio_y: r4(mode.massRatioY), mass_ratio_z: r4(mode.massRatioZ),
      ...(iv ? { enclosure_hz: [iv.lo, iv.hi] } : cert?.status === 'certified' ? { enclosure_hz: null } : {}),
    };
  });
  const raw = new Map(res.modes.map((mode, i) => [i + 1, { hz: mode.frequency as number, enclosure: (() => { const e = modeEnclosureOf(cert, mode.frequency); return e ? frequencyInterval(e) : null; })() }]));
  const global = all.filter((g) => g.dominant !== 'local');
  const first = Object.fromEntries((['x', 'y', 'z'] as const).map((d) => {
    const g = global.find((x) => x.dominant === d);
    return [d, g ? { mode: g.mode, frequency_hz: g.frequency_hz } : null];
  }));
  const shown = global.slice(0, want);
  const insideModes = (insideModal as { modes?: Array<{ displacements: Displacement3D[] }> } | null)?.modes ?? [];
  const view = modesView(modelView(m.id, m.name), 'modal', shown.map((g) => ({
    n: g.mode, label: `${g.frequency_hz} Hz`, value: g.frequency_hz, dir: g.dominant, displacements: res.modes[g.mode - 1]!.displacements as Displacement3D[],
    ...(insideModes[g.mode - 1] && meshedSub ? { meshed: { displacements: insideModes[g.mode - 1]!.displacements, sub: meshedSub } } : {}),
  })), { verified: verification.status === 'certified' ? true : verification.status === 'not_certified' ? false : null });
  return {
    raw,
    data: {
      model: m.id, revision: m.revision, total_mass_t: r4(res.totalMass), mass_source: ['members by density', ...massSource], modes_computed: all.length,
      local_modes_left_out: all.length - global.length, mass_captured: { x: r4(run.x), y: r4(run.y), z: r4(run.z) },
      ...(untilMass ? { mass_target: constrained ? 'not run: participation is not reliable with constraints' : run.reached ? '90 % in X and Y reached' : `90 % in X and Y not reached in ${MAX_MODES} modes` } : {}),
      first_global_mode: first, global_modes: shown, verification,
      eigen_divisions_per_member: eigenDivisionsOf(modelStore.model.analysis),
      ...(left.nodal > 0 || left.upward > 0 ? { mass_left_out: { ...(left.nodal > 0 ? { nodal_loads_kN: left.nodal } : {}), ...(left.upward > 0 ? { upward_loads_kN: left.upward } : {}), reading: 'Weight of those cases that is not in the mass: point loads on nodes have no member to carry their mass, and loads upward are no weight. If it is real mass, the frequencies here are too high: give it in node_masses, or put the load on the members.' } } : {}),
      ...(constrained ? { note: 'The model has constraints: mass participation ratios are not reliable with them.' } : {}),
      limitation: 'Each member is cut into the project\'s eigen divisions, as the app\'s modal analysis does.',
    },
    view,
  };
}

const modal: McpTool = {
  name: 'modal',
  title: 'Natural frequencies (modal)',
  description: `Natural frequencies and modes, as the app's modal analysis computes them: the mass of the members (their density) and of the loads of the cases given (default: the dead-load cases at factor 1), each member cut into the project's eigen divisions. Computes at least 12 modes (or the number asked for), or with until_mass adds modes until 90 % of the mass moves in X and in Y (at most ${MAX_MODES}), as the app's automatic option does. The local modes (a member or joint on its own) are counted and left out. Answers the global modes with frequency, period, dominant direction and mass participation, the mass captured, the first global mode in each direction, and the engine's certificate.`,
  inputSchema: {
    type: 'object',
    properties: {
      model: MODEL_ARG,
      modes: { type: 'integer', description: 'How many global modes to report, 1 to 30. Default 6' },
      until_mass: { type: 'boolean', description: 'Add modes until 90 % of the mass moves in X and Y. Slower on large models. Default false' },
      mass_from_cases: { type: 'object', additionalProperties: { type: 'number' }, description: 'Load cases whose loads count as mass, with a factor, by id, name or type: {"D": 1, "L": 0.25}. Default: the mass source the project states, else the dead-load cases at 1. Members always weigh by their density; loads on nodes do not count (use node_masses)' },
      node_masses: { type: 'array', items: { type: 'object', properties: { node: { type: 'integer' }, t: { type: 'number', description: 'Tonnes, above zero' } }, required: ['node', 't'] }, description: 'Masses at nodes (equipment, a tank, a floor lumped at its joints), beside those of the cases' },
    },
  },
  ui: true,
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    return runModal(m, Math.min(30, Math.max(1, Math.round(Number(args.modes ?? 6)))), args.mass_from_cases as Record<string, number> | undefined, args.until_mass === true, args.node_masses as Array<{ node: number; t: number }> | undefined);
  },
};

const sourceOf = (scope: Scope): LoadSource => (scope.kind === 'case' ? `case:${scope.id}` : `combo:${scope.id}`);

/** The input of the app's advanced analyses with the loads of one case or combination, as its Load source picks them; refused as the app refuses. */
function sourced(m: StoredModel, scope: Scope, input: SolverInput3D): SolverInput3D {
  const model = { ...(modelStore.model as object), analysis: selfWeightPlan(m.selfWeight).analysis } as never;
  const refusal = loadSourceRefusal(model, sourceOf(scope));
  if (refusal) throw new ToolRefusal(`${scopeName(scope)}: ${t(refusal)}`);
  const out = withLoadSource(model, input, sourceOf(scope), m.selfWeight, uiStore.axisConvention3D === 'leftHand');
  if (!out.loads.length) throw new ToolRefusal(`${scopeName(scope)} carries no load: there is nothing to analyse.`);
  return out;
}

function withLoadSourceMeshed(m: StoredModel, scope: Scope, meshed: ReturnType<typeof meshedCenterlineInput>): SolverInput3D {
  const model = { ...(modelStore.model as object), ...meshed.sub.model, analysis: selfWeightPlan(m.selfWeight).analysis } as never;
  const refusal = loadSourceRefusal(model, sourceOf(scope));
  if (refusal) throw new ToolRefusal(`${scopeName(scope)}: ${t(refusal)}`);
  const out = withLoadSource(model, meshed.input, sourceOf(scope), m.selfWeight, uiStore.axisConvention3D === 'leftHand');
  if (!out.loads.length) throw new ToolRefusal(`${scopeName(scope)} carries no load: there is nothing to analyse.`);
  return out;
}

/** A result the engine flagged as a known issue is refused, as the app refuses it. */
function refuseKnownIssues(res: unknown, what: string): void {
  const d = knownIssueResultDisposition(res);
  if (d.refused) throw new ToolRefusal(`The engine refused this ${what} result: ${d.messages.join(' ')}`);
}

const STATE_REQUIRED = 'Buckling and second order depend on the loads that act together. Name the load case or the combination (the factored loads of the limit state you check); combinations are made with set_combinations.';

export function runBuckling(m: StoredModel, scope: Scope, n: number): ToolOutput & { data: any } {
  requireLoadedAnalysable(m);
  uiStore.includeSelfWeight = m.selfWeight;
  const meshed = meshedCenterlineInput();
  const input = withLoadSourceMeshed(m, scope, meshed);
  let raw: unknown, inside: unknown;
  try { inside = solveBuckling3D(input, n); raw = onMembers(inside, meshed.sub); } catch (e) { throw new ToolRefusal(eigenRefusalText(errorText(e, 'buckling failed'), t)); }
  if (typeof raw === 'string') throw new ToolRefusal(eigenRefusalText(raw, t));
  refuseKnownIssues(raw, 'buckling');
  const res = raw as { modes: Array<{ loadFactor: number; displacements: Displacement3D[] }>; certificate?: any };
  const c = res.certificate;
  const verification = !c ? { status: 'not_computed', reason: 'the engine gave no certificate for this buckling result' }
    : c.status === 'certified' ? {
      status: 'certified', certificate: 'buckling_factor', covers: 'the first load factor only; the others are computed, not certified',
      first_factor_lower: c.lambdaLower, first_factor_upper: c.lambdaUpper,
      reading: c.lambdaUpper === null ? 'stable for every load factor up to first_factor_lower; no upper bound was proved' : 'stable up to first_factor_lower, unstable at first_factor_upper',
    }
      : { status: 'not_certified', reason: c.reason };
  const insideModes = (inside as { modes?: Array<{ displacements: Displacement3D[] }> }).modes ?? [];
  const characters = res.modes.map((_, i) => insideModes[i] ? modeCharacter(insideModes[i]!.displacements, meshed.sub) : 'flexural');
  const view = modesView(modelView(m.id, m.name), 'buckling', res.modes.map((mode, i) => ({ n: i + 1, label: `λ = ${sig(mode.loadFactor)}`, value: mode.loadFactor, character: characters[i], displacements: mode.displacements, ...(insideModes[i] ? { meshed: { displacements: insideModes[i]!.displacements, sub: meshed.sub } } : {}) })), { loads: scopeLabel(scope), verified: verification.status === 'certified' ? true : verification.status === 'not_certified' ? false : null });
  return {
    data: {
      model: m.id, revision: m.revision, loads_of: scopeName(scope), ...selfWeightNote(m.selfWeight), load_factors: res.modes.map((mode) => mode.loadFactor), mode_characters: characters, verification,
      ...(characters[0] !== 'flexural' ? { first_mode_note: 'The first mode twists the members (torsional or flexural-torsional buckling, with the Wagner term and the warping constant the app gives open sections): it can come before the flexural Euler load, and it is a real mode for open sections such as I, H, channels and angles.' } : {}),
      reading: 'A factor λ means the structure buckles under λ times these loads; below 1 it buckles under them.',
      eigen_divisions_per_member: eigenDivisionsOf(modelStore.model.analysis),
      limitation: 'Linear (eigenvalue) buckling on the undeformed geometry, each member cut into the project\'s eigen divisions as the app does.',
    },
    view,
  };
}

const buckling: McpTool = {
  name: 'buckling',
  title: 'Linear buckling',
  description: `Linear buckling of the whole structure under the loads of one load case or combination, which must be named: the load factors at which it buckles (above 1, it buckles under more than those loads), with the engine's certificate of the first one. ${STATE_REQUIRED} Every member is cut into the project's eigen divisions (4 by default), so a lone column needs no dividing for its own buckling.`,
  inputSchema: { type: 'object', properties: { model: MODEL_ARG, ...SCOPE_ARGS, self_weight: SELF_WEIGHT_ARG, modes: { type: 'integer', description: 'How many modes, 1 to 10. Default 4' } } },
  ui: true,
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    if (args.case === undefined && args.combination === undefined) throw new ToolRefusal('Which loads? Buckling needs a load case or a combination.', STATE_REQUIRED);
    return ws.withSelfWeight(m, args.self_weight, () => runBuckling(m, scopeOf(args, m.selfWeight), Math.min(10, Math.max(1, Math.round(Number(args.modes ?? 4))))));
  },
};

export async function runPDelta(m: StoredModel, scope: Scope) {
  requireLoadedAnalysable(m);
  uiStore.includeSelfWeight = m.selfWeight;
  const res = solvePDelta3D(sourced(m, scope, centerlineInput())) as unknown;
  if (typeof res === 'string') throw new ToolRefusal(res);
  refuseKnownIssues(res, 'second-order');
  const r = res as { converged?: boolean; iterations?: number; results?: AnalysisResults3D; linearResults?: AnalysisResults3D; isStable?: boolean | null };
  const amp = r.results ? amplification(r as never) : { b2: Infinity, stable: false };
  const job = certifyJobOf(res);
  let verification: Record<string, unknown> = { status: 'not_computed', reason: 'the engine gave no certificate job for this result' };
  const solved = !!r.converged && amp.stable && r.isStable !== false;
  if (!solved) verification = { status: 'not_computed', reason: 'there is no converged second-order solution to certify' };
  else if (job) {
    try {
      const c = unwrap(await runCertifyJob(job));
      verification = c.status === 'certified'
        ? { status: 'certified', certificate: 'pdelta_fixed_point', displacement_bound_m: c.absBound, stability_certified: c.stabilityMargin !== null, ...(c.stabilityMargin !== null ? { stability_margin: c.stabilityMargin } : { stability_note: 'the fixed point is certified; its stability is not' }) }
        : { status: 'not_certified', reason: c.reason };
    } catch (e) { verification = { status: 'not_certified', reason: errorText(e, 'error') }; }
  }
  const disp = (d: Displacement3D) => Math.hypot(d.ux, d.uy, d.uz);
  const top = r.results?.displacements.length ? r.results.displacements.reduce((a, d) => (disp(d) > disp(a) ? d : a)) : null;
  const topLinear = top && r.linearResults ? r.linearResults.displacements.find((d) => d.nodeId === top.nodeId) : undefined;
  const mm = (d: Displacement3D) => ({ ux_mm: sig(d.ux * 1000), uy_mm: sig(d.uy * 1000), uz_mm: sig(d.uz * 1000), total_mm: sig(disp(d) * 1000) });
  const ok = solved;
  const peakMoment = (res?: AnalysisResults3D) => {
    let best: { member: number; value: number } | null = null;
    for (const ef of res?.elementForces ?? []) {
      const x = memberExtremes(ef);
      for (const v of [x.My_kNm!.max, x.My_kNm!.min, x.Mz_kNm!.max, x.Mz_kNm!.min]) if (!best || Math.abs(v) > Math.abs(best.value)) best = { member: ef.elementId, value: v };
    }
    return best;
  };
  const m2 = ok ? peakMoment(r.results) : null, m1 = ok ? peakMoment(r.linearResults) : null;
  const label = scopeLabel(scope);
  const view = ok && r.results ? resultsView(modelView(m.id, m.name), [
    { key: 'p2', name: `${t('analysisRules.pdelta')} · ${label}`, kind: scope.kind === 'combo' ? 'combination' : 'case', res: r.results, cases: scope.kind === 'combo' ? casesOfCombination(scope.id) : [scope.id], certified: verification.status === 'certified' ? true : verification.status === 'not_certified' ? false : null },
    ...(r.linearResults ? [{ key: 'p1', name: `${t('analysisRules.linear')} · ${label}`, kind: (scope.kind === 'combo' ? 'combination' : 'case') as 'combination' | 'case', res: r.linearResults, cases: scope.kind === 'combo' ? casesOfCombination(scope.id) : [scope.id], certified: null }] : []),
  ], 'p2') : undefined;
  return {
    view,
    largest_moment_kNm: m2 && m1 ? { second_order: { member: m2.member, value: sig(m2.value) }, linear: { member: m1.member, value: sig(m1.value) }, ratio: Math.abs(m1.value) > 1e-12 ? sig(Math.abs(m2.value) / Math.abs(m1.value)) : null } : null,
    model: m.id, revision: m.revision, loads_of: scopeName(scope), ...selfWeightNote(m.selfWeight), converged: solved, iterations: r.iterations ?? 0,
    stable: amp.stable && r.isStable !== false, b2: ok && Number.isFinite(amp.b2) ? sig(amp.b2) : null,
    largest_displacement: ok && top ? { node: top.nodeId, second_order: mm(top), linear: topLinear ? mm(topLinear) : null } : null,
    verification,
    ...(!amp.stable || r.isStable === false ? { warning: 'No second-order equilibrium under these loads: the structure is unstable at this load level. The displacements are not a second-order solution.' } : !r.converged ? { warning: `The iteration did not converge in ${r.iterations ?? 0} iterations: these are the last iteration\'s numbers, not a second-order solution.` } : {}),
    limitation: 'P-Delta (P-Δ) on the member chords; P-δ within a member is not included unless members are divided.',
  };
}

const pdelta: McpTool = {
  name: 'pdelta',
  title: 'Second order (P-Delta)',
  description: `Second-order (P-Delta) analysis under the loads of one load case or combination, which must be named: whether it converges, the sway amplification B2 against the linear solve, the largest displacement and the largest bending moment first and second order (and their ratio), the figures of both, and the engine's certificate (a proven bound on the fixed point). ${STATE_REQUIRED}`,
  inputSchema: { type: 'object', properties: { model: MODEL_ARG, ...SCOPE_ARGS, self_weight: SELF_WEIGHT_ARG } },
  ui: true,
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    if (args.case === undefined && args.combination === undefined) throw new ToolRefusal('Which loads? Second order needs a load case or a combination.', STATE_REQUIRED);
    const { view, ...data } = await ws.withSelfWeight(m, args.self_weight, () => runPDelta(m, scopeOf(args, m.selfWeight)));
    return { data, ...(view ? { view } : {}) };
  },
};

const checkModel: McpTool = {
  name: 'check_model',
  title: 'Check the model',
  description: 'What the app\'s Diagnostics finds in a model: its own checks (supports, connections, sections, loads) and, once solved, the engine\'s review (equilibrium per case, load path, mechanisms, units, suspicious magnitudes), each with severity, code, message and the members or nodes involved. Also the weight. Solves first; when the solve is refused, says why, and for a mechanism lists every movement nothing holds and supports that would hold them. No design code checks in this version.',
  inputSchema: { type: 'object', properties: { model: MODEL_ARG, limit: { type: 'integer', description: 'Findings to list, at most 100. Default 40' } } },
  ui: true,
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    let solveError: string | null = null;
    try { await ws.solved(m); } catch (e) { solveError = e instanceof Error ? e.message : String(e); }
    const mechanism = solveError ? mechanismOfModel() : null;
    const limit = Math.min(100, Math.max(1, Number(args.limit ?? 40)));
    return {
      data: { model: m.id, revision: m.revision, solved: !solveError, ...(solveError ? { solve_refused: solveError, ...(mechanism ? { mechanism } : {}) } : {}), findings: findings(limit), weight_kg: Math.round(structureWeightKg()) },
      view: modelView(m.id, m.name, { results: !solveError }),
    };
  },
};

const MAX_RUNS = 40;

function setPath(obj: Record<string, unknown>, path: string, value: unknown): Record<string, unknown> {
  const [head, ...rest] = path.split('.');
  if (!head || ['__proto__', 'constructor', 'prototype'].includes(head)) throw new ToolRefusal(`"${path}" is not a parameter path.`);
  if (!rest.length) return { ...obj, [head]: value };
  const inner = (obj[head] && typeof obj[head] === 'object' ? obj[head] : {}) as Record<string, unknown>;
  return { ...obj, [head]: setPath(inner, rest.join('.'), value) };
}

const sweep: McpTool = {
  name: 'parametric_sweep',
  title: 'Parametric study',
  description: `Build generate_structure's structure for each value of one or two parameters, load and combine each the same way, and answer a table: members, weight, and per combination the largest displacement and vertical deflection, the largest axial force and moment and whether the result is certified; optionally the first frequencies, and the first buckling factor of one named combination. For "how does the deflection change with the span" or "which depth is lightest". At most ${MAX_RUNS} runs; cancellable between runs.`,
  inputSchema: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: [...GENERATOR_KINDS] },
      params: { type: 'object', description: 'The generator\'s parameters, as for generate_structure' },
      profiles: { type: 'object', additionalProperties: { type: 'string' } },
      vary: { type: 'object', properties: { param: { type: 'string', description: 'Parameter to vary; a dotted path for nested ones, e.g. "truss.depthM"' }, values: { type: 'array', items: { type: 'string' }, description: 'The values, each as text: a number ("12", "12 m") or a word ("pratt")' } }, required: ['param', 'values'] },
      vary_also: { type: 'object', properties: { param: { type: 'string' }, values: { type: 'array', items: { type: 'string' } } }, description: 'A second parameter: every pair is run' },
      loads: { type: 'object', description: 'edit_model arguments applied to every run (member loads by section work across runs; member and node ids change with the geometry)' },
      combinations: { type: 'array', items: { type: 'object' }, description: 'Combinations for every run, as set_combinations takes them' },
      analyses: { type: 'array', items: { type: 'string', enum: ['static', 'modal', 'buckling'] }, description: 'Default ["static"]' },
      buckling_combination: { type: 'string', description: 'The combination buckling is run under (required with buckling)' },
      keep_models: { type: 'boolean', description: 'Keep every run as a model of the session. Default false' },
    },
    required: ['kind', 'vary'],
  },
  ui: true,
  run: async (args, ws, ctx) => {
    const kind = String(args.kind) as GeneratorKind;
    if (!(GENERATOR_KINDS as readonly string[]).includes(kind)) throw new ToolRefusal(`"${kind}" is not a generator.`, `Use one of ${GENERATOR_KINDS.join(', ')}.`);
    const vary = args.vary as { param: string; values: unknown[] };
    const also = args.vary_also as { param: string; values: unknown[] } | undefined;
    if (!vary?.param || !Array.isArray(vary.values) || !vary.values.length) throw new ToolRefusal('vary needs a param and a list of values.');
    const asValue = (param: string, v: unknown) => {
      if (typeof v !== 'string') return v;
      const key = param.split('.').at(-1)!;
      const converted = withUnits({ [key]: v })[key];
      return typeof converted === 'string' && /^\s*-?\d+(?:[.,]\d+)?\s*$/.test(converted) ? Number(converted.replace(',', '.')) : converted;
    };
    vary.values = vary.values.map((v) => asValue(vary.param, v));
    if (also?.param && Array.isArray(also.values)) also.values = also.values.map((v) => asValue(also.param, v));
    const pairs: Array<Record<string, unknown>> = [];
    for (const v of vary.values) {
      if (also?.param && Array.isArray(also.values) && also.values.length) for (const w of also.values) pairs.push({ [vary.param]: v, [also.param]: w });
      else pairs.push({ [vary.param]: v });
    }
    if (pairs.length > MAX_RUNS) throw new ToolRefusal(`${pairs.length} runs asked for; at most ${MAX_RUNS}.`);
    const analyses = new Set((args.analyses as string[] | undefined) ?? ['static']);
    if (analyses.has('buckling') && typeof args.buckling_combination !== 'string') throw new ToolRefusal('Buckling in a sweep needs buckling_combination: the combination whose loads it is run under.');
    const combos = args.combinations as Array<{ name: string; factors: Record<string, number> }> | undefined;
    const rows: Array<Record<string, unknown>> = [];
    const before = ws.current;
    const { callTool } = await import('./registry');
    for (const [k, pair] of pairs.entries()) {
      ctx?.progress?.(k, pairs.length, Object.entries(pair).map(([p, v]) => `${p} = ${v}`).join(', '));
      if (ctx?.signal?.aborted) { rows.push({ ...pair, error: 'cancelled' }); continue; }
      let params = { ...((args.params ?? {}) as Record<string, unknown>) };
      for (const [k, v] of Object.entries(pair)) params = setPath(params, k, v);
      const row: Record<string, unknown> = { ...pair };
      let m: StoredModel | null = null;
      try {
        m = ws.create(`${kind} [${Object.entries(pair).map(([k, v]) => `${k}=${v}`).join(', ')}]`, { tool: 'generate_structure', args: { kind, params } }, () => {
          placeGenerated(kind, params, (args.profiles ?? {}) as Record<string, unknown>);
          dropUntouchedDefaults();
        });
        for (const [tool, a] of [['edit_model', args.loads], ['set_combinations', combos ? { combinations: combos } : undefined]] as const) {
          if (!a) continue;
          const out = await callTool(ws, tool, { ...(a as object), model: m.id }, { nested: true });
          if (out.isError) throw new ToolRefusal(`${tool}: ${out.content[0]!.text}`);
        }
        row.members = modelStore.elements.size;
        row.weight_kg = Math.round(structureWeightKg());
        if (analyses.has('static')) {
          await ws.solved(m);
          const s = resultsSummary();
          const list = s.combinations.length ? s.combinations : s.cases;
          row.results = list.map((x) => ({ name: x.name, largest_displacement_mm: Math.max(x.largest_displacement?.total_mm ?? 0, (x as { largest_displacement_between_nodes?: { total_mm: number } }).largest_displacement_between_nodes?.total_mm ?? 0) || null, vertical_mm: largestVertical(x), max_axial_kN: x.governing_forces.N_kN?.value ?? null, max_moment_kNm: Math.max(Math.abs(x.governing_forces.My_kNm?.value ?? 0), Math.abs(x.governing_forces.Mz_kNm?.value ?? 0)), verification: x.verification.status, valid: x.valid, ...(x.valid ? {} : { warning: (x as { warning?: string }).warning }) }));
        }
        if (analyses.has('modal')) row.first_frequency_hz = (await runModal(m, 3)).data.first_global_mode;
        if (analyses.has('buckling')) {
          ws.use(m.id);
          const b = runBuckling(m, scopeOf({ combination: args.buckling_combination }, m.selfWeight), 1).data;
          row.first_buckling_factor = b.load_factors[0];
          row.buckling_verification = b.verification.status;
        }
        if (args.keep_models) row.model = m.id;
      } catch (e) {
        row.error = e instanceof ToolRefusal ? e.message : errorText(e, 'Error');
      } finally {
        if (m && !args.keep_models) ws.remove(m.id);
      }
      rows.push(row);
    }
    if (!args.keep_models && before && ws.models.has(before)) ws.current = before;
    return { data: { kind, param: vary.param, ...(also?.param ? { param_also: also.param } : {}), rows }, view: { ...emptyView(), sweep: { param: vary.param, rows } } };
  },
};

function emptyView(): ModelView {
  return { format: VIEW_FORMAT, model: { id: '', name: 'Parametric study' }, view: 'front', nodes: [], members: [], sections: [], supports: [], loads: { nodal: [], line: [], point: [] } };
}

export function analysisToolset(): McpTool[] {
  return [solve, memberResults, nodeResults, modal, buckling, pdelta, checkModel, sweep];
}
