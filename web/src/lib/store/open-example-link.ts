import type { AppMode } from '../app-mode';
import { SHOWN_EXAMPLES_3D, loadBasicExample } from '../examples/basic-examples';
import { getFixture, is2DFixture } from '../templates/fixture-index';
import type { ExampleShelf } from './examples-ui.svelte';
import { modelStore } from './model.svelte';
import { openExampleIn } from './open-example';
import { uiStore } from './ui.svelte';

type Opening = { target: ExampleShelf; load: () => Promise<boolean> };

const basicOpening = (id: string): Opening | null => {
  const space = SHOWN_EXAMPLES_3D.some((e) => e.id === id) || (!!getFixture(id) && !is2DFixture(id));
  if (!space && !getFixture(id)) return null;
  return { target: space ? 'space' : 'plane', load: () => loadBasicExample(id, space) };
};

async function learnOpening(id: string): Promise<Opening | null> {
  if (!id.startsWith('learn-')) return null;
  const learn = await import('../learn');
  return learn.isLearnModelId(id) ? { target: learn.LEARN_MODELS[id].workspace, load: () => learn.loadLearnModel(id) } : null;
}

async function proOpening(id: string): Promise<Opening | null> {
  const validation = await import('../templates/validation');
  if (validation.isValidationModelId(id)) return { target: 'pro', load: async () => { await validation.loadValidationModel(id); return true; } };
  const [{ PRO_EXAMPLES }, { loadProExample }] = await Promise.all([import('../pro/example-catalog'), import('../pro/load-pro-example')]);
  const ex = PRO_EXAMPLES.find((e) => e.id === id);
  if (ex) return { target: 'pro', load: () => loadProExample(ex) };
  return getFixture(id) ? { target: 'pro', load: () => modelStore.loadExample(id) } : null;
}

/** Opens the example a `?example=` address names, in the mode the address named when the page opened. Work already on the tab is kept: the example takes a tab of its own. */
export async function openExampleLink(id: string, mode: AppMode): Promise<boolean> {
  if (mode === 'educativo') return modelStore.loadExample(id);
  const opening = (await learnOpening(id)) ?? (mode === 'pro' ? await proOpening(id) : basicOpening(id));
  return !!opening && openExampleIn(opening.target, opening.load, { keepWork: !uiStore.embedMode });
}

/** An example opened in the editor waits for Calculate: a large one takes minutes to solve. A page that shows results on arrival still solves. */
export function exampleLinkSolves(params: URLSearchParams, { embedded }: { embedded: boolean }): boolean {
  return embedded || params.has('inspect');
}
