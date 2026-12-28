import { CONCRETE } from '../../../data/non-metal-grades';
import { getMaterialPresets } from '../../../data/material-presets';
import { toMaterialFields } from '../../../material/material-choice';
import { familyOfMaterial } from '../../../model/building/typology-defaults';
import { AiActionError } from '../limits';
import { isPlainObject } from '../actions';
import type { Json } from '../snapshot-json';
import { gradeNamed, materialFields } from './define-material';
import { sectionFields } from './define-section';
import { casesOf, combosOf, idsNamed } from './select';
import { type Data, type Entry, entries, fold, idOf, placeRow, SECTION_IS } from './snap';

/** The materials a project works in when a change names none: the ones its codes are from. */
export interface EditAids { region?: string; concreteGrade: string; steelGrade: string; leftHand?: boolean; /** The adapter of the code the project combines its loads by. */ basis?: string }
export const DEFAULT_GRADES: EditAids = { concreteGrade: 'cirsoc-h25', steelGrade: 'astm-a36' };

const isConcrete = (m: Data) => familyOfMaterial(m as never) === 'concrete';
const isSteel = (m: Data) => familyOfMaterial(m as never) === 'steel';

export const isConcreteShape = (s: Data | undefined): boolean => String((s?.built as { shapeType?: string } | undefined)?.shapeType ?? '').startsWith('concrete-');
export const isProfile = (s: Data | undefined): boolean => !!s && (s.composition !== undefined || s.profileFamily !== undefined);

/** Finds, or writes into the model, the section, material or load case a change speaks of. */
export class Refs {
  private readonly defined = new Map<string, number>();
  constructor(private readonly snap: Json, private readonly aids: EditAids) {}

  private rows(key: 'sections' | 'materials'): readonly Entry[] { return entries(this.snap, key); }

  private known(key: 'sections' | 'materials', ref: string | number): number | undefined {
    const latest = typeof ref === 'string' ? this.defined.get(`${key}:${fold(ref)}`) : undefined;
    return latest ?? [...idsNamed(this.rows(key), ref)][0];
  }

  private place(key: 'sections' | 'materials', fields: Data, compare: readonly string[]): number {
    const id = placeRow(this.snap, key, fields, compare);
    this.defined.set(`${key}:${fold(String(fields.name))}`, id);
    return id;
  }

  /** The model's section of that name or id, if it has one. */
  knownSection(ref: string | number): number | undefined { return this.known('sections', ref); }

  readonly material = (ref: unknown): number => {
    if (typeof ref === 'number' || typeof ref === 'string') {
      const hit = this.known('materials', ref);
      if (hit !== undefined) return hit;
      if (typeof ref === 'number') throw new AiActionError(`material ${ref} is not in the model`);
      const grade = gradeNamed(ref, this.aids);
      const placed = grade && this.rows('materials').find(([, d]) => d.gradeId !== undefined && d.gradeId === grade.gradeId);
      if (placed) return placed[0];
      if (!grade && /^(hormig|concret|beton|bet[aã]o|calcestr)/i.test(ref.trim())) return this.concrete();
      if (!grade && /^(acero|steel|stahl|acier|a[cç]o|acciaio)$/i.test(ref.trim())) return this.steel();
    }
    if (isPlainObject(ref) && Object.keys(ref).length === 1 && ref.name !== undefined) return this.material(ref.name as string);
    return this.place('materials', materialFields(ref, this.aids) as unknown as Data, ['e', 'fy', 'rho']);
  };

  readonly section = (ref: unknown): number => {
    if (typeof ref === 'number' || typeof ref === 'string') {
      const hit = this.known('sections', ref);
      if (hit !== undefined) return hit;
      if (typeof ref === 'number') throw new AiActionError(`section ${ref} is not in the model`);
    }
    if (isPlainObject(ref) && Object.keys(ref).length === 1 && ref.name !== undefined) return this.section(ref.name as string);
    return this.place('sections', this.defineSection(ref), SECTION_IS);
  };

  defineSection(ref: unknown): Data {
    return sectionFields(ref, (m) => {
      const id = this.material(m), d = this.rows('materials').find(([i]) => i === id)![1];
      return { id, e: Number(d.e), nu: Number(d.nu ?? 0.3) };
    }) as unknown as Data;
  }
  defineMaterial(ref: unknown): Data { return materialFields(ref, this.aids) as unknown as Data; }

  placeSection(fields: Data): number { return this.place('sections', fields, SECTION_IS); }
  addSection(ref: unknown): number { return this.place('sections', this.defineSection(ref), SECTION_IS); }
  addMaterial(ref: unknown): number { return this.place('materials', this.defineMaterial(ref), ['e', 'fy', 'rho']); }

  private of(test: (m: Data) => boolean, gradeId: string): number {
    const have = this.rows('materials').find(([, m]) => test(m));
    if (have) return have[0];
    const preset = getMaterialPresets().find((p) => p.gradeId === gradeId);
    if (!preset) throw new AiActionError(`grade ${gradeId} is not catalogued`);
    return this.place('materials', toMaterialFields({ kind: 'preset', preset }) as unknown as Data, ['e', 'fy']);
  }
  concrete(): number { return this.of(isConcrete, CONCRETE.some((c) => c.id === this.aids.concreteGrade) ? this.aids.concreteGrade : DEFAULT_GRADES.concreteGrade); }
  steel(): number { return this.of(isSteel, this.aids.steelGrade); }

  /** The material a member of this section takes when the change names none and the one it has cannot be it. */
  materialFor(sectionId: number, now: number | undefined): number {
    const section = this.rows('sections').find(([id]) => id === sectionId)?.[1], has = this.rows('materials').find(([id]) => id === now)?.[1];
    const family = has && familyOfMaterial(has as never);
    if (isConcreteShape(section) && family !== 'concrete' && family !== 'timber') return this.concrete();
    if (isProfile(section) && (!has || family === 'concrete' || family === 'timber')) return this.steel();
    return now ?? this.rows('materials')[0]?.[0] ?? this.steel();
  }
  isSteelMaterial(id: number): boolean { const m = this.rows('materials').find(([i]) => i === id)?.[1]; return !!m && isSteel(m); }

  readonly loadCase = (ref: unknown): number => {
    const cases = casesOf(this.snap);
    const hit = typeof ref === 'number' || typeof ref === 'string' ? [...idsNamed(cases, ref)][0] ?? cases.find(([, c]) => c.type === ref)?.[0] : undefined;
    if (hit !== undefined) return hit;
    throw new AiActionError(`load case ${JSON.stringify(ref)} is not in the model (${cases.map(([id, c]) => `${id} ${c.name}`).join(', ') || 'it has none'}); add it first with {do: "add", what: "load_case"}`);
  };
  readonly combination = (ref: unknown): number => {
    const combos = combosOf(this.snap), hit = typeof ref === 'number' || typeof ref === 'string' ? [...idsNamed(combos, ref)][0] : undefined;
    if (hit !== undefined) return hit;
    throw new AiActionError(`combination ${JSON.stringify(ref)} is not in the model (${combos.map(([id, c]) => `${id} ${c.name}`).join(', ') || 'it has none'})`);
  };
  firstCase(): number { return casesOf(this.snap)[0]?.[0] ?? 1; }
  factors(raw: unknown): Array<{ caseId: number; factor: number }> {
    return (raw as Array<{ case: unknown; factor: number }>).map((x) => ({ caseId: this.loadCase(x.case), factor: x.factor }));
  }
  exists(key: string, id: unknown): boolean { return entries(this.snap, key).some(([i]) => i === idOf(id)); }
}

/** The steel a new model takes when nobody says one: the grade of the project's codes, when it is another than the generators' own. */
export function projectSteel(aids: EditAids): Data | null {
  if (aids.steelGrade === DEFAULT_GRADES.steelGrade) return null;
  const preset = getMaterialPresets().find((p) => p.gradeId === aids.steelGrade);
  return preset ? (toMaterialFields({ kind: 'preset', preset }) as unknown as Data) : null;
}

/** Gives each of these members, all of them unless said, the material its section calls for: concrete to a concrete section, steel to a profile. */
export function fitMaterials(snap: Json, aids: EditAids, only?: (id: number) => boolean): void {
  const refs = new Refs(snap, aids);
  for (const [id, e] of entries(snap, 'elements')) if (!only || only(id)) e.materialId = refs.materialFor(idOf(e.sectionId), e.materialId === undefined ? undefined : idOf(e.materialId));
}
