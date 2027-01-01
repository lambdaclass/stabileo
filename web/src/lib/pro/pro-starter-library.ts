/**
 * What a new PRO model offers before anything is drawn: the steel and the concrete of the country
 * the user works in, and two rectangular sections, 30 × 30 and 20 × 50, beside the default profile.
 * While nothing else has been touched, the materials follow the country as it changes.
 */
import { modelStore } from '../store/model.svelte';
import { misreportedCountry, workingCountry } from '../store/working-country';
import { getMaterialPresets, type MaterialPreset } from '../data/material-presets';
import { toMaterialFields } from '../material/material-choice';
import { computeSectionProperties, generateSectionName } from '../data/section-shapes';
import { isTranslationOf, tp } from '../i18n';
import { DEFAULT_STEEL_NAME_KEY } from '../model/default-loads';
import { countriesWithCodes, jurisdictionOfCountry, regulationsForCountry } from '../codes/country-defaults';
import { rebarOfCountry } from '../data/reinforcing-steels';
import { JURISDICTIONS } from '../codes/jurisdictions';
import { REGULATIONS_SCHEMA_VERSION } from '../codes/roles';
import type { Material, Section } from '../store/model.svelte';

/** Width × depth, m. */
export const STARTER_RECT_SECTIONS: ReadonlyArray<readonly [number, number]> = [[0.3, 0.3], [0.2, 0.5]];

export interface Starter {
  /** Absent: the model's default steel, A36. */
  steel?: string;
  concrete: string;
}

const EUROPE = new Set([
  'GB', 'IE', 'DE', 'FR', 'IT', 'NL', 'BE', 'LU', 'ES', 'PT', 'AT', 'CH', 'PL', 'CZ', 'SK', 'HU', 'SI', 'HR',
  'RO', 'BG', 'GR', 'DK', 'SE', 'NO', 'FI', 'EE', 'LV', 'LT', 'TR',
]);

const ACI_BASED = new Set(['MX', 'CO', 'EC', 'PE', 'CL', 'BD', 'PK', 'ID']);

export function starterFor(country: string): Starter {
  if (country === 'US') return { steel: 'astm-a992', concrete: 'aci-4000' };
  if (country === 'IN') return { steel: 'is-e250', concrete: 'is-m25' };
  if (country === 'BR') return { steel: 'nbr-mr250', concrete: 'nbr-c25' };
  if (country === 'VN') return { concrete: 'tcvn-b25' };
  if (EUROPE.has(country)) return { steel: 'en-s275', concrete: 'en-c25' };
  if (ACI_BASED.has(country)) return { concrete: 'aci-4000' };
  return { concrete: 'cirsoc-h30' };
}

const STARTER_BARS: ReadonlySet<string> = new Set(JURISDICTIONS.flatMap((j) => rebarOfCountry(j.id)?.name ?? []));

/** The country's bars where the project states none of its own. */
function useBarsOf(country: string): void {
  const { rebarGrade, rebarFy: _fy, ...rest } = modelStore.designData ?? { version: 1 as const };
  if (rebarGrade && !STARTER_BARS.has(rebarGrade)) return;
  const bar = rebarOfCountry(jurisdictionOfCountry(country).id);
  modelStore.model.designData = bar ? { ...rest, rebarGrade: bar.name, rebarFy: bar.fy } : Object.keys(rest).length > 1 ? rest : undefined;
}

const STARTER_STEELS = new Set(['astm-a992', 'is-e250', 'nbr-mr250', 'en-s275']);
const STARTER_CONCRETES = new Set(['aci-4000', 'is-m25', 'nbr-c25', 'tcvn-b25', 'en-c25', 'cirsoc-h30']);

const preset = (gradeId: string): MaterialPreset | undefined => getMaterialPresets().find((p) => p.gradeId === gradeId);

function steelFor(starter: Starter): Material {
  const current = modelStore.materials.get(1)!;
  const p = starter.steel ? preset(starter.steel) : undefined;
  if (!p) {
    const { gradeId: _g, standard: _s, region: _r, ...base } = modelStore.defaultSteel() as Material & Record<string, unknown>;
    return { ...base, id: current.id } as Material;
  }
  return { ...(toMaterialFields({ kind: 'preset', preset: p }) as Omit<Material, 'id'>), id: current.id, name: tp('exData.mat.steel', { g: p.name }), userDefined: false };
}

function concreteFor(starter: Starter, id: number): Material | null {
  const p = preset(starter.concrete);
  return p ? { ...(toMaterialFields({ kind: 'preset', preset: p }) as Omit<Material, 'id'>), id } : null;
}

const noGeometry = () => modelStore.nodes.size === 0 && modelStore.elements.size === 0
  && modelStore.model.quads.size === 0 && modelStore.model.plates.size === 0;

function untouched(): boolean {
  return noGeometry() && modelStore.sections.size === 1 && modelStore.materials.size === 1;
}

/** An empty model that still holds exactly a starter library, of any country. */
function onlyStarter(): boolean {
  if (!noGeometry() || modelStore.materials.size !== 2 || modelStore.sections.size !== 1 + STARTER_RECT_SECTIONS.length) return false;
  const steel = modelStore.materials.get(1), concrete = modelStore.materials.get(2);
  if (!steel || !concrete || steel.userDefined || !concrete.gradeId || !STARTER_CONCRETES.has(concrete.gradeId)) return false;
  const defaultSteel = !steel.gradeId && isTranslationOf(DEFAULT_STEEL_NAME_KEY, steel.name);
  return defaultSteel || (!!steel.gradeId && STARTER_STEELS.has(steel.gradeId));
}

/** Add the starter materials and sections to an untouched model; whether it did. */
export function seedProStarterLibrary(country = workingCountry()): boolean {
  if (!untouched()) return false;
  const starter = starterFor(country);
  modelStore.batch(() => {
    useBarsOf(country);
    modelStore.model.materials = new Map([[1, steelFor(starter)]]);
    const concrete = concreteFor(starter, 0);
    if (concrete) { const { id: _id, ...fields } = concrete; modelStore.addMaterial(fields); }
    for (const [b, h] of STARTER_RECT_SECTIONS) {
      const props = computeSectionProperties('rect', { b, h });
      if (props) modelStore.addSection({ ...props, name: generateSectionName('rect', { b, h }) } as Omit<Section, 'id'>);
    }
  });
  return true;
}

const sameRoles = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The codes of `country` in place of another country's defaults; a code the user chose stays. */
function followCountryCodes(country: string): boolean {
  const roles = modelStore.model.regulations?.roles;
  const next = regulationsForCountry(country);
  if (!roles || sameRoles(roles, next) || !countriesWithCodes().some((c) => sameRoles(roles, regulationsForCountry(c)))) return false;
  modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: next };
  return true;
}

/** The starter materials and codes of `country` in place of another country's, while the model holds nothing else; whether they changed. Not an edit: no undo step. */
export function followCountry(country = workingCountry()): boolean {
  if (!onlyStarter()) return false;
  const codes = followCountryCodes(country);
  const starter = starterFor(country);
  const steel = steelFor(starter), concrete = concreteFor(starter, 2);
  if (!concrete) return codes;
  useBarsOf(country);
  const current = modelStore.materials;
  const same = (a: Material, b: Material) => a.gradeId === b.gradeId && a.name === b.name;
  if (same(current.get(1)!, steel) && same(current.get(2)!, concrete)) return codes;
  modelStore.model.materials = new Map([[1, steel], [2, concrete]]);
  return true;
}

/** An empty project still holding the codes of a country the browser misreported takes those of the country worked in; whether it did. */
export function correctMisreportedCountry(): boolean {
  const reported = misreportedCountry();
  const roles = modelStore.model.regulations?.roles;
  if (!reported || !roles || !sameRoles(roles, regulationsForCountry(reported)) || !(untouched() || onlyStarter())) return false;
  if (onlyStarter()) return followCountry();
  modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles: regulationsForCountry(workingCountry()) };
  return true;
}
