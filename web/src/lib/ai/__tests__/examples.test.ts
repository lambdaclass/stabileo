import { describe, expect, it } from 'vitest';
import { aiExamples, examplePlace, type ExampleWorkspace } from '../examples';
import { regulationsForCountry } from '../../codes/country-defaults';
import { JURISDICTIONS } from '../../codes/jurisdictions';
import { toolDefinitions } from '../capabilities';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import it_ from '../../i18n/locales/it';
import nl from '../../i18n/locales/nl';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import ru from '../../i18n/locales/ru';
import zh from '../../i18n/locales/zh';
import ko from '../../i18n/locales/ko';
import id from '../../i18n/locales/id';
import pl from '../../i18n/locales/pl';
import vi from '../../i18n/locales/vi';
import ja from '../../i18n/locales/ja';

const DICTS = { es, en, pt, de, fr, it: it_, nl, tr, hu, ru, zh, ko, id, pl, vi, ja } as Record<string, Record<string, string>>;
const WORKSPACES: ExampleWorkspace[] = ['pro', 'space', 'plane'];

const tools = (w: ExampleWorkspace) => new Set(toolDefinitions(w === 'plane' ? '2d' : '3d', false, w === 'pro').map((d) => d.name));

describe('AI panel examples', () => {
  it('are worded in every full dictionary', () => {
    for (const w of WORKSPACES) {
      for (const hasModel of [false, true]) {
        const { bestAt, keys } = aiExamples(w, hasModel);
        for (const key of [...keys, ...(bestAt ? [bestAt] : [])]) {
          for (const [loc, dict] of Object.entries(DICTS)) expect(dict[key], `${key} in ${loc}`).toBeTruthy();
        }
      }
    }
  });

  it('ask for what each workspace builds best, never a lone beam or portal', () => {
    expect(aiExamples('pro', false).keys).toEqual(['ai.exShedSite', 'ai.exCompare', 'ai.exBuilding', 'ai.exRoadBridge', 'ai.exHexRoof']);
    for (const w of ['space', 'plane'] as const) {
      for (const proOnly of ['ai.exShedSite', 'ai.exCompare', 'ai.exBuilding', 'ai.exRoadBridge']) expect(aiExamples(w, false).keys).not.toContain(proOnly);
    }
    expect(aiExamples('plane', false).keys).not.toContain('ai.exHexRoof');
    for (const w of WORKSPACES) {
      expect(aiExamples(w, false).bestAt).toBeTruthy();
      expect(aiExamples(w, true).bestAt).toBeNull();
      for (const key of aiExamples(w, false).keys) expect(es[key as keyof typeof es]).not.toMatch(/^viga|^pórtico,/);
    }
  });

  it('lean on tools the workspace offers', () => {
    const need: Record<ExampleWorkspace, string[]> = {
      pro: ['create_shed', 'compare_shed_options', 'create_building', 'create_bridge', 'create_model'],
      space: ['create_shed', 'create_footbridge', 'create_structure', 'create_model'],
      plane: ['create_roof_truss', 'create_model'],
    };
    for (const w of WORKSPACES) for (const name of need[w]) expect(tools(w).has(name), `${name} in ${w}`).toBe(true);
    expect(tools('space').has('compare_shed_options')).toBe(false);
  });

  it('stand the shed in a place of the country, or of the one the project\'s codes are from when they are another\'s', () => {
    const at = (country: string, codesOf = country) => examplePlace(regulationsForCountry(codesOf), country);
    expect(new Set(JURISDICTIONS.map((j) => at(j.id))).size).toBe(JURISDICTIONS.length);
    expect([at('AR'), at('US'), at('DE'), at('PL'), at('PY'), at('jp')]).toEqual(['Córdoba', 'Salt Lake City', 'Stuttgart', "L'Aquila", 'Salt Lake City', 'Salt Lake City']);
    expect([at('AR', 'US'), at('DE', 'AR')]).toEqual(['Salt Lake City', 'Córdoba']);
    expect(JURISDICTIONS.map((j) => at(j.id)).every((p) => typeof p === 'string' && p.length > 0)).toBe(true);
    expect([at('BD'), at('PK'), at('CL'), at('BO'), at('VN'), at('ID')]).toEqual(['Sylhet', 'Quetta', 'Los Andes', 'Cochabamba', 'Hải Phòng', 'Yogyakarta']);
    for (const [loc, dict] of Object.entries(DICTS)) for (const key of ['ai.exShedSite', 'ai.exShedSnow']) expect(dict[key], `${key} in ${loc}`).toContain('{place}');
  });

  it('ask for snow in place of the earthquake where the codes have none', () => {
    expect(aiExamples('pro', false, false).keys).toContain('ai.exShedSnow');
    expect(aiExamples('pro', false, false).keys).not.toContain('ai.exShedSite');
  });
});
