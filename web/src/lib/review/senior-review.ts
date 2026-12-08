/**
 * What a senior engineer checks before trusting an analysis, gathered in one list: the engine's
 * sanity review (equilibrium, gravity, self-weight, weight per area, period, load path…), the
 * members' code checks, service deflections, lateral loads, uplift at the supports and the steel
 * it weighs. Each item says what was found, why it matters and which members it is about.
 *
 * It reads the model and the results on hand and computes nothing new but the per-section steel
 * check, which is the verification's own (`verdictFor`); it never changes the model.
 */
import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { modelSanityReview } from '../pro/diagnostics-list';
import { findingMessage } from '../engine/model-sanity';
import { candidateSection, catalogueProfileOf, membersFor } from '../store/steel-optimise.svelte';
import { verdictFor } from '../engine/steel/profile-optimise';
import { deflectionChecks } from '../store/serviceability';
import { caseSumRefusalText } from '../store/case-sum';
import { steelTakeoff } from '../engine/steel/takeoff';
import { t, tp, tpn, i18n } from '../i18n';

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
}

const ORDER: Record<SeniorStatus, number> = { fail: 0, warn: 1, pending: 2, info: 3, ok: 4 };
const fmt = (v: number, d = 2) => v.toLocaleString(i18n.locale, { maximumFractionDigits: d });
/** A group this far under its capacity is heavier than it needs to be. */
const UNDERUSED = 0.35;

function engineReview(out: SeniorItem[]): void {
  const reviewed = modelSanityReview();
  if (!reviewed) return;
  const { report } = reviewed;
  const found = new Set(report.findings.map((f) => f.check));
  for (const f of report.findings) {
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
  const clean = report.checks.filter((c) => c.status === 'ran' && !found.has(c.check)).map((c) => t(`diag.sanity.check.${c.check}`));
  if (clean.length) out.push({ key: 'sanity-clean', status: 'ok', title: t('senior.sanityClean'), detail: clean.join(' · '), why: t('senior.sanityCleanWhy') });
  const skipped = report.checks.filter((c) => c.status !== 'ran').map((c) => t(`diag.sanity.check.${c.check}`));
  if (skipped.length) out.push({ key: 'sanity-skipped', status: 'pending', title: t('senior.sanitySkipped'), detail: skipped.join(' · ') });
}

function lateralLoads(out: SeniorItem[]): void {
  const types = new Map(modelStore.model.loadCases.map((c) => [c.id, c.type]));
  const lateral = modelStore.loads.some((l) => ['W', 'E'].includes(types.get((l.data as { caseId?: number }).caseId ?? -1) ?? ''));
  out.push(lateral
    ? { key: 'lateral', status: 'ok', title: t('senior.lateralOk') }
    : { key: 'lateral', status: 'warn', title: t('senior.lateralMissing'), why: t('senior.lateralWhy') });
}

function steelChecks(out: SeniorItem[]): void {
  const bySection = new Map<number, number[]>();
  for (const e of modelStore.elements.values()) (bySection.get(e.sectionId) ?? bySection.set(e.sectionId, []).get(e.sectionId)!).push(e.id);
  const fails: SeniorItem[] = [], held: string[] = [], heldIds: number[] = [], light: string[] = [], lightIds: number[] = [];
  let checked = 0, worst = 0;
  for (const [sid, ids] of bySection) {
    const sec = modelStore.sections.get(sid);
    const profile = catalogueProfileOf(sec);
    if (!profile) continue;
    const material = modelStore.materials.get(modelStore.elements.get(ids[0]!)!.materialId);
    if (!material || !(material.fy && material.fy > 100)) continue;
    let v: ReturnType<typeof verdictFor> = null;
    try {
      const { members } = membersFor(ids);
      if (!members.length) continue;
      // The profile as the section engine resolves it, at the section's orientation: J and Cw are its geometry's.
      v = verdictFor(profile, members, material, { sectionOf: (p) => candidateSection(p, sec!.rotation ?? 0) as never });
    } catch { v = null; }
    const name = `${sec!.name} (${tpn('senior.members', ids.length)})`;
    if (!v || v.memberRefusal) { held.push(name); heldIds.push(...ids); continue; }
    checked++;
    worst = Math.max(worst, v.ratio);
    if (v.ratio > 1) {
      fails.push({ key: `steel-${sid}`, status: 'fail', title: tp('senior.steelFails', { name, ratio: fmt(v.ratio) }), why: t('senior.steelFailsWhy'), elementIds: ids });
    } else if (!v.passes) {
      held.push(name); heldIds.push(...ids);
    } else if (v.ratio < UNDERUSED) {
      light.push(`${name}: ${fmt(v.ratio)}`); lightIds.push(...ids);
    }
  }
  if (!checked && !held.length) return;
  out.push(...fails);
  if (checked && !fails.length) out.push({ key: 'steel-ok', status: 'ok', title: tp('senior.steelOk', { ratio: fmt(worst) }) });
  if (held.length) out.push({ key: 'steel-held', status: 'pending', title: t('senior.steelHeld'), detail: held.join(' · '), why: t('senior.steelHeldWhy'), elementIds: heldIds });
  if (light.length) out.push({ key: 'steel-light', status: 'info', title: t('senior.steelLight'), detail: light.join(' · '), why: t('senior.steelLightWhy'), elementIds: lightIds });
}

function deflections(out: SeniorItem[]): void {
  let run;
  try { run = deflectionChecks(); } catch { return; }
  if (run.refusal) {
    out.push({ key: 'deflection', status: 'pending', title: t('senior.deflectionUnverified'), detail: caseSumRefusalText(run.refusal) });
    return;
  }
  const rows = [...run.rows.values()];
  if (!rows.length) return;
  const worst = rows.reduce((a, b) => (b.check.ratio > a.check.ratio ? b : a));
  const over = rows.filter((r) => r.check.ratio > 1).map((r) => r.elementId);
  const ratio = worst.check.deltaTotal > 0 ? Math.round(worst.check.limitLength / worst.check.deltaTotal) : null;
  out.push(over.length
    ? { key: 'deflection', status: 'fail', title: tpn('senior.deflectionFails', over.length, { worst: ratio ?? '∞', limit: worst.check.limitDivisor }), why: t('senior.deflectionWhy'), elementIds: over }
    : { key: 'deflection', status: 'ok', title: tp('senior.deflectionOk', { worst: ratio ?? '∞', limit: worst.check.limitDivisor }), elementIds: [worst.elementId] });
}

function uplift(out: SeniorItem[]): void {
  const sets = resultsStore.perCombo3D.size ? resultsStore.perCombo3D : resultsStore.perCase3D;
  const least = new Map<number, number>();
  for (const r of sets.values()) for (const re of r.reactions) least.set(re.nodeId, Math.min(least.get(re.nodeId) ?? Infinity, re.fz));
  const up = [...least].filter(([, fz]) => fz < -0.5);
  if (!up.length) return;
  const max = Math.max(...up.map(([, fz]) => -fz));
  out.push({ key: 'uplift', status: 'warn', title: tpn('senior.uplift', up.length, { max: fmt(max, 1) }), why: t('senior.upliftWhy'), nodeIds: up.map(([n]) => n) });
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

/** The review of the model on the canvas and its results; empty when nothing is solved. */
export function seniorReview(): SeniorReview {
  if (!resultsStore.results3D && resultsStore.perCase3D.size === 0) return { items: [], steelKg: null, planAreaM2: null };
  const out: SeniorItem[] = [];
  engineReview(out);
  lateralLoads(out);
  steelChecks(out);
  deflections(out);
  uplift(out);
  const w = weight(out);
  out.sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  return { items: out, steelKg: w.kg, planAreaM2: w.area };
}

/** The items that call for a change, as lines for the AI to fix. */
export function reviewFindings(r: SeniorReview): string[] {
  return r.items.filter((i) => i.status === 'fail' || i.status === 'warn').map((i) => (i.detail ? `${i.title} (${i.detail})` : i.title));
}
