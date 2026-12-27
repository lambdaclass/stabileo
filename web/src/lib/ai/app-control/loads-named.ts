import { tp } from '../../i18n';
import { modelStore } from '../../store';
import { fold } from '../capabilities/changes/snap';

const same = (asked: string) => (x: { id: number; name: string }): boolean => fold(x.name) === fold(asked) || String(x.id) === asked;

export const comboNamed = (asked: string) => modelStore.combinations.find(same(asked));
/** By its name, its id or, as edit_model takes it, its type: D, L, W… */
export const caseNamed = (asked: string) => modelStore.loadCases.find(same(asked)) ?? modelStore.loadCases.find((c) => c.type === asked);

const names = (rows: ReadonlyArray<{ name: string }>): string[] => rows.map((r) => r.name);
export const loadChoices = (first?: string): string =>
  tp('ai.app.choices', { list: [...(first ? [first, ...names(modelStore.combinations)] : []), ...names(modelStore.loadCases)].join(', ') });
