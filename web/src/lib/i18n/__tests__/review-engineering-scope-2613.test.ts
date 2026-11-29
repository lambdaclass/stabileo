import { expect, it } from 'vitest';
import { readRegistry } from '../../../../scripts/result-changes/registry.mjs';
import { allDictFor } from '../locales/all';
import { PUBLIC_LOCALES } from '../offered';

for (const locale of PUBLIC_LOCALES) {
  const dictionary = allDictFor(locale);
  it.skip.each([
    ['course.plastic.trace.help', /Np/],
    ['course.plastic.trace.noMechanism', /Np/],
    ['course.plastic.trace.collapse', /λ ≈ \{lambda\}/],
    ['course.kinematics.req.imposedRigid', /αΔTL/],
    ['course.kinematics.dsm.rigid.reduce', /δu/],
    ['course.second-order.doc.intro.so-buckling-kg', /λ₁/],
    ['steps.trusses.compat.KWhy', /P⁰/],
  ] as const)(`known wrong result: #2613 — ${locale} states the condition on %s`, (key, condition) => {
    expect(dictionary[key]).toMatch(condition);
  });
}
const torsion = readRegistry().changes.find(row => row.id === 'rc-other-codes-torsion-unchecked')!;
it.skip.each(Object.entries(torsion.explanation))('known wrong result: #2613 — %s distinguishes solid and hollow thresholds', (_, explanation) => {
  expect(explanation).toContain('Acp²');
  expect(explanation).toContain('Ag²');
});
