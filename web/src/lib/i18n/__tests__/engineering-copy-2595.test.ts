import { describe, expect, it } from 'vitest';
import { allDictFor } from '../locales/all';

const LOCALES = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'zh', 'it'] as const;

describe.each(LOCALES)('%s engineering copy (#2595)', (locale) => {
  const dict = allDictFor(locale);

  it('plastic note does not claim axial yielding at Np', () => {
    expect(dict['plastic.note']).not.toMatch(/Np = fy·A/);
    expect(dict['plastic.note']).toMatch(/λ/);
  });

  it('force-method hinge note says all k hinged ends release only k − 1', () => {
    expect(dict['fm.mx.hinges']).toMatch(/k − 1/);
  });

  it('small-displacement warning names the chord rotation |Δu|/L', () => {
    expect(dict['knownIssue.LIN-SMALL-DISPLACEMENT']).toContain('|Δu|/L');
    expect(dict['knownIssue.LIN-SMALL-DISPLACEMENT']).toMatch(/0[.,]1 rad/);
  });
});

it('underlay opacity is not labelled as strength', () => {
  expect(allDictFor('en')['underlay.opacity']).toBe('Opacity');
  expect(allDictFor('it')['underlay.opacity']).toBe('Opacità');
  expect(allDictFor('hu')['underlay.opacity']).not.toBe('Erősség');
  expect(allDictFor('zh')['underlay.opacity']).not.toBe('强度');
});
