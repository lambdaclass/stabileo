import { i18n, tp } from '../../i18n';
import type { AnyBuildingSpec } from '../assumptions';
import type { DraftFinding } from '../draft-check';
import { reviewBuilding, type DesignOptions } from './design-review';

/** The design review of a building as findings of its draft, worded for the person; none outside the knowledge path. */
export function designDraftFindings(spec: AnyBuildingSpec | undefined, opts: DesignOptions = {}): DraftFinding[] {
  if (!__PUBLIC_FEATURES__.aiKnowledge || !spec) return [];
  const local = (v: string | number) => (typeof v === 'number' ? v.toLocaleString(i18n.locale, { maximumFractionDigits: 2 }) : v);
  return reviewBuilding(spec, opts).map((f) => ({
    severity: 'warning',
    text: tp(`knowledge.review.${f.kind}`, Object.fromEntries(Object.entries(f.params).map(([k, v]) => [k, local(v)]))),
    count: 1, elementIds: [], nodeIds: [],
  }));
}
