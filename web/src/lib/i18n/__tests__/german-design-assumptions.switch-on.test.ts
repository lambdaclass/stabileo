import { expect, it } from 'vitest';
import de from '../locales/de';

it.skip.each([
  ['rcSheets.placement.ref.axesHint', /Annahme.*Exzentrizität/u],
  ['rcSheets.v.seisBeamHalf', /positiver Momentenwiderstand.*½.*negativen Momentenwiderstands.*selben Knotenfläche/iu],
  ['rcSheets.s.assumptionAxis', /^Momente und Querkräfte werden an den Auflagerachsen abgelesen\.$/u],
  ['loads.ec.period.concreteMrf', /biegesteife räumliche Stahlbetonrahmen.*exzentrisch ausgesteifte Stahlrahmen/iu],
  ['loads.ec.terrain.0', /offene See.*Küstengebiet.*offenen See ausgesetzt/iu],
  ['rcSheets.opt.slabBentBars', /Aufbiegestellen.*einachsig.*zweiachsig.*Bemessungskriterien/u],
  ['designData.crit.footingMaxSpacing.hint', /Stababstand innerhalb jeder Bewehrungsmatte/u],
] as const)('known wrong result: #2670 German design assumption %s', (key, meaning) => {
  expect(de[key]).toMatch(meaning);
});
