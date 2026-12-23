export type ExampleWorkspace = 'pro' | 'space' | 'plane';

const START: Record<ExampleWorkspace, readonly string[]> = {
  pro: ['ai.exShedSite', 'ai.exCompare', 'ai.exBuilding', 'ai.exRoadBridge', 'ai.exHexRoof'],
  space: ['ai.exShed', 'ai.exFootbridge', 'ai.exDome', 'ai.exSpaceTruss', 'ai.exHexRoof'],
  plane: ['ai.exTruss', 'ai.exArch', 'ai.exTallFrame'],
};

const CHANGE: Record<ExampleWorkspace, readonly string[]> = {
  pro: ['ai.exBrace', 'ai.exMezzanine', 'ai.exProfile', 'ai.exStory'],
  space: ['ai.exBrace', 'ai.exMezzanine', 'ai.exProfile', 'ai.exStory'],
  plane: ['ai.exBay', 'ai.exStory', 'ai.exProfile', 'ai.exBrace'],
};

const BEST_AT: Record<ExampleWorkspace, string> = { pro: 'ai.bestPro', space: 'ai.bestSpace', plane: 'ai.bestPlane' };

/** Each start example asks for what that workspace's tools build: PRO's sheds by site, comparisons, buildings and bridges are not offered elsewhere. */
export function aiExamples(workspace: ExampleWorkspace, hasModel: boolean): { bestAt: string | null; keys: readonly string[] } {
  return hasModel ? { bestAt: null, keys: CHANGE[workspace] } : { bestAt: BEST_AT[workspace], keys: START[workspace] };
}
