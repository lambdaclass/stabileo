/**
 * The deflection of a sheet's members against the project's limits (`store/serviceability.ts`),
 * as one more row of each member, and the deflection a candidate profile would have: the current
 * one times the inverse ratio of inertias in each local plane. That estimate is exact for a member
 * whose loads do not depend on its stiffness; in a frame the re-verification after the next solve
 * reads the real one.
 */
import type { CheckRow } from '../design-contract';
import type { EngineMessage } from '../codes/message';
import { statusOfRatio } from '../design-contract/status';
import { ruleLabel, type DeflectionDirection } from '../engine/deflection-limits';
import { deflectionChecks } from '../store/serviceability';
import { caseSumRefusalText } from '../store/case-sum';
import { modelStore, type Section } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { uiStore } from '../store/ui.svelte';

export interface MemberDeflection {
  row: CheckRow;
  /** The reason the deflection could not be computed; the row is then not verified. */
  unverified?: EngineMessage;
  /** What a candidate's deflection is scaled from: the deflection in each plane, m, and the inertias, m⁴. */
  basis?: { ratio: number; v: number; w: number; direction: DeflectionDirection; iy: number; iz: number };
}

const TITLE = { code: 'serviceability', title: 'Deflection', titleKey: 'steelSheet.check.deflection', inputs: [] };

let cache: { key: unknown[]; rows: Map<number, MemberDeflection>; read: Set<number> } | null = null;

const inputs = (): unknown[] => [resultsStore.perCase3D, resultsStore.perCombo3D, resultsStore.results3D, modelStore.deflectionLimits, modelStore.elements, modelStore.sections,
  modelStore.loads, modelStore.loadCases, modelStore.analysis, modelStore.resultScopes, modelStore.combinations, uiStore.analysisMode, uiStore.includeSelfWeight, uiStore.selfWeightCaseId];

/** The deflection rows of the members asked, each read once per analysis and set of limits: a concrete building's beams are not the steel sheet's. */
function read(ids: readonly number[]): Map<number, MemberDeflection> {
  const key = inputs();
  if (!cache || !cache.key.every((k, i) => k === key[i])) cache = { key, rows: new Map(), read: new Set() };
  const asked = cache.read;
  const missing = ids.filter((id) => !asked.has(id));
  if (!missing.length) return cache.rows;
  for (const id of missing) asked.add(id);
  const run = deflectionChecks(missing.filter((id) => modelStore.elements.get(id)?.type === 'frame'));
  const rows = cache.rows;
  const sets = run.names.join(' + ');
  for (const [id, r] of run.rows) {
    const mm = (x: number) => (x * 1000).toFixed(1);
    const sec = modelStore.sections.get(modelStore.elements.get(id)?.sectionId ?? -1);
    rows.set(id, {
      row: {
        ...TITLE, clause: `δ ≤ ${ruleLabel(r.rule, r.deflection.cantilever)}`, unit: 'mm',
        demand: r.check.deltaTotal * 1000, capacity: r.check.limit * 1000, ratio: r.check.ratio, status: statusOfRatio(r.check.ratio),
        ...(sets ? { combination: sets } : {}),
        derivationMessages: [
          { key: 'steelSheet.deflection.read', params: { d: mm(r.check.deltaTotal), dir: { key: `steelSheet.deflection.dir.${r.rule.direction}` } } },
          { key: 'steelSheet.deflection.limit', params: { len: r.check.limitLength.toFixed(2), n: String(r.rule.n), lim: mm(r.check.limit) } },
          { key: 'steelSheet.deflection.ratio', params: { r: r.check.ratio.toFixed(2) } },
        ],
      },
      ...(sec?.iy && sec.iz ? { basis: { ratio: r.check.ratio, v: r.deflection.maxV, w: r.deflection.maxW, direction: r.rule.direction, iy: sec.iy, iz: sec.iz } } : {}),
    });
  }
  for (const [id, refusal] of run.unverified) {
    const unverified: EngineMessage = { key: 'steelSheet.reason.deflectionUnverified', params: { reason: caseSumRefusalText(refusal) } };
    rows.set(id, { row: { ...TITLE, ratio: null, status: 'notVerified', derivationMessages: [unverified] }, unverified });
  }
  return rows;
}

/** The deflection rows of `ids` that a limit covers. */
export function sheetDeflections(ids: Iterable<number>): Map<number, MemberDeflection> {
  const list = [...ids];
  const rows = read(list);
  const out = new Map<number, MemberDeflection>();
  for (const id of list) { const d = rows.get(id); if (d) out.set(id, d); }
  return out;
}

export const readDeflection = (v: number, w: number, d: DeflectionDirection) => (d === 'localY' ? Math.abs(v) : d === 'localZ' ? Math.abs(w) : Math.hypot(v, w));

/**
 * How a member would do in deflection with `section`: its ratio scaled by the inertias, not
 * verified when its deflection could not be computed, nothing when no limit covers it.
 */
export function deflectionTrial(d: MemberDeflection | undefined, section: Pick<Section, 'iy' | 'iz'>): { ratio: number; verdict: 'ok' | 'fail' | 'incomplete' } | null {
  if (!d) return null;
  if (!d.basis) return { ratio: 0, verdict: 'incomplete' };
  const b = d.basis;
  const now = readDeflection(b.v, b.w, b.direction);
  const ratio = now > 0 && section.iy && section.iz ? b.ratio * readDeflection(b.v * (b.iz / section.iz), b.w * (b.iy / section.iy), b.direction) / now : b.ratio;
  return { ratio, verdict: ratio > 1 ? 'fail' : 'ok' };
}
