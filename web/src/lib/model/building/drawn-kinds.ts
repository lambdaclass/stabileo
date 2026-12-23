import { physicalGroups } from '../../store/physical';
import { slopePlateIds } from './plate-types';

/** The kinds of element the building has drawn, a slope plate counted as a stair. */
export function drawnBuildingKinds(): Set<string> {
  const slopes = slopePlateIds();
  return new Set(physicalGroups().map((g) => (slopes.has(g.id) ? 'stair' : g.physical.kind)));
}
