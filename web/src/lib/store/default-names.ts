import { modelStore } from './model.svelte';
import { isTranslationOf, t } from '../i18n';
import { DEFAULT_CASE_NAME_KEYS, DEFAULT_STEEL_NAME_KEY, ENGLISH_CASE_NAMES, type DefaultCase } from '../model/default-loads';

export interface DefaultNames {
  cases: Record<DefaultCase['type'], string>;
  steel: string;
}

export function defaultNamesNow(): DefaultNames {
  return {
    cases: { D: t(DEFAULT_CASE_NAME_KEYS.D), L: t(DEFAULT_CASE_NAME_KEYS.L), W: t(DEFAULT_CASE_NAME_KEYS.W), E: t(DEFAULT_CASE_NAME_KEYS.E) },
    steel: t(DEFAULT_STEEL_NAME_KEY),
  };
}

const EXAMPLE_KEYS: Record<DefaultCase['type'], string> = { D: 'exData.case.dead', L: 'exData.case.live', W: 'exData.case.wind', E: 'exData.case.earthquake' };

const isCaseType = (type: string): type is DefaultCase['type'] => type in DEFAULT_CASE_NAME_KEYS;

/**
 * A name that is its key's text in any language, the key itself, or the old English case name is still a default; any other is the user's.
 * `rawKeysOnly`: repair only names that are still a key, for when the language has not changed.
 */
export function followLanguage(names: DefaultNames = defaultNamesNow(), rawKeysOnly = false): boolean {
  let changed = false;
  const cases = modelStore.model.loadCases.map((c) => {
    if (!isCaseType(c.type) || c.group !== undefined) return c;
    const target = names.cases[c.type];
    if (c.name === target || target === DEFAULT_CASE_NAME_KEYS[c.type]) return c;
    if (rawKeysOnly && c.name !== DEFAULT_CASE_NAME_KEYS[c.type] && c.name !== EXAMPLE_KEYS[c.type]) return c;
    if (c.name !== ENGLISH_CASE_NAMES[c.type] && !isTranslationOf(DEFAULT_CASE_NAME_KEYS[c.type], c.name) && !isTranslationOf(EXAMPLE_KEYS[c.type], c.name)) return c;
    changed = true;
    return { ...c, name: target };
  });
  if (changed) modelStore.model.loadCases = cases;

  let renamedSteel = false;
  const materials = new Map(modelStore.materials);
  for (const [id, m] of materials) {
    if (m.userDefined || m.name === names.steel || names.steel === DEFAULT_STEEL_NAME_KEY) continue;
    if (!isTranslationOf(DEFAULT_STEEL_NAME_KEY, m.name) || (rawKeysOnly && m.name !== DEFAULT_STEEL_NAME_KEY)) continue;
    materials.set(id, { ...m, name: names.steel });
    renamedSteel = true;
  }
  if (renamedSteel) modelStore.model.materials = materials;
  return changed || renamedSteel;
}
