import { t, tp } from '../i18n';
import { combinationGaps, combinationsHold, gapText } from '../store/combination-gaps.svelte';
import type { SeniorItem } from './senior-review';

/** What keeps the design from standing on the project's code's combinations, as review items: the person settles it with the notice's button, so it is never handed to the assistant to correct. */
export const combinationItems = (): SeniorItem[] => combinationGaps().map((g) => ({
  key: `combinations-${g.kind}`, status: 'pending', title: gapText(g),
  ...(g.kind === 'none' || g.kind === 'off' || g.kind === 'uncombined' ? {} : { why: t(g.kind === 'wind' ? 'codeCombos.windWhy' : 'codeCombos.why') }),
}));

/** What a sheet says verifies (`steel-ok`, `concrete-ok` and the like), held while the combinations are not known to be the code's. */
export const provenOnly = (i: SeniorItem): SeniorItem => (i.key.endsWith('-ok') && combinationsHold() ? { ...i, status: 'pending', title: tp('codeCombos.soFar', { result: i.title }) } : i);
