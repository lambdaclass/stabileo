import { getMaterialPresets, type MaterialPreset } from '../../../data/material-presets';
import { concreteModulus } from '../../../data/non-metal-grades';
import { toMaterialFields, type MaterialFields } from '../../../material/material-choice';
import { isPlainObject } from '../actions';
import { AiActionError } from '../limits';

export const MATERIAL_FAMILIES = { steel: 'acero', concrete: 'hormigon', timber: 'madera', aluminium: 'aluminio', stainless: 'inox', 'cold-formed': 'conformado' } as const;
export type MaterialFamilyName = keyof typeof MATERIAL_FAMILIES;

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

const NOISE = /\b(hormig[oó]n|armado|concreto|concrete|reinforced|acero|steel|a[cç]o|stahl|beton|madera|timber|wood|grado|grade|clase|class|de|of)\b/gi;

/** The region of the project's codes, whose grade is taken when a designation names more than one. */
export interface GradePreference { region?: string }

export function gradesNamed(name: string, prefer: GradePreference = {}, family?: MaterialFamilyName): MaterialPreset[] {
  const presets = getMaterialPresets().filter((p) => !family || p.category === MATERIAL_FAMILIES[family]);
  const wanted = [fold(name), fold(name.replace(NOISE, ' '))].filter(Boolean);
  const alias = (p: MaterialPreset) => [p.gradeId ?? '', p.name, ...(p.category === 'hormigon' ? [p.name.split('/')[0]!, p.name.replace(/psi/i, '')] : [])].map(fold);
  const rank = (p: MaterialPreset) => (prefer.region && p.region === prefer.region ? 0 : 1);
  const hits = presets.filter((p) => alias(p).some((a) => a !== '' && wanted.includes(a)));
  return hits.sort((a, b) => rank(a) - rank(b));
}

/** The grade a designation names; C30 names a concrete and a timber in the same standards, and the difference is asked for, never guessed. */
export function gradeNamed(name: string, prefer: GradePreference = {}, family?: MaterialFamilyName): MaterialPreset | undefined {
  const hits = gradesNamed(name, prefer, family), first = hits[0];
  const other = first && hits.find((p) => p.category !== first.category && (p.region === first.region || first.region !== prefer.region));
  if (!other) return first;
  const called = (p: MaterialPreset) => `${Object.entries(MATERIAL_FAMILIES).find(([, c]) => c === p.category)?.[0] ?? p.category} (${p.name})`;
  throw new AiActionError(`${JSON.stringify(name)} is both a ${called(first)} and a ${called(other)}; give it with its family, as {"grade": ${JSON.stringify(name)}, "family": "concrete"}`);
}

function concreteOf(fc: number, prefer: GradePreference): MaterialPreset | undefined {
  const all = getMaterialPresets().filter((p) => p.category === 'hormigon');
  const own = all.filter((p) => p.region === prefer.region);
  const pool = own.length ? own : all.filter((p) => p.region === 'AR');
  return pool.find((p) => Math.abs((p.fc ?? 0) - fc) <= 0.05 * fc);
}

const DEFAULTS: Readonly<Record<MaterialFamilyName, { e: number; nu: number; rho: number }>> = {
  steel: { e: 200000, nu: 0.3, rho: 78.5 },
  'cold-formed': { e: 200000, nu: 0.3, rho: 78.5 },
  stainless: { e: 193000, nu: 0.3, rho: 79 },
  concrete: { e: 0, nu: 0.2, rho: 25 },
  timber: { e: 11000, nu: 0.3, rho: 4.2 },
  aluminium: { e: 70000, nu: 0.33, rho: 27 },
};

export const MATERIAL_INPUT_DOC = 'either grade, a catalogued designation ("H-30", "C25/30", "f\'c 4000 psi", "M25", "F-24", "S355", "A572 Gr.50", "GL24h", "6061-T6"), or family (steel, concrete, timber, aluminium, stainless, cold-formed) with fc for a concrete or fy for a metal, MPa; for any other material name with e (MPa), nu, rho (kN/m³) and, when it has them, fy, fu, fc (MPa) and alpha (1/°C)';

const isFamily = (v: unknown): v is MaterialFamilyName => typeof v === 'string' && Object.hasOwn(MATERIAL_FAMILIES, v);

export const MATERIAL_KEYS = ['grade', 'family', 'name', 'e', 'nu', 'rho', 'fy', 'fu', 'fc', 'alpha'] as const;

/** A field the definition does not have changes nothing if it is dropped, and the one who wrote it believes it was set. */
export function refuseUnknown(input: Record<string, unknown>, known: readonly string[], what: string): void {
  const extra = Object.keys(input).filter((k) => !known.includes(k));
  if (extra.length) throw new AiActionError(`${what} has no ${extra.join(', ')}; it takes ${known.join(', ')}`);
}

/** What a material the assistant names or describes is, as the app's own material dialog would write it. */
export function materialFields(raw: unknown, prefer: GradePreference = {}): MaterialFields & { fc?: number; userDefined?: boolean } {
  const input = typeof raw === 'string' ? { grade: raw } : raw;
  if (!isPlainObject(input)) throw new AiActionError('a material must be a grade name or an object');
  refuseUnknown(input, MATERIAL_KEYS, 'a material');
  if (input.family !== undefined && !isFamily(input.family)) throw new AiActionError(`material family ${JSON.stringify(input.family)} is not one of ${Object.keys(MATERIAL_FAMILIES).join(', ')}`);
  const family = isFamily(input.family) ? input.family : undefined;
  const own = (['e', 'nu', 'rho', 'fy', 'fu', 'fc', 'alpha'] as const).filter((k) => input[k] !== undefined);
  for (const k of own) if (num(input[k]) === undefined || (k !== 'alpha' && num(input[k])! <= 0 && k !== 'nu')) throw new AiActionError(`material ${k} must be a positive number`);
  const label = typeof input.name === 'string' && input.name.trim() ? input.name.trim() : undefined;

  const called = typeof input.grade === 'string' ? input.grade : own.length === 0 ? label : undefined;
  if (called !== undefined) {
    const hit = gradeNamed(called, prefer, family);
    if (hit) return { ...toMaterialFields({ kind: 'preset', preset: hit }), ...(typeof input.grade === 'string' && label ? { name: label } : {}) };
    if (own.length === 0) throw new AiActionError(`no catalogued grade is called ${JSON.stringify(called)}; give another designation, or its family with fc or fy, or its e, nu, rho and strength`);
  }
  const fc = num(input.fc) ?? (family === 'concrete' ? num(input.fy) : undefined);
  if (family === 'concrete' && fc !== undefined && num(input.e) === undefined) {
    const known = concreteOf(fc, prefer);
    if (known) return { ...toMaterialFields({ kind: 'preset', preset: known }), ...(label ? { name: label } : {}) };
  }
  const base = family ? DEFAULTS[family] : undefined;
  const e = num(input.e) ?? (family === 'concrete' && fc !== undefined ? concreteModulus(prefer.region, fc) : base?.e);
  const nu = num(input.nu) ?? base?.nu, rho = num(input.rho) ?? base?.rho;
  if (!e || nu === undefined || rho === undefined) throw new AiActionError('a material that is not catalogued needs e (MPa), nu and rho (kN/m³), or its family');
  if (nu < 0 || nu >= 0.5) throw new AiActionError('material nu must be at least 0 and below 0.5');
  const strength = fc ?? num(input.fy);
  if (family && strength === undefined) throw new AiActionError(`a ${family} needs its strength: ${family === 'concrete' ? 'fc' : 'fy'}, MPa`);
  const custom = toMaterialFields({ kind: 'custom', name: label ?? (called || `${family ?? 'material'} ${strength ?? ''}`.trim()), e, nu, rho, ...(strength !== undefined ? { fy: strength } : {}), ...(num(input.alpha) !== undefined ? { alpha: num(input.alpha)! } : {}) });
  return { ...custom, ...(num(input.fu) !== undefined ? { fu: num(input.fu)! } : {}), ...(fc !== undefined ? { fc } : {}), userDefined: true };
}
