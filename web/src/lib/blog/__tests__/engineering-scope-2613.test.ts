import { expect, it } from 'vitest';
import { findPost } from '..';
import { PUBLIC_LOCALES } from '../../i18n/offered';

for (const locale of PUBLIC_LOCALES) {
  it.skip(`known wrong result: #2613 — ${locale} scopes nodal exactness to the beam theory`, () => {
    expect(findPost('bars-or-finite-elements')!.i18n[locale]!.excerpt).toMatch(/Euler|欧拉/);
  });
  it.skip(`known wrong result: #2613 — ${locale} specifies strength units beside the minimum steel formula`, () => {
    const formula = findPost('verificacion-flexion-cirsoc-201')!.i18n[locale]!.blocks.find(b => b.k === 'p' && /0[.,]25·√/.test(b.t));
    expect(formula?.k === 'p' && formula.t).toMatch(/MPa/);
  });
}
