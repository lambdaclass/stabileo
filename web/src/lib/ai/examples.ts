import { loadJurisdictionOf } from '../codes/country-defaults';
import { jurisdictionOfOption } from '../codes/jurisdictions';
import type { ProjectRegulations } from '../codes/roles';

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

/** A place of each country its codes give wind and an earthquake or snow for, by its name there. */
const PLACE: Record<string, string> = {
  AR: 'Córdoba', US: 'Salt Lake City', EU: "L'Aquila", DE: 'Stuttgart', FR: 'Nice', ES: 'Granada', IT: 'Messina', PT: 'Lisboa', GB: 'Aberdeen', TR: 'İzmir',
  BR: 'Fortaleza', MX: 'Ciudad de México', IN: 'Delhi', CO: 'Manizales', PE: 'Cusco', EC: 'Quito', BD: 'Sylhet', PK: 'Quetta', CL: 'Los Andes', BO: 'Cochabamba', VN: 'Hải Phòng', ID: 'Yogyakarta',
};

/** The place the shed of the examples stands in: one of the reader's country, or of the one the project's codes are from when they are another's. */
export function examplePlace(regulations: ProjectRegulations, country: string): string {
  const codes = jurisdictionOfOption(regulations.basis.adapterId ?? '')?.id ?? 'US';
  return (loadJurisdictionOf(country).id === codes ? PLACE[country.toUpperCase()] : undefined) ?? PLACE[codes]!;
}

/** Each start example asks for what that workspace's tools build: PRO's sheds by site, comparisons, buildings and bridges are not offered elsewhere. */
export function aiExamples(workspace: ExampleWorkspace, hasModel: boolean, earthquake = true): { bestAt: string | null; keys: readonly string[] } {
  if (hasModel) return { bestAt: null, keys: CHANGE[workspace] };
  return { bestAt: BEST_AT[workspace], keys: START[workspace].map((k) => (k === 'ai.exShedSite' && !earthquake ? 'ai.exShedSnow' : k)) };
}
