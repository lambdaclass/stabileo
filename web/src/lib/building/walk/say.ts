import { t, tp } from '../../i18n';
import type { Building } from '../building';
import type { Look, MarkProblem } from './marks';
import type { Mark, MarkState, WalkData } from './types';

/** Where a mark is, in words: the level and the room, or the sheet it was put on. */
export function whereOf(m: Mark, d: WalkData, b: Building): string {
  const level = b.levels.find((l) => l.id === m.level)?.name, page = m.spot.page, plan = page?.on === 'plan' ? d.plans.find((p) => p.id === page.id) : undefined;
  const sheet = plan ? plan.number || plan.title : page?.on === 'sheet' ? page.id : '';
  return [level, m.room, m.elements.map((e) => e.mark).join(', '), sheet].filter(Boolean).join(' · ');
}
export const lookSaid = (l: Look): string => (l.why === 'plan' ? tp('works.look.plan', { c: l.label }) : l.why === 'sheet' ? tp('works.look.plan', { c: l.code }) : tp(`works.look.${l.why}`, { m: l.mark }));
export const refusal = (p: MarkProblem): string => t(p === 'closed' ? 'works.mark.shut' : `works.refused.${p}`);
export const TONE: Record<MarkState | 'progress', string> = { open: 'var(--st-danger)', fixed: 'var(--st-info)', closed: 'var(--st-ok)', void: 'var(--st-text-3)', progress: 'var(--st-text-2)' };
