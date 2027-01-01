import { tp } from '../../i18n';
import { caseNameShown, combinationNameShown } from '../../axes/case-names';
import { modelStore } from '../../store';
import { rowsNamed } from '../capabilities/changes/snap';

const named = <T extends { id: number; name: string }>(rows: readonly T[], asked: string, shown: (row: T) => string): T | undefined =>
  rowsNamed(rows, asked, (x) => x.name)[0] ?? rowsNamed(rows, asked, shown)[0] ?? rows.find((x) => String(x.id) === asked);

export const comboNamed = (asked: string) => named(modelStore.combinations, asked, combinationNameShown);
/** By its name, its id or, as edit_model takes it, its type: D, L, W… */
export const caseNamed = (asked: string) => named(modelStore.loadCases, asked, caseNameShown) ?? modelStore.loadCases.find((c) => c.type === asked);

const names = (rows: ReadonlyArray<{ name: string }>): string[] => rows.map((r) => r.name);
export const loadChoices = (first?: string): string =>
  tp('ai.app.choices', { list: [...(first ? [first, ...names(modelStore.combinations)] : []), ...names(modelStore.loadCases)].join(', ') });
