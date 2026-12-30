/**
 * Narrowing the material catalogue the way the section catalogue is narrowed: every code and
 * country, one design code, or one country, then by kind of material. The designation a user
 * sees is the one their country's standard gives, so a code or a country is how they enter.
 */
import { MATERIAL_CATEGORIES, categoryFamily, type MaterialPreset } from '../data/material-presets';
import {
  MATERIAL_DESIGN_CODES, codesForMode, gradesForCode, type DesignCode, type GradeFamily,
} from '../data/structural-grades';
import { concreteCodes, timberCodes } from '../data/non-metal-grades';

export type MaterialScope = 'all' | `code:${string}` | `region:${string}`;

export interface MaterialCode {
  id: string;
  name: string;
  /** The picker category the code governs. */
  category: MaterialPreset['category'];
}

const CATEGORY_OF_FAMILY: Record<GradeFamily, MaterialPreset['category']> = {
  'hot-rolled': 'acero', 'cold-formed': 'conformado', stainless: 'inox', aluminium: 'aluminio',
};

/** Every design code the catalogue can be narrowed to, metals first, then concrete and timber. */
export function materialCodes(pro: boolean): MaterialCode[] {
  const metals = codesForMode(MATERIAL_DESIGN_CODES, pro).flatMap((c) =>
    c.families.map((f) => ({ id: `${c.id}:${f}`, name: c.name, category: CATEGORY_OF_FAMILY[f] })),
  );
  return [
    ...metals,
    ...concreteCodes().map((name) => ({ id: `concrete:${name}`, name, category: 'hormigon' as const })),
    ...timberCodes().map((name) => ({ id: `timber:${name}`, name, category: 'madera' as const })),
  ];
}

/** The countries the given presets come from, in the order the catalogue lists them. */
export function materialRegions(presets: readonly MaterialPreset[]): string[] {
  const order = ['AR', 'EU', 'US', 'BR', 'AU', 'IN', 'JP', 'CN', 'ZA', 'CL'];
  const present = new Set(presets.map((p) => p.region).filter((r): r is NonNullable<typeof r> => !!r));
  return order.filter((r) => present.has(r as never));
}

const metalCode = (id: string): { code: DesignCode; family: GradeFamily } | null => {
  const at = id.lastIndexOf(':');
  const code = MATERIAL_DESIGN_CODES.find((c) => c.id === id.slice(0, at));
  const family = id.slice(at + 1) as GradeFamily;
  return code && code.families.includes(family) ? { code, family } : null;
};

const ALLOWED = new Map<string, Set<string>>();

/** Whether a preset belongs to a scope. A code reaches only the material it governs. */
export function inMaterialScope(p: MaterialPreset, scope: MaterialScope): boolean {
  if (scope === 'all') return true;
  if (scope.startsWith('region:')) return p.region === scope.slice('region:'.length);
  const id = scope.slice('code:'.length);
  if (id.startsWith('concrete:')) return p.category === 'hormigon' && p.standard === id.slice('concrete:'.length);
  if (id.startsWith('timber:')) return p.category === 'madera' && p.standard === id.slice('timber:'.length);
  const m = metalCode(id);
  if (!m || categoryFamily(p.category) !== m.family) return false;
  let allowed = ALLOWED.get(id);
  if (!allowed) ALLOWED.set(id, (allowed = new Set(gradesForCode(m.code, m.family).map((g) => g.id))));
  return !!p.gradeId && allowed.has(p.gradeId);
}

/** The grade family and design code a metal scope implies, for the grade database's own query. */
export function metalScope(scope: MaterialScope): { family: GradeFamily; designCodeId: string } | null {
  if (!scope.startsWith('code:')) return null;
  const m = metalCode(scope.slice('code:'.length));
  return m ? { family: m.family, designCodeId: m.code.id } : null;
}

/** The category a code scope pins, so the material control can follow it. */
export function scopeCategory(scope: MaterialScope, pro: boolean): MaterialPreset['category'] | null {
  if (!scope.startsWith('code:')) return null;
  return materialCodes(pro).find((c) => `code:${c.id}` === scope)?.category ?? null;
}

/** Presets grouped by kind of material, in the catalogue's order. */
export function presetsByCategory(
  presets: readonly MaterialPreset[],
): { category: MaterialPreset['category']; labelKey: string; presets: MaterialPreset[] }[] {
  return MATERIAL_CATEGORIES
    .map((c) => ({ category: c.id, labelKey: c.label, presets: presets.filter((p) => p.category === c.id) }))
    .filter((g) => g.presets.length > 0);
}
