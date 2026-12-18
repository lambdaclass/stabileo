/**
 * What a senior engineer checks before trusting an analysis, gathered in one list: the engine's
 * sanity review (equilibrium, gravity, self-weight, weight per area, period, load path…), the
 * members' code checks, service deflections, lateral loads, uplift at the supports and the steel
 * it weighs. Each item says what was found, why it matters and which members it is about.
 *
 * It reads the model and the results on hand and computes nothing new but the per-section steel
 * check, which is the verification's own (`verdictFor`); it never changes the model.
 */
import { hasExperimentalCrane } from '../engine/analysis-cost';
import { steelLeftOut, type SteelSheet } from '../steel-sheets/sheet';
import { pendingKind } from '../steel-sheets/missing';
import { STEEL_SHEET_CODES } from '../steel-sheets/codes';
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { resultsStore } from '../store/results.svelte';
import { modelSanityReview } from '../pro/diagnostics-list';
import { findingMessage } from '../engine/model-sanity';
import { catalogueProfileOf, type SectionGroup } from '../store/steel-optimise.svelte';
import { verdictGroups } from './group-jobs';
import { FOOTBRIDGE_DEFLECTION_N, FOOTBRIDGE_MIN_FREQUENCY_HZ } from '../engine/generators/footbridge';
import { deflectionChecks } from '../store/serviceability';
import { regulationsStore } from '../store/regulations.svelte';
import { caseSumRefusalText } from '../store/case-sum';
import { steelTakeoff } from '../engine/steel/takeoff';
import { t, tp, tpn, i18n } from '../i18n';
import { findingLine } from '../ai/feedback';
import { estimatedWheelLoadKn } from '../ai/crane-loads';

export type SeniorStatus = 'fail' | 'warn' | 'pending' | 'info' | 'ok';

export interface SeniorItem {
  key: string;
  status: SeniorStatus;
  title: string;
  detail?: string;
  /** Why it matters and how it is fixed, for whoever has not seen it go wrong. */
  why?: string;
  elementIds?: number[];
  nodeIds?: number[];
}

export interface SeniorReview {
  items: SeniorItem[];
  steelKg: number | null;
  planAreaM2: number | null;
  /** The section group with the highest code-check ratio. */
  utilization?: { ratio: number; name: string; elementIds: number[] } | null;
  /** The worst service deflection, as L/n against its limit. */
  deflection?: { n: number | null; limit: number; elementId: number; failing: number } | null;
  /** Whether the profiles have been checked to the code (on request, through the steel sheet). */
  steelChecked?: boolean;
  /** Read on a draft's starting profiles: the failing ones are one notice to size them. */
  startingProfiles?: boolean;
}

const ORDER: Record<SeniorStatus, number> = { fail: 0, warn: 1, pending: 2, info: 3, ok: 4 };
const fmt = (v: number, d = 2) => v.toLocaleString(i18n.locale, { maximumFractionDigits: d });
/** A group this far under its capacity is heavier than it needs to be. */
const UNDERUSED = 0.35;

function engineReview(out: SeniorItem[]): void {
  const reviewed = modelSanityReview();
  if (!reviewed) return;
  const { report } = reviewed;
  // A model with no floor plates is no building, whatever its provenance kept after an edit: a shed's crane rail is no floor.
  const notBuilding = NOT_BUILDINGS.has(generatedSpec()?.generator ?? '') || modelStore.quads.size === 0;
  const findings = report.findings.filter((f) => !(notBuilding && f.code.startsWith('weight_per_area')));
  const found = new Set(findings.map((f) => f.check));
  for (const f of findings) {
    const code = `SANITY_${f.code.toUpperCase()}`;
    const why = t(`diag.tooltip.${code}`);
    out.push({
      key: `sanity-${f.code}-${out.length}`,
      status: f.severity === 'error' ? 'fail' : f.severity === 'warning' ? 'warn' : 'info',
      title: findingMessage(f, t, i18n.locale),
      ...(why !== `diag.tooltip.${code}` ? { why } : {}),
      ...(f.elementIds?.length ? { elementIds: f.elementIds } : {}),
      ...(f.nodeIds?.length ? { nodeIds: f.nodeIds } : {}),
    });
  }
  const clean = report.checks.filter((c) => c.status === 'ran' && !found.has(c.check) && !(notBuilding && c.check === 'gravity_weight')).map((c) => t(`diag.sanity.check.${c.check}`));
  if (clean.length) out.push({ key: 'sanity-clean', status: 'ok', title: t('senior.sanityClean'), detail: clean.join(' · '), why: t('senior.sanityCleanWhy') });
  const skipped = report.checks.filter((c) => c.status !== 'ran').map((c) => t(`diag.sanity.check.${c.check}`));
  if (skipped.length) out.push({ key: 'sanity-skipped', status: 'pending', title: t('senior.sanitySkipped'), detail: skipped.join(' · ') });
}

function lateralLoads(out: SeniorItem[]): void {
  const loaded = new Set(modelStore.loads.map((l) => (l.data as { caseId?: number }).caseId ?? -1));
  const cases = (type: string) => modelStore.model.loadCases.filter((c) => c.type === type && loaded.has(c.id));
  const wind = cases('W'), quake = cases('E');
  if (!wind.length && !quake.length) {
    // In Basic it is said, not asked of: wind and earthquake by code are PRO's.
    out.push({ key: 'lateral', status: uiStore.analysisMode === 'pro' ? 'warn' : 'info', title: t('senior.lateralMissing'), why: t('senior.lateralWhy') });
    return;
  }
  // What the generator wrote them from: the wind speed and zone it saved, the base shear of the plan.
  const speed = regulationsStore.binding('wind').settings?.basicSpeed;
  const zone = regulationsStore.binding('seismic').settings?.zone;
  const v0 = (modelStore.model.designData?.loadBasis as { factors?: { baseShear?: { value?: number } } } | undefined)?.factors?.baseShear?.value;
  const parts = [
    wind.length ? (typeof speed === 'number' ? tpn('senior.lateralWind', wind.length, { v: fmt(speed, 0) }) : tpn('senior.lateralWindCases', wind.length)) : null,
    quake.length && typeof zone === 'number' && typeof v0 === 'number' ? tp('senior.lateralSeismic', { zone, v0: fmt(v0, 1) }) : null,
  ].filter(Boolean);
  out.push({ key: 'lateral', status: 'ok', title: t('senior.lateralOk'), ...(parts.length ? { detail: parts.join(' · ') } : {}) });
}

/** Over this a screened ratio is a failure without confirming it: the certified check moves it by far less. */
const SCREEN_FAIL = 1.05;

async function steelChecks(out: SeniorItem[], startingProfiles: boolean): Promise<SeniorReview['utilization']> {
  const bySection = new Map<number, number[]>();
  for (const e of modelStore.elements.values()) (bySection.get(e.sectionId) ?? bySection.set(e.sectionId, []).get(e.sectionId)!).push(e.id);
  const fails: SeniorItem[] = [], unsized: string[] = [], held: string[] = [], heldIds: number[] = [], light: string[] = [], lightIds: number[] = [];
  let checked = 0, worst = 0;
  let worstGroup: SeniorReview['utilization'] = null;
  const groups: SectionGroup[] = [];
  for (const [sid, ids] of bySection) {
    const profile = catalogueProfileOf(modelStore.sections.get(sid));
    if (!profile) continue;
    const materialId = modelStore.elements.get(ids[0]!)!.materialId;
    const material = modelStore.materials.get(materialId);
    if (!material || !(material.fy && material.fy > 100)) continue;
    groups.push({ sectionId: sid, materialId, profile, elementIds: ids });
  }
  // Screened first, without the engine's certified twin, every section side by side in the solver
  // pool: a group clearly over is reported on that, and only what may pass is confirmed by the full
  // check, as the optimiser confirms its picks.
  const screened = await verdictGroups(groups, {}, { screen: true }).catch(() => groups.map(() => null));
  const confirm = groups.map((_, k) => { const v = screened[k]; return !!v && !v.memberRefusal && v.ratio <= SCREEN_FAIL; });
  const toConfirm = groups.filter((_, k) => confirm[k]);
  const full = await verdictGroups(toConfirm, {}, { screen: false }).catch(() => toConfirm.map(() => null));
  let next = 0;
  groups.forEach((g, k) => {
    const v = confirm[k] ? full[next++] : screened[k];
    const sid = g.sectionId, ids = g.elementIds;
    const name = `${modelStore.sections.get(sid)!.name} (${tpn('senior.members', ids.length)})`;
    if (!v || v.memberRefusal) { held.push(name); heldIds.push(...ids); return; }
    checked++;
    if (v.ratio > worst) worstGroup = { ratio: v.ratio, name: modelStore.sections.get(sid)!.name, elementIds: ids };
    worst = Math.max(worst, v.ratio);
    if (v.ratio > 1) {
      unsized.push(`${name}: ${fmt(v.ratio)}`);
      fails.push({ key: `steel-${sid}`, status: 'fail', title: tp('senior.steelFails', { name, ratio: fmt(v.ratio), code: STEEL_SHEET_CODES['cirsoc301-2018'].name }), why: t('senior.steelFailsWhy'), elementIds: ids });
    } else if (!v.passes) {
      held.push(name); heldIds.push(...ids);
    } else if (v.ratio < UNDERUSED) {
      light.push(`${name}: ${fmt(v.ratio)}`); lightIds.push(...ids);
    }
  });
  if (!checked && !held.length) return worstGroup;
  if (startingProfiles && fails.length) {
    const over = fails.map((f) => f.elementIds ?? []).flat();
    out.push({ key: 'steel-unsized', status: 'warn', title: tpn('senior.steelUnsized', fails.length, { ratio: fmt(worst) }), detail: unsized.join(' · '), why: tp('senior.steelUnsizedWhy', { code: STEEL_SHEET_CODES['cirsoc301-2018'].name }), elementIds: over });
  } else out.push(...fails);
  if (checked && !fails.length) out.push({ key: 'steel-ok', status: 'ok', title: tp('senior.steelOk', { ratio: fmt(worst), code: STEEL_SHEET_CODES['cirsoc301-2018'].name }) });
  if (held.length) out.push({ key: 'steel-held', status: 'pending', title: t('senior.steelHeld'), detail: held.join(' · '), why: t('senior.steelHeldWhy'), elementIds: heldIds });
  if (light.length) out.push({ key: 'steel-light', status: 'info', title: t('senior.steelLight'), detail: light.join(' · '), why: t('senior.steelLightWhy'), elementIds: lightIds });
  return worstGroup;
}

function deflections(out: SeniorItem[]): SeniorReview['deflection'] {
  let run;
  try { run = deflectionChecks(); } catch { return null; }
  if (run.refusal) {
    out.push({ key: 'deflection', status: 'pending', title: t('senior.deflectionUnverified'), detail: caseSumRefusalText(run.refusal) });
    return null;
  }
  const rows = [...run.rows.values()];
  if (!rows.length) return null;
  const worst = rows.reduce((a, b) => (b.check.ratio > a.check.ratio ? b : a));
  const over = rows.filter((r) => r.check.ratio > 1).map((r) => r.elementId);
  const ratio = worst.check.deltaTotal > 0 ? Math.round(worst.check.limitLength / worst.check.deltaTotal) : null;
  out.push(over.length
    ? { key: 'deflection', status: 'fail', title: tpn('senior.deflectionFails', over.length, { worst: ratio ?? '∞', limit: worst.check.limitDivisor }), why: t('senior.deflectionWhy'), elementIds: over }
    : { key: 'deflection', status: 'ok', title: tp('senior.deflectionOk', { worst: ratio ?? '∞', limit: worst.check.limitDivisor }), elementIds: [worst.elementId] });
  return { n: ratio, limit: worst.check.limitDivisor, elementId: worst.elementId, failing: over.length };
}

/** Where the worst uplift is and what lifts it: the support, the combination or case, and its factors. */
export interface UpliftTrace { nodeId: number; kn: number; key: number; byCombo: boolean; name: string; factors: Array<{ caseId: number; name: string; type: string; factor: number }>; lateral: boolean }

function uplift(out: SeniorItem[]): void {
  const byCombo = resultsStore.perCombo3D.size > 0;
  const sets = byCombo ? resultsStore.perCombo3D : resultsStore.perCase3D;
  const cases = new Map(modelStore.model.loadCases.map((c) => [c.id, c]));
  // Wind, earthquake and an overhead crane's patterns (which carry its lateral and longitudinal forces) push sideways: a support they lift is what anchors are for.
  const lateralCase = (id: number) => { const c = cases.get(id) as { type?: string; alternatives?: string } | undefined; return ['W', 'E'].includes(String(c?.type ?? '').toUpperCase()) || c?.alternatives === 'crane'; };
  const factorsOf = (key: number) => (byCombo ? (modelStore.combinations.find((c) => c.id === key)?.factors ?? []) : [{ caseId: key, factor: 1 }]).filter((f) => f.factor !== 0);
  const lateral = (key: number) => factorsOf(key).some((f) => lateralCase(f.caseId));
  const least = new Map<number, number>();
  let worst: { nodeId: number; fz: number; key: number } | null = null;
  let byGravity = false;
  for (const [key, r] of sets) {
    for (const re of r.reactions) {
      least.set(re.nodeId, Math.min(least.get(re.nodeId) ?? Infinity, re.fz));
      if (!worst || re.fz < worst.fz) worst = { nodeId: re.nodeId, fz: re.fz, key };
      if (re.fz < -0.5 && !lateral(key)) byGravity = true;
    }
  }
  const up = [...least].filter(([, fz]) => fz < -0.5);
  if (!up.length || !worst) return;
  const trace = upliftTrace(worst, byCombo, lateral(worst.key));
  // The envelope's count (supports in tension in some combination) and the governing combination's own.
  const inWorst = (sets.get(worst.key)?.reactions ?? []).filter((re) => re.fz < -0.5).length;
  const detail = tp('senior.upliftWorst', { node: trace.nodeId, kn: fmt(trace.kn, 1), where: trace.name, factors: trace.factors.map((f) => `${fmt(f.factor, 2)}·${f.name}`).join(' + '), k: inWorst });
  out.push(byGravity
    ? { key: 'uplift', status: 'warn', title: tpn('senior.uplift', up.length, { max: fmt(trace.kn, 1) }), detail, why: t('senior.upliftWhy'), nodeIds: up.map(([n]) => n) }
    : { key: 'uplift', status: 'info', title: tpn('senior.upliftAnchors', up.length, { max: fmt(trace.kn, 1) }), detail, why: t('senior.upliftWhy'), nodeIds: up.map(([n]) => n) });
}

/** The worst uplift traced to its support and its combination or case, with the factors of what lifts it. */
export function upliftTrace(worst: { nodeId: number; fz: number; key: number }, byCombo: boolean, lateral: boolean): UpliftTrace {
  const cases = new Map(modelStore.model.loadCases.map((c) => [c.id, c]));
  const combo = byCombo ? modelStore.combinations.find((c) => c.id === worst.key) : undefined;
  const raw = combo ? combo.factors : [{ caseId: worst.key, factor: 1 }];
  return {
    nodeId: worst.nodeId, kn: -worst.fz, key: worst.key, byCombo, lateral,
    name: combo?.name ?? cases.get(worst.key)?.name ?? String(worst.key),
    factors: raw.filter((f) => f.factor !== 0).map((f) => ({ caseId: f.caseId, factor: f.factor, name: cases.get(f.caseId)?.name ?? String(f.caseId), type: String(cases.get(f.caseId)?.type ?? '') })),
  };
}

function weight(out: SeniorItem[]): { kg: number | null; area: number | null } {
  const members: Array<{ id: number; L: number; sectionName: string; area: number; rho?: number }> = [];
  for (const e of modelStore.elements.values()) {
    const sec = modelStore.sections.get(e.sectionId), mat = modelStore.materials.get(e.materialId);
    if (!sec?.a || !mat || !(mat.fy && mat.fy > 100) || (mat.e ?? 0) < 150000) continue;
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
    if (!a || !b) continue;
    members.push({ id: e.id, L: Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)), sectionName: sec.name, area: sec.a, ...(mat.rho ? { rho: mat.rho } : {}) });
  }
  if (!members.length) return { kg: null, area: null };
  const kg = steelTakeoff({ members }).totalKg;
  const xs = [...modelStore.nodes.values()].map((n) => n.x), ys = [...modelStore.nodes.values()].map((n) => n.y);
  const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  const perM2 = area > 1 ? kg / area : null;
  out.push({ key: 'weight', status: 'info', title: perM2 ? tp('senior.weightArea', { kg: fmt(kg / 1000, 1), perM2: fmt(perM2, 1), area: fmt(area, 0) }) : tp('senior.weight', { kg: fmt(kg / 1000, 1) }), why: t('senior.weightWhy') });
  return { kg, area: area > 1 ? area : null };
}

/**
 * A footbridge's own two checks, on the whole span: its sag under the pedestrian load against the
 * span over 360, and its first vertical frequency, estimated from the sag under the permanent load
 * (f ≈ 17.75 / √δ[mm], a simply supported span of even mass), against the 3 Hz footfall can excite.
 */
type Given = { generator?: string; spanM?: number; params?: { spanM?: number; crane?: { capacityT?: number; wheelLoadKn?: number; leastWheelLoadKn?: number; trolleyT?: number; wheelBaseM?: number } | null }; answer?: Given };

/** The generator's spec, from the generator itself or from an applied AI draft, which keeps it as its answer. */
function generatedSpec(): Given | undefined {
  const given = modelStore.model.provenance?.generatorParams as Given | undefined;
  return given?.generator ? given : given?.answer;
}

/** Light roofs and footbridges: the gravity weight bands of buildings say nothing about them. */
const NOT_BUILDINGS = new Set(['shed', 'truss', 'footbridge']);

/** A crane whose wheel load the app estimated from its capacity: the design rests on it until the maker's figure is in. */
function craneEstimate(out: SeniorItem[]): void {
  // The crane's cases make its combination experimental, whoever drew them: said even when the generator's record is gone.
  if (hasExperimentalCrane(modelStore.model)) {
    out.push({ key: 'crane-combination', status: 'pending', title: t('senior.craneCombination'), why: t('senior.craneCombinationWhy') });
    out.push({ key: 'crane-coverage', status: 'pending', title: t('senior.craneCoverage'), why: t('senior.craneCoverageWhy') });
  }
  const spec = generatedSpec();
  // An AI draft keeps the spec (params inside); the generator alone keeps its params flat.
  const crane = spec?.generator === 'shed' ? spec.params?.crane ?? (spec as { crane?: NonNullable<Given['params']>['crane'] }).crane : null;
  if (!crane?.capacityT) return;
  if (!hasExperimentalCrane(modelStore.model)) {
    out.push({ key: 'crane-unloaded', status: 'warn', title: tp('senior.craneUnloaded', { t: fmt(crane.capacityT, 1) }), why: t('senior.craneUnloadedWhy') });
    return;
  }
  if (!crane.wheelLoadKn) out.push({ key: 'crane-estimated', status: 'warn', title: tp('senior.craneEstimated', { kn: estimatedWheelLoadKn(crane.capacityT), t: fmt(crane.capacityT, 1) }), why: t('senior.craneEstimatedWhy') });
  // The maker's figures still missing, given wheel load or not: what rests on them is not checked yet.
  const missing = [
    ...(crane.trolleyT === undefined ? [t('senior.craneData.trolley')] : []),
    ...(crane.leastWheelLoadKn === undefined ? [t('senior.craneData.least')] : []),
    ...(crane.wheelBaseM === undefined ? [t('senior.craneData.wheelBase')] : []),
  ];
  if (missing.length) out.push({ key: 'crane-data', status: 'pending', title: tp('senior.craneData', { list: missing.join(', ') }), why: t('senior.craneDataWhy') });
  // Effects of a crane the loads do not model: the code's check is not complete without them, whatever the steel says.
  out.push({ key: 'crane-scope', status: 'pending', title: t('senior.craneScope'), why: t('senior.craneScopeWhy') });
}

function footbridge(out: SeniorItem[]): void {
  const spec = generatedSpec();
  const span = spec?.generator === 'footbridge' ? spec.spanM ?? spec.params?.spanM : undefined;
  if (!span) return;
  const sag = (type: string) => {
    const ids = modelStore.model.loadCases.filter((c) => c.type === type).map((c) => c.id);
    const runs = ids.map((id) => resultsStore.perCase3D.get(id)).filter((r) => !!r);
    if (!runs.length) return null;
    let worst = { mm: 0, nodeId: -1 };
    for (const r of runs) for (const d of r!.displacements) if (-d.uz * 1000 > worst.mm) worst = { mm: -d.uz * 1000, nodeId: d.nodeId };
    return worst;
  };
  const live = sag('L');
  if (live && live.mm > 0) {
    const n = Math.round((span * 1000) / live.mm);
    out.push(n < FOOTBRIDGE_DEFLECTION_N
      ? { key: 'footbridge-sag', status: 'warn', title: tp('senior.footbridgeSagFails', { mm: fmt(live.mm, 0), n, limit: FOOTBRIDGE_DEFLECTION_N }), why: t('senior.footbridgeSagWhy'), nodeIds: [live.nodeId] }
      : { key: 'footbridge-sag', status: 'ok', title: tp('senior.footbridgeSagOk', { mm: fmt(live.mm, 0), n, limit: FOOTBRIDGE_DEFLECTION_N }), nodeIds: [live.nodeId] });
  }
  const dead = sag('D');
  if (dead && dead.mm > 0) {
    const hz = 17.75 / Math.sqrt(dead.mm);
    out.push(hz < FOOTBRIDGE_MIN_FREQUENCY_HZ
      ? { key: 'footbridge-frequency', status: 'warn', title: tp('senior.footbridgeFrequencyFails', { hz: fmt(hz, 1), min: FOOTBRIDGE_MIN_FREQUENCY_HZ }), why: t('senior.footbridgeFrequencyWhy') }
      : { key: 'footbridge-frequency', status: 'ok', title: tp('senior.footbridgeFrequencyOk', { hz: fmt(hz, 1), min: FOOTBRIDGE_MIN_FREQUENCY_HZ }), why: t('senior.footbridgeFrequencyWhy') });
  }
}

/** The review of the model on the canvas and its results; empty when nothing is solved. `startingProfiles`: the draft's profiles as the generator chose them, before any sizing. */
/**
 * The review of the solved model. The steel's code checks run only when asked (`steel`): they read
 * every member against every combination and take minutes on a large model, so the panel runs them
 * on request through the steel sheet (`steelSheetItems`).
 */
export async function seniorReview(opts: { startingProfiles?: boolean; steel?: boolean } = {}): Promise<SeniorReview> {
  if (!resultsStore.results3D && resultsStore.perCase3D.size === 0) return { items: [], steelKg: null, planAreaM2: null };
  const out: SeniorItem[] = [];
  engineReview(out);
  lateralLoads(out);
  // Steel design is PRO's: Basic has no CIRSOC 301 to check against.
  const utilization = uiStore.analysisMode === 'pro' && opts.steel ? await steelChecks(out, opts.startingProfiles ?? false) : null;
  const deflection = deflections(out);
  footbridge(out);
  craneEstimate(out);
  uplift(out);
  const w = weight(out);
  out.sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  return { items: out, steelKg: w.kg, planAreaM2: w.area, utilization, deflection, ...(opts.startingProfiles ? { startingProfiles: true } : {}), ...(uiStore.analysisMode === 'pro' && opts.steel ? { steelChecked: true } : {}) };
}

export const callsForChange = (i: SeniorItem): boolean => i.status === 'fail' || i.status === 'warn';

/** A steel item: its profiles are checked and corrected by the steel sheet, not by the AI. */
export const isSteelItem = (i: SeniorItem): boolean => i.key.startsWith('steel-');

/**
 * What a steel sheet read says of the profiles, as review items, in the sheet's own code: each
 * failing group, the held ones, the ones far under their capacity, the steel members the sheet left
 * out, and how many of the steel members it checked, so a partial check never reads as the model's.
 */
/** What a steel sheet covers, member by member: passing, failing, and each reason a member is not read. The one count every reading uses. */
export interface SteelCoverage { ok: number; fail: number; secondOrder: number; data: number; scope: number; excluded: number; other: number; total: number; pending: number }

export function steelCoverage(sheet: SteelSheet, leftOut: ReadonlyArray<{ elementId: number; reason: string }> = steelLeftOut()): SteelCoverage {
  const out: SteelCoverage = { ok: 0, fail: 0, secondOrder: 0, data: 0, scope: 0, excluded: leftOut.length, other: 0, total: 0, pending: 0 };
  for (const g of sheet.groups) {
    for (const m of g.members) {
      if (m.verdict === 'ok' && m.ratio !== null) out.ok++;
      else if (m.verdict === 'fail') out.fail++;
      else { const k = pendingKind(m); out[k === 'secondOrder' ? 'secondOrder' : k === 'scope' ? 'scope' : k === 'data' ? 'data' : 'other']++; }
    }
  }
  out.pending = out.secondOrder + out.data + out.scope + out.excluded + out.other;
  out.total = out.ok + out.fail + out.pending;
  return out;
}

export function steelSheetItems(sheet: SteelSheet, startingProfiles = false, leftOut: ReadonlyArray<{ elementId: number; reason: string }> = steelLeftOut()): { items: SeniorItem[]; utilization: SeniorReview['utilization'] } {
  const code = STEEL_SHEET_CODES[sheet.code]?.name ?? sheet.code;
  const out: SeniorItem[] = [], unsized: string[] = [], over: number[] = [], light: string[] = [], lightIds: number[] = [];
  const pending = { secondOrder: { names: [] as string[], ids: [] as number[] }, data: { names: [] as string[], ids: [] as number[] }, scope: { names: [] as string[], ids: [] as number[] } };
  let worst: SeniorReview['utilization'] = null, checkedGroups = 0;
  for (const g of sheet.groups) {
    const name = `${g.sectionName} (${tpn('senior.members', g.elementIds.length)})`;
    if (g.ratio === null || g.verdict === 'skipped' || g.verdict === 'incomplete') {
      // The group's reason, by the most demanding of its members': data to declare or a member out of scope outranks second order.
      const kinds = new Set(g.members.filter((m) => m.verdict === 'skipped' || m.verdict === 'incomplete' || m.ratio === null).map((m) => pendingKind(m)));
      const kind = kinds.has('scope') ? 'scope' : kinds.has('data') || kinds.has('other') || !kinds.size ? 'data' : 'secondOrder';
      pending[kind].names.push(name); pending[kind].ids.push(...g.elementIds);
      continue;
    }
    checkedGroups++;
    if (!worst || g.ratio > worst.ratio) worst = { ratio: g.ratio, name: g.sectionName, elementIds: g.elementIds };
    if (g.verdict === 'fail' || g.ratio > 1) {
      unsized.push(`${name}: ${fmt(g.ratio)}`); over.push(...g.elementIds);
      if (!startingProfiles) out.push({ key: `steel-${g.key}`, status: 'fail', title: tp('senior.steelFails', { name, ratio: fmt(g.ratio), code }), why: t('senior.steelFailsWhy'), elementIds: g.elementIds });
    } else if (g.ratio < UNDERUSED) { light.push(`${name}: ${fmt(g.ratio)}`); lightIds.push(...g.elementIds); }
  }
  const checked = sheet.counts.ok + sheet.counts.fail;
  const total = checked + sheet.counts.incomplete + sheet.counts.skipped + leftOut.length;
  const coverage = tp('senior.steelCoverage', { checked, total });
  if (startingProfiles && unsized.length) out.push({ key: 'steel-unsized', status: 'warn', title: tpn('senior.steelUnsized', unsized.length, { ratio: fmt(worst?.ratio ?? 0) }), detail: unsized.join(' · '), why: tp('senior.steelUnsizedWhy', { code }), elementIds: over });
  if (checkedGroups && !unsized.length) out.push({ key: 'steel-ok', status: 'ok', title: tp('senior.steelOk', { ratio: fmt(worst?.ratio ?? 0), code }), detail: coverage });
  else if (checkedGroups) out.push({ key: 'steel-coverage', status: 'info', title: coverage });
  if (pending.secondOrder.names.length) out.push({ key: 'steel-second-order', status: 'pending', title: t('senior.steelSecondOrder'), detail: pending.secondOrder.names.join(' · '), why: t('senior.steelSecondOrderWhy'), elementIds: pending.secondOrder.ids });
  if (pending.data.names.length) out.push({ key: 'steel-held', status: 'pending', title: t('senior.steelHeld'), detail: pending.data.names.join(' · '), why: t('senior.steelHeldWhy'), elementIds: pending.data.ids });
  if (pending.scope.names.length) out.push({ key: 'steel-scope', status: 'pending', title: t('senior.steelScope'), detail: pending.scope.names.join(' · '), why: t('senior.steelScopeWhy'), elementIds: pending.scope.ids });
  if (leftOut.length) {
    const byReason = new Map<string, number[]>();
    for (const m of leftOut) byReason.set(m.reason, [...(byReason.get(m.reason) ?? []), m.elementId]);
    out.push({ key: 'steel-left-out', status: 'pending', title: tpn('senior.steelLeftOut', leftOut.length), detail: [...byReason].map(([r, ids]) => tp(`steelSheet.leftOut.${r}`, { ids: ids.map((id) => `#${id}`).join(', ') })).join(' · '), why: t('steelSheet.leftOut.note'), elementIds: leftOut.map((m) => m.elementId) });
  }
  if (light.length) out.push({ key: 'steel-light', status: 'info', title: t('senior.steelLight'), detail: light.join(' · '), why: t('senior.steelLightWhy'), elementIds: lightIds });
  return { items: out, utilization: worst };
}

/** The review with its steel items replaced by a steel sheet's read. */
export function withSteelSheet(r: SeniorReview, sheet: SteelSheet, startingProfiles = r.startingProfiles ?? false): SeniorReview {
  const steel = steelSheetItems(sheet, startingProfiles);
  const items = [...r.items.filter((i) => !isSteelItem(i)), ...steel.items].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  return { ...r, items, utilization: steel.utilization, steelChecked: true };
}

/** The items that call for a change, as lines for the AI to fix, each with the members and nodes it is about. */
export function reviewFindings(r: SeniorReview): string[] {
  return r.items.filter((i) => callsForChange(i) && !isSteelItem(i)).map((i) => findingLine({ text: i.detail ? `${i.title} (${i.detail})` : i.title, elementIds: i.elementIds, nodeIds: i.nodeIds }));
}
