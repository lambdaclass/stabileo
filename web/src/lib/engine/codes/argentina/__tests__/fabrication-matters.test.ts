import { describe, it, expect } from 'vitest';
import { fabricationMatters } from '../cirsoc301-verdict';

describe('fabricationMatters', () => {
  it('asks for the weld of a tube only where the code reads it', () => {
    expect(fabricationMatters('RHS', 'cirsoc301-2018')).toBe(true);
    expect(fabricationMatters('RHS', 'aisc360-22')).toBe(false);
    expect(fabricationMatters('CHS', 'aisc360-22')).toBe(false);
  });
  it('asks for it on an I section under every code', () => {
    expect(fabricationMatters('I', 'cirsoc301-2018')).toBe(true);
    expect(fabricationMatters('I', 'aisc360-22')).toBe(true);
  });
});
