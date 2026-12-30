import { AiActionError } from './capabilities/limits';
import { t, tp } from '../i18n';
import { te } from '../i18n/engine-text';
import type { Enclosure } from '../codes/cirsoc102/wind';
import { FAMILY_STACKS, loadFamilyOfRegulations } from '../codes/families/stacks';
import type { ProjectRegulations } from '../codes/roles';
import { SITE_FIELDS, type SiteField, type SiteRole, type SiteValue } from './site/fields';

export type { SiteField, SiteRole, SiteValue } from './site/fields';

/** Where a building stands, and what each of the project's codes reads off that place. */
export interface Site {
  /** The place as named: a city, a town, an address. */
  place: string;
  enclosure: SiteEnclosure;
  /** By adapter id, the values of that code's own input. */
  codes: Record<string, Record<string, SiteValue>>;
  /** Parameters the codes ask for and nobody could give: the loads that read them are left out, and say so. */
  unread?: string[];
}

export type SiteEnclosure = Extract<Enclosure, 'enclosed' | 'partiallyEnclosed'>;
export const ENCLOSURES: readonly SiteEnclosure[] = ['enclosed', 'partiallyEnclosed'];
export const SITE_ROLES: readonly SiteRole[] = ['basis', 'wind', 'snow', 'seismic'];

/** The code each role of the site is read by; a role the project leaves unbound takes its family's code. */
export type SiteCodes = Readonly<Record<SiteRole, string | null>>;

export function siteCodesOf(reg: ProjectRegulations): SiteCodes {
  const family = loadFamilyOfRegulations(reg);
  const of = (role: SiteRole) => reg[role]?.adapterId ?? (family ? FAMILY_STACKS[family][role] ?? null : null);
  return { basis: of('basis'), wind: of('wind'), snow: of('snow'), seismic: of('seismic') };
}

/** Every value the project's codes read off a site, code by code. */
export const fieldsOf = (codes: SiteCodes): Array<{ adapterId: string; field: SiteField }> =>
  SITE_ROLES.flatMap((role) => { const adapterId = codes[role]; return adapterId ? (SITE_FIELDS[adapterId] ?? []).map((field) => ({ adapterId, field })) : []; });

const fail = (detail: string): never => { throw new AiActionError(tp('ai.bld.bad', { detail })); };

/** A value as the code's input keeps it, or the reason it is no value of it. */
function valueOf(v: unknown, f: SiteField): SiteValue {
  if (f.options) {
    const hit = f.options.find((o) => o === v || String(o).toLowerCase() === String(v).trim().toLowerCase());
    if (hit === undefined) fail(`site.${f.param} must be one of ${f.options.join(', ')}`);
    return hit!;
  }
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(`site.${f.param} must be a number`);
  if (f.range && ((v as number) < f.range[0] || (v as number) > f.range[1])) fail(`site.${f.param} must be between ${f.range[0]} and ${f.range[1]}${f.unit ? ` ${f.unit}` : ''}`);
  return stored(v as number, f);
}

const stored = (v: number, f: SiteField): number => (f.scale ? +(v * f.scale).toFixed(6) : v);
/** A stored value in the unit the tool and the person give it in. */
export const shown = (v: SiteValue, f: SiteField): SiteValue => (f.scale && typeof v === 'number' ? +(v / f.scale).toFixed(6) : v);

const inForce = (v: SiteValue, f: SiteField, place: string): SiteValue => (f.current && typeof v === 'number' ? f.current(place, v) : v);

const absent = (v: unknown) => v === undefined || v === null || v === '';

const found = (adapterId: string, place: string): Set<string> =>
  new Set((SITE_FIELDS[adapterId] ?? []).flatMap((f) => (f.find?.(place) !== undefined ? f.gives ?? [] : [])));

/** The site of a tool call under the project's codes, or undefined when the call gives none. */
export function parseSite(v: unknown, codes: SiteCodes): Site | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'object' || Array.isArray(v)) fail('site must be an object');
  const o = v as Record<string, unknown>;
  const place = typeof o.place === 'string' ? o.place.trim() : '';
  if (!place) fail('site.place is required');
  const enclosure = absent(o.enclosure) ? 'enclosed' : ENCLOSURES.find((e) => e === o.enclosure) ?? fail(`site.enclosure must be one of ${ENCLOSURES.join(', ')}`);
  const unread = Array.isArray(o.unread) ? o.unread.filter((x): x is string => typeof x === 'string') : [];
  const site: Site = { place, enclosure, codes: {}, ...(unread.length ? { unread } : {}) }, lacks = new Map<string, string>();
  for (const { adapterId, field } of fieldsOf(codes)) {
    const read = found(adapterId, place).has(field.key) || unread.includes(field.param) ? undefined
      : field.find ? field.find(place)
      : absent(o[field.param]) ? field.fallback : inForce(valueOf(o[field.param], field), field, place);
    if (read !== undefined) (site.codes[adapterId] ??= {})[field.key] = read;
    else if (missing(site, adapterId, field) && !unread.includes(field.param)) lacks.set(field.param, `site.${field.param} is required: ${field.description}`);
  }
  if (lacks.size) fail([...lacks.values()].join('; '));
  return site;
}

const missing = (site: Site, adapterId: string, f: SiteField): boolean =>
  !!f.required && site.codes[adapterId]?.[f.key] === undefined && !found(adapterId, site.place).has(f.key);

/** What a code needs of the site and does not have, by label. */
export const missingIn = (site: Site, adapterId: string): SiteField['label'][] =>
  (SITE_FIELDS[adapterId] ?? []).filter((f) => missing(site, adapterId, f)).map((f) => f.label);

/** A call's site with every value its codes can read, and the rest named: the call after a refused one is never refused for them. */
export function readableSite(v: unknown, codes: SiteCodes): unknown {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  if (typeof o.place !== 'string' || !o.place.trim()) return undefined;
  const out: Record<string, unknown> = { place: o.place, enclosure: ENCLOSURES.find((e) => e === o.enclosure) ?? 'enclosed' };
  const unread = new Set<string>();
  for (const { adapterId, field } of fieldsOf(codes)) {
    if (field.find || found(adapterId, o.place).has(field.key)) continue;
    if (absent(o[field.param])) { if (field.required) unread.add(field.param); continue; }
    try {
      valueOf(o[field.param], field);
      out[field.param] = o[field.param];
    } catch {
      if (field.required) unread.add(field.param);
    }
  }
  for (const param of unread) delete out[param];
  return { ...out, ...(unread.size ? { unread: [...unread] } : {}) };
}

/** The site back as a tool's parameter, for another tool to take. */
export function siteInput(site: Site): Record<string, unknown> {
  const out: Record<string, unknown> = { place: site.place, enclosure: site.enclosure, ...(site.unread ? { unread: site.unread } : {}) };
  for (const [adapterId, values] of Object.entries(site.codes)) {
    for (const f of SITE_FIELDS[adapterId] ?? []) if (!f.find && values[f.key] !== undefined) out[f.param] = shown(values[f.key]!, f);
  }
  return out;
}

/** One value of the site changed by hand, in every code that reads it. */
export function withSiteValue(site: Site, param: string, v: number): Site {
  const codes = { ...site.codes };
  for (const [adapterId, values] of Object.entries(site.codes)) {
    for (const f of SITE_FIELDS[adapterId] ?? []) {
      if (f.param !== param || f.find || values[f.key] === undefined) continue;
      const bounded = f.range ? Math.min(Math.max(v, f.range[0]), f.range[1]) : v;
      const numbers = f.options?.filter((x): x is number => typeof x === 'number');
      const taken = numbers?.length ? numbers.reduce((best, x) => (Math.abs(x - bounded) < Math.abs(best - bounded) ? x : best)) : bounded;
      codes[adapterId] = { ...codes[adapterId], [f.key]: stored(f.integer ? Math.round(taken) : taken, f) };
    }
  }
  return { ...site, codes };
}

export interface SiteReading { param: string; label: string; value: SiteValue; unit: string; editable: boolean; fromTable: boolean }

/** What a role's code read off the site, for the person to check. */
export function readingsOf(site: Site, adapterId: string): SiteReading[] {
  const values = site.codes[adapterId] ?? {}, fields = SITE_FIELDS[adapterId] ?? [];
  return fields.flatMap((f): SiteReading[] => {
    const v = values[f.key];
    if (v === undefined) return [];
    return [{ param: f.param, label: typeof f.label === 'string' ? f.label : te(f.label), value: f.find ? site.place.split(',')[0]!.trim() : f.optionKey ? t(`${f.optionKey}${v}`) : shown(v, f), unit: f.unit ?? '', editable: !f.find && typeof v === 'number', fromTable: !!f.find }];
  });
}

/** What the assistant is asked for: the place, and each value the project's codes read off it. */
export function siteSchema(codes: SiteCodes, titles: Partial<Record<SiteRole, string>> = {}) {
  const properties: Record<string, unknown> = {
    place: { type: 'string', description: 'The place as the person named it: city, and province, state or department, e.g. "Rosario, Santa Fe"' },
    enclosure: { type: 'string', enum: [...ENCLOSURES], description: 'enclosed: cladding all round, the usual shed; partiallyEnclosed: a large opening on one wall (a gate left open, an open front). Default enclosed' },
  };
  const required = new Set(['place']);
  for (const { field: f } of fieldsOf(codes)) {
    if (f.find) continue;
    if (f.required) required.add(f.param);
    if (properties[f.param]) continue;
    const numeric = f.options ? f.options.every((x) => typeof x === 'number') : true;
    properties[f.param] = {
      type: numeric ? (f.integer ? 'integer' : 'number') : 'string', ...(f.options ? { enum: [...f.options] } : {}), description: f.description,
    };
  }
  const by = [titles.wind && `the wind (${titles.wind})`, titles.snow && `the snow or hail (${titles.snow})`, titles.seismic && `the earthquake (${titles.seismic})`].filter(Boolean).join(', ');
  return {
    type: 'object',
    description: `Where the building stands: it sets ${by || 'the wind'} the app generates by this project's codes. Give it whenever the place is known, reading each value off those codes for that place. Leave it out only when nobody said where; the model then carries gravity loads alone`,
    properties, required: [...required],
  };
}

export const readingText = (r: SiteReading, format: (n: number) => string): string =>
  `${r.label} ${typeof r.value === 'number' ? format(r.value) : r.value}${r.unit ? ` ${r.unit}` : ''}`;
