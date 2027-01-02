import type { ElementState } from './state';
import type { By } from './records';

export type WorksView = 'board' | 'schedule' | 'plan' | 'space' | 'measures' | 'records' | 'sheets' | 'marks';
export type Panel = { kind: 'element'; uid: string } | { kind: 'record'; id: string } | { kind: 'pour'; replaces?: string } | { kind: 'rebar' } | { kind: 'progress' } | { kind: 'issue' } | { kind: 'test'; sampleId: string } | { kind: 'criterion' } | { kind: 'day'; replaces?: string } | { kind: 'phase'; id?: string } | { kind: 'assign' } | { kind: 'agree' } | { kind: 'mark'; id: string } | { kind: 'walk'; id: string } | { kind: 'plans' } | { kind: 'report'; walkId?: string } | { kind: 'planName'; id: string };
/** The page on the table: one brought from outside, one issued here, or a level as it is drawn now. */
export type PlaceRef = { kind: 'plan'; id: string; version?: string } | { kind: 'sheet'; n: string; id: string } | { kind: 'level'; id: string };
export type MarkTool = 'pin' | 'cloud' | 'pencil';

const WHO = 'stabileo-works-who';
const storedWho = (): By => { try { const v = JSON.parse(localStorage.getItem(WHO) ?? 'null') as By | null; return v && typeof v.name === 'string' ? { name: v.name, role: v.role ?? '' } : { name: '', role: '' }; } catch { return { name: '', role: '' }; } };

class WorksUi {
  view = $state<WorksView>('board');
  levelId = $state('');
  many = $state(false);
  measure = $state<string>('');
  selected = $state.raw<ReadonlySet<string>>(new Set());
  panel = $state.raw<Panel | null>(null);
  place = $state.raw<PlaceRef | null>(null);
  markTool = $state<MarkTool>('pin');
  who = $state<By>(storedWho());

  pick(uids: Iterable<string>): void { this.selected = new Set(uids); }
  tap(uid: string | null, add: boolean): void {
    if (!uid) { if (!this.many && !add) { this.pick([]); this.panel = null; } return; }
    if (this.many || add) { const s = new Set(this.selected); if (!s.delete(uid)) s.add(uid); this.pick(s); this.panel = null; return; }
    this.pick([uid]); this.panel = { kind: 'element', uid };
  }
  remember(): void { try { localStorage.setItem(WHO, JSON.stringify(this.who)); } catch { void 0; } }
}
export const worksUi = new WorksUi();

export const STATE_COLOUR: Record<ElementState, string> = {
  pending: 'color-mix(in srgb, var(--st-text) 20%, var(--st-bg))', started: 'color-mix(in srgb, var(--st-info) 40%, var(--st-bg))', released: 'color-mix(in srgb, var(--st-info) 85%, var(--st-bg))', rejected: 'color-mix(in srgb, var(--st-danger) 55%, var(--st-bg))',
  poured: 'color-mix(in srgb, var(--st-warn) 85%, var(--st-bg))', accepted: 'color-mix(in srgb, var(--st-ok) 85%, var(--st-bg))', low: 'var(--st-danger)', done: 'color-mix(in srgb, var(--st-ok) 50%, var(--st-bg))',
};
