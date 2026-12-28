/**
 * Narrowing the catalogue before choosing from it: by design code or by country, then by family.
 *
 * One model for every picker, so the Basic and PRO section dialogs differ only in how much they
 * show about each profile. It works over a `ProfileSource`, never over the tables, for the reason
 * the source exists: a project library or a server can stand behind the same controls.
 */
import type { ProfileFamily } from '../data/steel-profiles';
import type { SectionSeries, StandardsBody } from '../data/section-catalog';
import type { ProfileQuery, ProfileSource } from './catalogue';

export type CatalogueRegion = 'AR' | 'EU' | 'GB' | 'US' | 'BR' | 'AU' | 'IN' | 'JP' | 'CN' | 'MX' | 'EC' | 'CL' | 'BD' | 'VN' | 'CO' | 'PE' | 'PH';

/**
 * A country or region is the set of bodies that publish its dimensional standards.
 *
 * Read on the ROW, not the family: the angles hold European and Argentine rows under one family,
 * and Argentina's catalogue includes its own. `gradeRegion` is whose steels a profile chosen from
 * here arrives in.
 */
export const CATALOGUE_REGIONS: readonly { id: CatalogueRegion; bodies: readonly StandardsBody[]; gradeRegion: string }[] = [
  { id: 'AR', bodies: ['IRAM-IAS', 'Pentaka'], gradeRegion: 'AR' },
  { id: 'EU', bodies: ['CEN', 'DIN'], gradeRegion: 'EU' },
  { id: 'GB', bodies: ['BSI'], gradeRegion: 'EU' },
  { id: 'US', bodies: ['ASTM/AISC'], gradeRegion: 'US' },
  { id: 'BR', bodies: ['ABNT'], gradeRegion: 'BR' },
  { id: 'AU', bodies: ['SA/SNZ'], gradeRegion: 'AU' },
  { id: 'IN', bodies: ['BIS'], gradeRegion: 'IN' },
  { id: 'JP', bodies: ['JISC'], gradeRegion: 'JP' },
  { id: 'CN', bodies: ['SAC'], gradeRegion: 'CN' },
  { id: 'MX', bodies: ['Ternium'], gradeRegion: 'US' },
  { id: 'EC', bodies: ['INEN', 'Kubiec', 'IPAC'], gradeRegion: 'US' },
  { id: 'CL', bodies: ['Cintac'], gradeRegion: 'US' },
  { id: 'BD', bodies: ['BSTI'], gradeRegion: 'US' },
  { id: 'VN', bodies: ['STAMEQ'], gradeRegion: 'JP' },
  { id: 'CO', bodies: ['Colmena'], gradeRegion: 'US' },
  { id: 'PE', bodies: ['Aceros Arequipa'], gradeRegion: 'US' },
  { id: 'PH', bodies: ['BPS'], gradeRegion: 'US' },
];

/** Everything, one design code, or one country — written as the value a `<select>` carries. */
export type CatalogueScope = 'all' | `code:${string}` | `region:${CatalogueRegion}`;

export const SERIES_ORDER: readonly SectionSeries[] = ['i-beam', 'channel', 'angle', 'tee', 'hollow', 'bar'];

const region = (scope: CatalogueScope) =>
  scope.startsWith('region:') ? CATALOGUE_REGIONS.find((r) => `region:${r.id}` === scope) ?? null : null;

/** The query a scope adds to whatever else the picker filters on. */
export function scopeQuery(scope: CatalogueScope): Pick<ProfileQuery, 'designCode' | 'standardsBodies'> {
  if (scope.startsWith('code:')) return { designCode: scope.slice('code:'.length) };
  const r = region(scope);
  return r ? { standardsBodies: r.bodies } : {};
}

/** The families with at least one row in scope, in the source's own order. */
export function scopeFamilies(source: ProfileSource, scope: CatalogueScope): ProfileFamily[] {
  if (scope === 'all') return [...source.families()];
  const present = new Set(source.list(scopeQuery(scope)).map((e) => e.family));
  return source.families().filter((f) => present.has(f));
}

/** Whose steels a profile picked in this scope arrives in, or null for no particular country. */
export function scopeGradeRegion(source: ProfileSource, scope: CatalogueScope): string | null {
  if (scope.startsWith('code:')) {
    const id = scope.slice('code:'.length);
    const code = source.designCodes().find((c) => c.id === id);
    return code?.gradeRegion ?? code?.region ?? null;
  }
  return region(scope)?.gradeRegion ?? null;
}

export function familyName(source: ProfileSource, family: ProfileFamily): string {
  return source.classify(family).label ?? family;
}

/** Every standard the family's rows come from, as one line. */
export function familyStandard(source: ProfileSource, family: ProfileFamily): string {
  return source.standards(family).join(' / ');
}

const REGIONS_OF = new WeakMap<ProfileSource, Map<ProfileFamily, CatalogueRegion[]>>();

/** The countries a family's rows are published in. */
export function familyRegions(source: ProfileSource, family: ProfileFamily): CatalogueRegion[] {
  let bySource = REGIONS_OF.get(source);
  if (!bySource) REGIONS_OF.set(source, (bySource = new Map()));
  let regions = bySource.get(family);
  if (!regions) {
    const bodies = new Set(source.list({ families: [family] }).flatMap((e) => [e.standardsBody, ...e.editions.map((x) => x.standardsBody)]));
    regions = CATALOGUE_REGIONS.filter((r) => r.bodies.some((b) => bodies.has(b))).map((r) => r.id);
    bySource.set(family, regions);
  }
  return regions;
}

const CODES_OF = new WeakMap<ProfileSource, Map<ProfileFamily, { id: string; label: string }[]>>();

/** The design codes whose picker lists the family. */
export function codesOffering(source: ProfileSource, family: ProfileFamily): { id: string; label: string }[] {
  let byFamily = CODES_OF.get(source);
  if (!byFamily) {
    byFamily = new Map();
    for (const c of source.designCodes()) {
      for (const f of scopeFamilies(source, `code:${c.id}`)) byFamily.set(f, [...(byFamily.get(f) ?? []), c]);
    }
    CODES_OF.set(source, byFamily);
  }
  return byFamily.get(family) ?? [];
}

const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '').toLowerCase();

/**
 * Whether a typed query names the family: by its id or label, a standard it is published to, a
 * country it comes from (in the reader's language, through `regionName`), or a design code that
 * offers it.
 */
export function familyMatches(
  source: ProfileSource,
  family: ProfileFamily,
  query: string,
  regionName: (r: CatalogueRegion) => string,
): boolean {
  const q = fold(query);
  if (!q) return true;
  const codes = codesOffering(source, family);
  const hay = [
    family,
    familyName(source, family),
    familyStandard(source, family),
    source.classify(family).standardsBody,
    ...familyRegions(source, family).map(regionName),
    ...codes.map((c) => c.label),
  ];
  return hay.some((h) => fold(h).includes(q));
}

/** Families grouped by the shape of section they are, in the order a handbook reads. */
export function familiesBySeries(
  source: ProfileSource,
  families: readonly ProfileFamily[],
): { series: SectionSeries; families: ProfileFamily[] }[] {
  return SERIES_ORDER
    .map((series) => ({ series, families: families.filter((f) => source.classify(f).series === series) }))
    .filter((g) => g.families.length > 0);
}
