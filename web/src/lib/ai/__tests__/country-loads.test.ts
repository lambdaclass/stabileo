import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { regulationsStore } from '../../store/regulations.svelte';
import { setWorkingCountry } from '../../store/working-country';
import { JURISDICTIONS, type Jurisdiction } from '../../codes/jurisdictions';
import { loadCodeFor } from '../../codes/families';
import type { EngineMessage } from '../../codes/message';
import { te } from '../../i18n/engine-text';
import { generatedAssumptions } from '../assumptions';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { placeGenerated } from '../generated-place';
import { fieldsOf, siteCodesOf } from '../site';
import { COUNTRY_ACTIONS, COUNTRY_SITES, TOOL_CALLS } from './country-cases';

type Country = Jurisdiction['id'];
const COUNTRIES = JURISDICTIONS.map((j) => j.id);
const ROLE_OF: Record<string, 'wind' | 'snow' | 'seismic'> = { W: 'wind', S: 'snow', E: 'seismic' };
const OTHER_CODES = /CIRSOC|INPRES|IRAM/;

const open = (c: Country) => { uiStore.analysisMode = 'pro'; setWorkingCountry(c); modelStore.clear(); historyStore.clear(); };
const placeShed = (site: Record<string, unknown>) => {
  const o = outcomeFromToolCall('create_shed', { ...TOOL_CALLS.create_shed, site, interpretation: 'x' }, undefined, true);
  if (o?.kind !== 'generated') throw new Error(`create_shed answered ${o?.kind}`);
  const placed = placeGenerated(o.spec, '2026-12-25T00:00:00Z');
  return { ...placed, rows: generatedAssumptions(o.spec, '', placed.material, true, placed.notes) };
};
const typesLoaded = () => {
  const loaded = new Set(modelStore.model.loads.map((l) => (l.data as { caseId?: number }).caseId));
  return new Set(modelStore.model.loadCases.filter((c) => loaded.has(c.id)).map((c) => String(c.type)));
};
const basisOf = () => modelStore.model.designData!.loadBasis as unknown as Record<'derivation' | 'assumptions', EngineMessage[]>;
/** What the project keeps of its loads, for the report: what was left out with it. */
const said = (keys: RegExp) => basisOf().assumptions.some((m) => keys.test(m.key) || keys.test(JSON.stringify(m.params ?? {})));

afterAll(() => setWorkingCountry('AR'));

describe.each(COUNTRIES)('a shed at a place of %s', (c) => {
  beforeEach(() => open(c));

  it('takes the wind, the snow and the earthquake its codes ask for there, each in the combinations', () => {
    const { rows, notes } = placeShed(COUNTRY_SITES[c]);
    const types = typesLoaded();
    expect([...types].filter((x) => ROLE_OF[x]).sort()).toEqual([...COUNTRY_ACTIONS[c]].sort());
    const combined = new Set(modelStore.model.combinations.flatMap((k) => k.factors.filter((f) => f.factor !== 0).map((f) => f.caseId)));
    for (const k of modelStore.model.loadCases) if (types.has(String(k.type))) expect(combined.has(k.id), `${k.name} is in no combination`).toBe(true);
    const text = [...rows.map((r) => `${r.label}: ${r.value}`), ...[...basisOf().derivation, ...basisOf().assumptions, ...notes.leftOut, ...notes.toCheck].map(te)].join('\n');
    expect(text).not.toMatch(/\{\w+\}|\bai\.\w|\bloads\.\w|undefined|NaN/);
    if (c !== 'AR') expect(text).not.toMatch(OTHER_CODES);
    for (const role of ['wind', 'snow', 'seismic'] as const) {
      const id = siteCodesOf(regulationsStore.roles)[role];
      if (id && fieldsOf(siteCodesOf(regulationsStore.roles)).some((f) => f.adapterId === id)) expect(text).toContain(loadCodeFor(id)!.title);
    }
  });

  it('leaves out what a value nobody gives stands in the way of, and says so', () => {
    const fields = fieldsOf(siteCodesOf(regulationsStore.roles)).filter((f) => f.field.required && !f.field.find);
    for (const param of new Set(fields.map((f) => f.field.param))) {
      open(c);
      const { [param]: _, ...rest } = COUNTRY_SITES[c];
      const { notes } = placeShed({ ...rest, place: 'Nowhere', unread: [param] });
      const types = typesLoaded();
      for (const role of new Set(fields.filter((f) => f.field.param === param).map((f) => f.field.role))) {
        if (role === 'basis') continue;
        const type = Object.keys(ROLE_OF).find((k) => ROLE_OF[k] === role)!;
        expect(types.has(type), `${param} missing and ${role} loaded`).toBe(false);
        expect(notes.leftOut.some((m) => m.key === 'ai.site.leftOut' && JSON.stringify(m.params).includes(`siteBy.${role}`) && JSON.stringify(m.params).includes('ai.site.missing')), `${param} missing and nothing said of the ${role}`).toBe(true);
      }
    }
  });

  it('never leaves an action of the site out in silence', () => {
    for (const site of [COUNTRY_SITES[c], { ...COUNTRY_SITES[c], ...('ground_snow_kn_m2' in COUNTRY_SITES[c] ? { ground_snow_kn_m2: 0 } : {}), ...('ground_acceleration_g' in COUNTRY_SITES[c] ? { ground_acceleration_g: 0 } : {}), ...('altitude_m' in COUNTRY_SITES[c] ? { altitude_m: 0 } : {}) }]) {
      open(c);
      placeShed(site);
      const types = typesLoaded();
      if (!types.has('W')) expect(said(/noCode\.wind|siteBy\.wind/)).toBe(true);
      if (!types.has('S') && siteCodesOf(regulationsStore.roles).snow) expect(said(/noSnow|siteBy\.snow/)).toBe(true);
      if (!types.has('E')) expect(said(/noCode\.seismic|noSeismicHazard|siteBy\.seismic|[sS]eismic|cirsoc103|inpres/)).toBe(true);
    }
  });
});
