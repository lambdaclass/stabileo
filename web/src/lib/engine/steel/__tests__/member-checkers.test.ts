import { describe, it, expect } from 'vitest';
import { steelCheckerFor } from '../member-checkers';

describe('the metallic member checkers', () => {
  it('sends a rolled profile to CIRSOC 301 and a cold-formed one to 303', () => {
    expect(steelCheckerFor({ name: 'IPE 200', profileFamily: 'IPE' }).code).toBe('cirsoc-301');
    const cf = steelCheckerFor({ name: 'Pentaka C 180x100x30x3.2', profileFamily: 'PKC' });
    expect(cf.code).toBe('cirsoc-303');
    expect(cf.implemented).toBe(true);
    expect(steelCheckerFor({ name: 'C 100x50x15x2.0', profileFamily: 'CFC' }).code).toBe('cirsoc-303');
  });
});
