import { i18n, tp } from '../../i18n';
import type { AnyBuildingSpec } from '../assumptions';
import type { DraftFinding } from '../draft-check';
import { reviewBuilding, type DesignOptions } from './design-review';
import { concreteCode } from './project-basis';

/** The design review of a building as findings of its draft, worded for the person; none outside the knowledge path. */
export function designDraftFindings(spec: AnyBuildingSpec | undefined, opts: DesignOptions = {}): DraftFinding[] {
  if (!__PUBLIC_FEATURES__.aiKnowledge || !spec) return [];
  const local = (v: string | number) => (typeof v === 'number' ? v.toLocaleString(i18n.locale, { maximumFractionDigits: 2 }) : v);
  // Reviewed under the project's concrete code, or not at all: never under another in its place.
  const code = opts.code ? { ok: true as const, value: opts.code } : concreteCode();
  if (!code.ok) return [{ severity: 'warning', text: tp(code.refusal.key, code.refusal.params as never), count: 1, elementIds: [], nodeIds: [] }];
  return reviewBuilding(spec, { ...opts, code: code.value }).map((f) => ({
    severity: 'warning',
    text: tp(`knowledge.review.${f.kind}`, Object.fromEntries(Object.entries(f.params).map(([k, v]) => [k, local(v)]))),
    count: 1, elementIds: [], nodeIds: [],
  }));
}
