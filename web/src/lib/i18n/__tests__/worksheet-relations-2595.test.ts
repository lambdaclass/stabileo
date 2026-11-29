import { expect, it } from 'vitest';
import { allDictFor } from '../locales/all';

const locales = ['es', 'en', 'pt', 'it', 'fr', 'de', 'tr', 'hu', 'zh'];
const relations = [
  ['course.second-order.opts.help.axial', 'N = EA(δ/L − αΔT)'],
  ['steps.m.displacement.opt.axial.help', 'αΔTL'],
  ['course.second-order.opts.help.modes', 'λ'],
  ['course.plastic.st.unfinished', 'λc ≤ {lambda}'],
  ['course.influence.doc.use.worst.zones', 'min(0, Pηmin)'],
  ['course.influence.doc.use.worst.spans', 'max(0, Pηmax)'],
  ['course.statics.red.hinge', '+X'],
  ['course.statics.fm.terms.springRedundant', '−X/kθ'],
  ['course.statics.vw.why.disp', 'r·c'],
  ['course.statics.vw.why.rot', 'r·c'],
  ['steps.trusses.compat.KWhy', 'Q = F − Aᵀ P⁰'],
  ['steps.trusses.compat.qWhyInext', 'uₓ,I = uₓ,J'],
  ['steps.cuts.seg.extreme', 'V(x) = 0'],
  ['steps.cuts.tab.extreme', 'V = 0'],
] as const;
it.skip.each(locales.flatMap(locale => relations.map(([key, quantity]) => [locale, key, quantity])))(
  'known wrong result: #2595 — %s publishes the physical relation for %s', (locale, key, quantity) => {
    const message = allDictFor(locale)[key];
    expect(message).toContain(quantity);
    if (key.startsWith('steps.cuts.')) expect(message).toMatch(/station|stazion|estacion|stationär|durağan|stacionárius|驻点/i);
  },
);
