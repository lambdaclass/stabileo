import { expect, it } from 'vitest';
import plastic from '../result-changes/basic-plastic-2d-certified-limit.json';
import deep from '../result-changes/dynamics-rotary-inertia-advisory-deep-members.json';

it.each([
  ['es', ['superponen', 'estáticamente admisible', 'inversión', 'se anulan']],
  ['pt', ['superpostas', 'estaticamente admissível', 'inversão', 'se anulam']],
  ['de', ['überlagert', 'statisch zulässig', 'Vorzeichenumkehr', 'aufhebende']],
  ['fr', ['superposées', 'statiquement admissible', 'inversion', 's’annulent']],
  ['tr', ['süperpoze', 'statik olarak kabul edilebilir', 'işaret dönüşünü', 'birbirini götüren']],
  ['hu', ['szuperponálja', 'statikailag megengedett', 'előjelváltást', 'kioltó']],
  ['zh', ['叠加', '静力容许', '反向', '相互抵消']],
] as const)('the plastic certificate write-up in %s states all four axial-load and hinge-history rules', (lang, terms) => {
  const text = (plastic.explanation as Record<string, string>)[lang]!;
  for (const term of terms) expect.soft(text, term).toContain(term);
});

it.each([
  ['es', ['lámina', 'placa']], ['pt', ['casca', 'placa']], ['de', ['Schale', 'Platte']], ['fr', ['coque', 'plaque']],
  ['tr', ['kabuğun', 'plağın']], ['hu', ['héj', 'lemez']], ['zh', ['壳', '板']],
] as const)('the deep-member write-up in %s ends a continuous span at shells and plates', (lang, terms) => {
  const text = (deep.explanation as Record<string, string>)[lang]!;
  for (const term of terms) expect.soft(text, term).toContain(term);
});
